import { DepartureStatus, HoldStatus } from '@prisma/client';
import { DbClient, prisma } from '../../config/database';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';

export { HoldStatus };

export class AvailabilityService {
  async checkDepartureAvailability(departureId: string, requestedSeats = 1) {
    const dep = await prisma.tourDeparture.findUnique({
      where: { id: departureId },
      include: {
        tour: {
          select: {
            id: true,
            title: true,
            slug: true,
            minGroupSize: true,
            maxCapacity: true,
            adultPricePaise: true,
            childPricePaise: true,
          },
        },
      },
    });
    if (!dep) throw new NotFoundError('Departure not found');

    const availableSeats = Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats);
    const isBookable =
      dep.status === DepartureStatus.OPEN &&
      dep.bookingCutoff > new Date() &&
      availableSeats >= requestedSeats;

    return {
      departureId: dep.id,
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

    const rows = await prisma.tourDeparture.findMany({
      where: {
        vendorId,
        startDate: { gte: start, lt: end },
      },
      include: {
        tour: { select: { id: true, title: true, slug: true, durationDays: true } },
      },
      orderBy: { startDate: 'asc' },
    });

    return rows.map(({ tour, ...dep }) => ({
      ...dep,
      tourId: tour,
      availableSeats: Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats),
    }));
  }

  /**
   * Atomically reserves `seats` inside PostgreSQL using a row-locking conditional UPDATE:
   * ("confirmed_seats" + "held_seats" + seats) <= "total_capacity"
   */
  async reserveSeatsAtomic(params: {
    departureId: string;
    bookingId: string;
    seats: number;
    expiresAt: Date;
    tx: DbClient;
  }) {
    const { departureId, bookingId, seats, expiresAt, tx } = params;
    if (seats < 1) throw new BadRequestError('At least 1 seat must be reserved');

    const existingHold = await tx.inventoryHold.findUnique({ where: { bookingId } });
    if (existingHold) {
      return existingHold;
    }

    const updatedRows = await tx.$executeRaw`
      UPDATE "tour_departures"
      SET "held_seats" = "held_seats" + ${seats},
          "updated_at" = NOW()
      WHERE "id" = ${departureId}
        AND "status" = 'OPEN'
        AND "booking_cutoff" > NOW()
        AND ("confirmed_seats" + "held_seats" + ${seats}) <= "total_capacity"
    `;

    if (updatedRows === 0) {
      throw new ConflictError(
        'Selected departure does not have enough available seats or booking cutoff has passed',
        'INSUFFICIENT_INVENTORY'
      );
    }

    return tx.inventoryHold.create({
      data: {
        bookingId,
        departureId,
        seats,
        status: HoldStatus.ACTIVE,
        expiresAt,
      },
    });
  }

  async confirmHoldAtomic(bookingId: string, tx: DbClient) {
    const activeHold = await tx.inventoryHold.findUnique({ where: { bookingId } });
    if (!activeHold) {
      throw new ConflictError('Inventory hold not found');
    }
    if (activeHold.status === HoldStatus.CONFIRMED) {
      return activeHold;
    }
    if (activeHold.status !== HoldStatus.ACTIVE) {
      throw new ConflictError('Active inventory hold not found or already expired/released');
    }

    const holdUpdated = await tx.inventoryHold.updateMany({
      where: { bookingId, status: HoldStatus.ACTIVE },
      data: { status: HoldStatus.CONFIRMED, confirmedAt: new Date() },
    });
    if (holdUpdated.count === 0) {
      const recheck = await tx.inventoryHold.findUnique({ where: { bookingId } });
      if (recheck?.status === HoldStatus.CONFIRMED) return recheck;
      throw new ConflictError('Active inventory hold not found or already expired/released');
    }

    const depUpdated = await tx.$executeRaw`
      UPDATE "tour_departures"
      SET "held_seats" = "held_seats" - ${activeHold.seats},
          "confirmed_seats" = "confirmed_seats" + ${activeHold.seats},
          "status" = CASE
            WHEN "status" = 'OPEN' AND ("confirmed_seats" + ${activeHold.seats}) >= "total_capacity" THEN 'FULL'::"DepartureStatus"
            ELSE "status"
          END,
          "updated_at" = NOW()
      WHERE "id" = ${activeHold.departureId}
        AND "held_seats" >= ${activeHold.seats}
    `;

    if (depUpdated === 0) {
      throw new ConflictError('Departure inventory state inconsistency during confirmation');
    }

    return tx.inventoryHold.findUniqueOrThrow({ where: { bookingId } });
  }

  async releaseHoldAtomic(
    bookingId: string,
    targetStatus: 'RELEASED' | 'EXPIRED' = HoldStatus.RELEASED,
    tx: DbClient
  ) {
    const hold = await tx.inventoryHold.findFirst({
      where: { bookingId, status: HoldStatus.ACTIVE },
    });
    if (!hold) return null;

    const updated = await tx.inventoryHold.updateMany({
      where: { id: hold.id, status: HoldStatus.ACTIVE },
      data: { status: targetStatus as HoldStatus, releasedAt: new Date() },
    });
    if (updated.count === 0) return null;

    await tx.$executeRaw`
      UPDATE "tour_departures"
      SET "held_seats" = GREATEST(0, "held_seats" - ${hold.seats}),
          "updated_at" = NOW()
      WHERE "id" = ${hold.departureId}
    `;

    return tx.inventoryHold.findUnique({ where: { id: hold.id } });
  }

  async releaseConfirmedSeats(
    bookingId: string,
    departureId: string,
    seats: number,
    tx: DbClient
  ) {
    const updated = await tx.inventoryHold.updateMany({
      where: { bookingId, status: HoldStatus.CONFIRMED },
      data: { status: HoldStatus.RELEASED, releasedAt: new Date() },
    });
    if (updated.count === 0) return null;

    await tx.$executeRaw`
      UPDATE "tour_departures"
      SET "confirmed_seats" = GREATEST(0, "confirmed_seats" - ${seats}),
          "status" = CASE
            WHEN "status" = 'FULL' AND (GREATEST(0, "confirmed_seats" - ${seats}) + "held_seats") < "total_capacity" THEN 'OPEN'::"DepartureStatus"
            ELSE "status"
          END,
          "updated_at" = NOW()
      WHERE "id" = ${departureId}
    `;

    return tx.inventoryHold.findUnique({ where: { bookingId } });
  }
}

export const availabilityService = new AvailabilityService();
