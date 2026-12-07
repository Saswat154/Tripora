import { DepartureStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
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
    const tour = await prisma.tour.findUnique({ where: { id: payload.tourId } });
    if (!tour) throw new NotFoundError('Tour not found');

    if (!isAdmin && tour.vendorId !== vendorId) {
      throw new BadRequestError('Cannot create departure for another vendor tour');
    }

    if (payload.endDate < payload.startDate) {
      throw new BadRequestError('End date must be on or after start date');
    }

    const bookingCutoff =
      payload.bookingCutoff ?? new Date(payload.startDate.getTime() - 24 * 3600 * 1000);

    return prisma.tourDeparture.create({
      data: {
        tourId: tour.id,
        vendorId: tour.vendorId,
        startDate: payload.startDate,
        endDate: payload.endDate,
        totalCapacity: payload.totalCapacity,
        adultPricePaise: payload.adultPricePaise ?? tour.adultPricePaise,
        childPricePaise: payload.childPricePaise ?? tour.childPricePaise,
        bookingCutoff,
        status: DepartureStatus.OPEN,
        notes: payload.notes,
      },
    });
  }

  async listPublicByTour(tourId: string) {
    const departures = await prisma.tourDeparture.findMany({
      where: {
        tourId,
        status: { in: [DepartureStatus.OPEN, DepartureStatus.FULL] },
        startDate: { gte: new Date() },
      },
      orderBy: { startDate: 'asc' },
    });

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
    const where: Prisma.TourDepartureWhereInput = {};
    if (filterScope.vendorId) where.vendorId = filterScope.vendorId;
    if (filterScope.tourId) where.tourId = filterScope.tourId;
    if (filterScope.status) where.status = filterScope.status as DepartureStatus;

    const [rows, total] = await Promise.all([
      prisma.tourDeparture.findMany({
        where,
        include: {
          tour: { select: { id: true, title: true, slug: true, durationDays: true } },
          vendor: { select: { id: true, businessName: true, slug: true, isInternal: true } },
        },
        orderBy: { startDate: 'asc' },
        skip,
        take: limit,
      }),
      prisma.tourDeparture.count({ where }),
    ]);

    return {
      items: rows.map(({ tour, vendor, ...dep }) => ({
        ...dep,
        tourId: tour,
        vendorId: vendor,
        availableSeats: Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats),
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async getById(id: string) {
    const dep = await prisma.tourDeparture.findUnique({ where: { id } });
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
    const dep = await prisma.tourDeparture.findUnique({ where: { id } });
    if (!dep) throw new NotFoundError('Departure not found');

    const committedSeats = dep.confirmedSeats + dep.heldSeats;
    if (payload.totalCapacity !== undefined && payload.totalCapacity < committedSeats) {
      throw new BadRequestError(
        `Capacity cannot be reduced below currently committed seats (${committedSeats})`
      );
    }

    const nextCapacity = payload.totalCapacity ?? dep.totalCapacity;
    let nextStatus = payload.status ?? dep.status;
    if (nextStatus !== DepartureStatus.CLOSED && nextStatus !== DepartureStatus.CANCELLED) {
      nextStatus =
        committedSeats >= nextCapacity ? DepartureStatus.FULL : DepartureStatus.OPEN;
    }

    return prisma.tourDeparture.update({
      where: { id },
      data: {
        totalCapacity: payload.totalCapacity,
        adultPricePaise: payload.adultPricePaise,
        childPricePaise: payload.childPricePaise,
        bookingCutoff: payload.bookingCutoff,
        notes: payload.notes,
        status: nextStatus,
      },
    });
  }
}

export const departureService = new DepartureService();
