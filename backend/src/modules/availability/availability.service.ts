import { ClientSession, Types } from 'mongoose';
import { TourDepartureModel, DepartureStatus } from '../departures/departure.model';
import { HoldStatus, InventoryHoldModel } from './inventoryHold.model';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';

export class AvailabilityService {
  async checkDepartureAvailability(departureId: string, requestedSeats = 1) {
    const dep = await TourDepartureModel.findById(departureId)
      .populate('tourId', 'title slug minGroupSize maxCapacity adultPricePaise childPricePaise')
      .lean();
    if (!dep) throw new NotFoundError('Departure not found');

    const availableSeats = Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats);
    const isBookable =
      dep.status === DepartureStatus.OPEN &&
      dep.bookingCutoff > new Date() &&
      availableSeats >= requestedSeats;

    return {
      departureId: dep._id,
      status: dep.status,
      totalCapacity: dep.totalCapacity,
      confirmedSeats: dep.confirmedSeats,
      heldSeats: dep.heldSeats,
      availableSeats,
      bookingCutoff: dep.bookingCutoff,
      adultPricePaise: dep.adultPricePaise,
      childPricePaise: dep.childPricePaise,
      isBookable,
    };
  }

  async getVendorCalendar(vendorId: string, month?: number, year?: number) {
    const now = new Date();
    const targetYear = year ?? now.getFullYear();
    const targetMonth = month !== undefined ? month - 1 : now.getMonth();
    const start = new Date(targetYear, targetMonth, 1);
    const end = new Date(targetYear, targetMonth + 1, 1);

    const departures = await TourDepartureModel.find({
      vendorId,
      startDate: { $gte: start, $lt: end },
    })
      .populate('tourId', 'title slug durationDays')
      .sort({ startDate: 1 })
      .lean();

    return departures.map((dep) => ({
      ...dep,
      availableSeats: Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats),
    }));
  }

  /**
   * Atomically reserves `seats` on `departureId` by incrementing `heldSeats`
   * ONLY if `confirmedSeats + heldSeats + seats <= totalCapacity`.
   */
  async reserveSeatsAtomic(params: {
    departureId: string | Types.ObjectId;
    bookingId: string | Types.ObjectId;
    seats: number;
    expiresAt: Date;
    session?: ClientSession | null;
  }) {
    const { departureId, bookingId, seats, expiresAt, session } = params;
    if (seats < 1) throw new BadRequestError('At least 1 seat must be reserved');

    // Guard against duplicate reservation for same booking
    const existingHold = await InventoryHoldModel.findOne({ bookingId }).session(session ?? null);
    if (existingHold) {
      return existingHold;
    }

    const updatedDeparture = await TourDepartureModel.findOneAndUpdate(
      {
        _id: departureId,
        status: DepartureStatus.OPEN,
        bookingCutoff: { $gt: new Date() },
        $expr: {
          $lte: [{ $add: ['$confirmedSeats', '$heldSeats', seats] }, '$totalCapacity'],
        },
      },
      {
        $inc: { heldSeats: seats },
      },
      {
        new: true,
        session: session ?? undefined,
      }
    );

    if (!updatedDeparture) {
      throw new ConflictError(
        'Selected departure does not have enough available seats or booking cutoff has passed',
        'INSUFFICIENT_INVENTORY'
      );
    }

    try {
      const [hold] = await InventoryHoldModel.create(
        [
          {
            bookingId,
            departureId,
            seats,
            status: HoldStatus.ACTIVE,
            expiresAt,
          },
        ],
        { session: session ?? undefined }
      );
      return hold;
    } catch (err) {
      // Compensate heldSeats if hold creation failed outside a replica-set transaction
      if (!session) {
        await TourDepartureModel.updateOne(
          { _id: departureId, heldSeats: { $gte: seats } },
          { $inc: { heldSeats: -seats } }
        );
      }
      throw err;
    }
  }

  /**
   * Converts an ACTIVE inventory hold to CONFIRMED and moves seats from heldSeats to confirmedSeats.
   */
  async confirmHoldAtomic(
    bookingId: string | Types.ObjectId,
    session?: ClientSession | null
  ) {
    const hold = await InventoryHoldModel.findOneAndUpdate(
      { bookingId, status: HoldStatus.ACTIVE },
      { $set: { status: HoldStatus.CONFIRMED, confirmedAt: new Date() } },
      { new: true, session: session ?? undefined }
    );

    if (!hold) {
      const alreadyConfirmed = await InventoryHoldModel.findOne({
        bookingId,
        status: HoldStatus.CONFIRMED,
      }).session(session ?? null);
      if (alreadyConfirmed) return alreadyConfirmed;
      throw new ConflictError('Active inventory hold not found or already expired/released');
    }

    const updatedDep = await TourDepartureModel.findOneAndUpdate(
      { _id: hold.departureId, heldSeats: { $gte: hold.seats } },
      { $inc: { heldSeats: -hold.seats, confirmedSeats: hold.seats } },
      { new: true, session: session ?? undefined }
    );

    if (!updatedDep) {
      if (!session) {
        await InventoryHoldModel.updateOne(
          { _id: hold._id },
          { $set: { status: HoldStatus.ACTIVE }, $unset: { confirmedAt: 1 } }
        );
      }
      throw new ConflictError('Departure inventory state inconsistency during confirmation');
    }

    if (
      updatedDep.status === DepartureStatus.OPEN &&
      updatedDep.confirmedSeats >= updatedDep.totalCapacity
    ) {
      await TourDepartureModel.updateOne(
        { _id: updatedDep._id },
        { $set: { status: DepartureStatus.FULL } },
        { session: session ?? undefined }
      );
    }

    return hold;
  }

  /**
   * Releases an ACTIVE hold back to departure inventory (e.g. failed payment or cancellation before confirmation).
   */
  async releaseHoldAtomic(
    bookingId: string | Types.ObjectId,
    targetStatus: HoldStatus.RELEASED | HoldStatus.EXPIRED = HoldStatus.RELEASED,
    session?: ClientSession | null
  ) {
    const hold = await InventoryHoldModel.findOneAndUpdate(
      { bookingId, status: HoldStatus.ACTIVE },
      { $set: { status: targetStatus, releasedAt: new Date() } },
      { new: true, session: session ?? undefined }
    );

    if (!hold) return null;

    await TourDepartureModel.updateOne(
      { _id: hold.departureId, heldSeats: { $gte: hold.seats } },
      { $inc: { heldSeats: -hold.seats } },
      { session: session ?? undefined }
    );

    return hold;
  }

  /**
   * Releases previously CONFIRMED seats when a confirmed booking is cancelled.
   */
  async releaseConfirmedSeats(
    bookingId: string | Types.ObjectId,
    departureId: string | Types.ObjectId,
    seats: number,
    session?: ClientSession | null
  ) {
    const hold = await InventoryHoldModel.findOneAndUpdate(
      { bookingId, status: HoldStatus.CONFIRMED },
      { $set: { status: HoldStatus.RELEASED, releasedAt: new Date() } },
      { new: true, session: session ?? undefined }
    );

    if (!hold) return null;

    const updated = await TourDepartureModel.findOneAndUpdate(
      { _id: departureId, confirmedSeats: { $gte: seats } },
      { $inc: { confirmedSeats: -seats } },
      { new: true, session: session ?? undefined }
    );

    if (
      updated &&
      updated.status === DepartureStatus.FULL &&
      updated.confirmedSeats + updated.heldSeats < updated.totalCapacity
    ) {
      await TourDepartureModel.updateOne(
        { _id: updated._id },
        { $set: { status: DepartureStatus.OPEN } },
        { session: session ?? undefined }
      );
    }

    return hold;
  }
}

export const availabilityService = new AvailabilityService();
