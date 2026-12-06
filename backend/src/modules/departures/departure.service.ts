import { TourDepartureModel, DepartureStatus } from './departure.model';
import { TourModel } from '../tours/tour.model';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';

export class DepartureService {
  async createDeparture(
    vendorId: string | undefined,
    isAdmin: boolean,
    payload: {
      tourId: string;
      startDate: Date;
      endDate: Date;
      totalCapacity: number;
      adultPricePaise?: number;
      childPricePaise?: number;
      bookingCutoff?: Date;
      notes?: string;
    }
  ) {
    const tour = await TourModel.findById(payload.tourId);
    if (!tour) throw new NotFoundError('Tour not found');

    if (!isAdmin && tour.vendorId.toString() !== vendorId) {
      throw new BadRequestError('Cannot create departure for another vendor tour');
    }

    if (payload.endDate < payload.startDate) {
      throw new BadRequestError('End date must be on or after start date');
    }

    const bookingCutoff =
      payload.bookingCutoff ?? new Date(payload.startDate.getTime() - 24 * 3600 * 1000);

    return TourDepartureModel.create({
      tourId: tour._id,
      vendorId: tour.vendorId,
      startDate: payload.startDate,
      endDate: payload.endDate,
      totalCapacity: payload.totalCapacity,
      adultPricePaise: payload.adultPricePaise ?? tour.adultPricePaise,
      childPricePaise: payload.childPricePaise ?? tour.childPricePaise,
      bookingCutoff,
      status: DepartureStatus.OPEN,
      notes: payload.notes,
    });
  }

  async listPublicByTour(tourId: string) {
    const departures = await TourDepartureModel.find({
      tourId,
      status: { $in: [DepartureStatus.OPEN, DepartureStatus.FULL] },
      startDate: { $gte: new Date() },
    })
      .sort({ startDate: 1 })
      .lean();

    return departures.map((dep) => ({
      ...dep,
      availableSeats: Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats),
    }));
  }

  async listManaged(
    filterScope: { vendorId?: string; tourId?: string; status?: string },
    query: Record<string, unknown>
  ) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (filterScope.vendorId) filter.vendorId = filterScope.vendorId;
    if (filterScope.tourId) filter.tourId = filterScope.tourId;
    if (filterScope.status) filter.status = filterScope.status;

    const [items, total] = await Promise.all([
      TourDepartureModel.find(filter)
        .populate('tourId', 'title slug durationDays')
        .populate('vendorId', 'businessName slug isInternal')
        .sort({ startDate: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      TourDepartureModel.countDocuments(filter),
    ]);

    return {
      items: items.map((dep) => ({
        ...dep,
        availableSeats: Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats),
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async getById(id: string) {
    const dep = await TourDepartureModel.findById(id);
    if (!dep) throw new NotFoundError('Departure not found');
    return dep;
  }

  async updateDeparture(
    id: string,
    payload: {
      totalCapacity?: number;
      adultPricePaise?: number;
      childPricePaise?: number;
      status?: DepartureStatus;
      bookingCutoff?: Date;
      notes?: string;
    }
  ) {
    const dep = await TourDepartureModel.findById(id);
    if (!dep) throw new NotFoundError('Departure not found');

    const committedSeats = dep.confirmedSeats + dep.heldSeats;
    if (payload.totalCapacity !== undefined && payload.totalCapacity < committedSeats) {
      throw new BadRequestError(
        `Capacity cannot be reduced below currently committed seats (${committedSeats})`
      );
    }

    Object.assign(dep, payload);
    if (dep.status !== DepartureStatus.CLOSED && dep.status !== DepartureStatus.CANCELLED) {
      dep.status =
        dep.confirmedSeats + dep.heldSeats >= dep.totalCapacity
          ? DepartureStatus.FULL
          : DepartureStatus.OPEN;
    }

    await dep.save();
    return dep;
  }
}

export const departureService = new DepartureService();
