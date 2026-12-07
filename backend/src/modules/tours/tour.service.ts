import { DepartureStatus, Prisma, TourStatus, TourType, VendorStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination, slugify } from '../../utils/pagination';
import { generateOpaqueToken } from '../../utils/crypto';

export class TourService {
  private async generateUniqueSlug(title: string): Promise<string> {
    const base = slugify(title) || 'tour';
    const exists = await prisma.tour.findUnique({ where: { slug: base } });
    return exists ? `${base}-${generateOpaqueToken(2)}` : base;
  }

  private mapTourRelations<
    T extends {
      vendor?: unknown;
      destination?: unknown;
      vendorId: string;
      destinationId: string;
    }
  >(row: T) {
    const { vendor, destination, ...rest } = row;
    return {
      ...rest,
      vendorId: vendor ?? rest.vendorId,
      destinationId: destination ?? rest.destinationId,
    };
  }

  async searchPublicTours(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);

    const where: Prisma.TourWhereInput = {
      status: TourStatus.PUBLISHED,
      isApproved: true,
      vendor: { status: VendorStatus.APPROVED },
    };

    if (query.destinationId) where.destinationId = String(query.destinationId);
    if (query.categoryId) {
      where.categories = { some: { id: String(query.categoryId) } };
    }
    if (query.tourType) where.tourType = query.tourType as TourType;
    if (query.vendorId) where.vendorId = String(query.vendorId);
    if (query.featured === 'true') where.isFeatured = true;

    if (query.minPrice || query.maxPrice) {
      where.startingPricePaise = {
        ...(query.minPrice ? { gte: Number(query.minPrice) } : {}),
        ...(query.maxPrice ? { lte: Number(query.maxPrice) } : {}),
      };
    }

    if (query.minDuration || query.maxDuration) {
      where.durationDays = {
        ...(query.minDuration ? { gte: Number(query.minDuration) } : {}),
        ...(query.maxDuration ? { lte: Number(query.maxDuration) } : {}),
      };
    }

    if (query.minRating) {
      where.ratingAverage = { gte: Number(query.minRating) };
    }

    if (query.search) {
      const s = String(query.search);
      where.OR = [
        { title: { contains: s, mode: 'insensitive' } },
        { shortDescription: { contains: s, mode: 'insensitive' } },
        { pickupLocation: { contains: s, mode: 'insensitive' } },
      ];
    }

    if (query.departureDate || query.onlyAvailable === 'true') {
      const now = new Date();
      let dateFilter: Prisma.DateTimeFilter = { gte: now };
      if (query.departureDate) {
        const target = new Date(String(query.departureDate));
        const nextDay = new Date(target);
        nextDay.setDate(nextDay.getDate() + 1);
        dateFilter = { gte: target, lt: nextDay };
      }

      const openDeps = await prisma.tourDeparture.findMany({
        where: {
          status: DepartureStatus.OPEN,
          bookingCutoff: { gt: now },
          startDate: dateFilter,
        },
        select: {
          tourId: true,
          totalCapacity: true,
          confirmedSeats: true,
          heldSeats: true,
        },
      });

      const availableTourIds = Array.from(
        new Set(
          openDeps
            .filter((d) => d.confirmedSeats + d.heldSeats < d.totalCapacity)
            .map((d) => d.tourId)
        )
      );
      where.id = { in: availableTourIds };
    }

    let orderBy: Prisma.TourOrderByWithRelationInput[] = [
      { isFeatured: 'desc' },
      { createdAt: 'desc' },
    ];
    switch (query.sort) {
      case 'price_asc':
        orderBy = [{ startingPricePaise: 'asc' }];
        break;
      case 'price_desc':
        orderBy = [{ startingPricePaise: 'desc' }];
        break;
      case 'rating':
        orderBy = [{ ratingAverage: 'desc' }, { ratingCount: 'desc' }];
        break;
      case 'duration_asc':
        orderBy = [{ durationDays: 'asc' }];
        break;
      case 'popular':
        orderBy = [{ totalBookingsCount: 'desc' }, { ratingAverage: 'desc' }];
        break;
    }

    const [rows, total] = await Promise.all([
      prisma.tour.findMany({
        where,
        include: {
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              isInternal: true,
              ratingAverage: true,
              logoUrl: true,
            },
          },
          destination: { select: { id: true, name: true, slug: true, tagline: true } },
          categories: { select: { id: true, name: true, slug: true } },
        },
        orderBy,
        skip,
        take: limit,
      }),
      prisma.tour.count({ where }),
    ]);

    return {
      items: rows.map((r) => this.mapTourRelations(r)),
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async getPublicTourBySlug(slugOrId: string) {
    const row = await prisma.tour.findFirst({
      where: {
        status: TourStatus.PUBLISHED,
        isApproved: true,
        OR: [{ id: slugOrId }, { slug: slugOrId }],
      },
      include: {
        vendor: {
          select: {
            id: true,
            businessName: true,
            slug: true,
            isInternal: true,
            ratingAverage: true,
            ratingCount: true,
            logoUrl: true,
            city: true,
            state: true,
            status: true,
          },
        },
        destination: {
          select: {
            id: true,
            name: true,
            slug: true,
            tagline: true,
            description: true,
            coverImageUrl: true,
          },
        },
        categories: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!row) throw new NotFoundError('Tour package not found');
    if (row.vendor.status !== VendorStatus.APPROVED) {
      throw new NotFoundError('Tour package not available');
    }

    const now = new Date();
    const rawDepartures = await prisma.tourDeparture.findMany({
      where: {
        tourId: row.id,
        status: DepartureStatus.OPEN,
        startDate: { gte: now },
        bookingCutoff: { gt: now },
      },
      orderBy: { startDate: 'asc' },
    });

    const upcomingDepartures = rawDepartures.map((dep) => ({
      ...dep,
      availableSeats: Math.max(0, dep.totalCapacity - dep.confirmedSeats - dep.heldSeats),
    }));

    return { tour: this.mapTourRelations(row), upcomingDepartures };
  }

  async listVendorTours(vendorId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.TourWhereInput = { vendorId };
    if (query.status) where.status = query.status as TourStatus;
    if (query.search) {
      where.title = { contains: String(query.search), mode: 'insensitive' };
    }

    const [rows, total] = await Promise.all([
      prisma.tour.findMany({
        where,
        include: {
          destination: { select: { id: true, name: true, slug: true } },
          categories: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.tour.count({ where }),
    ]);

    return {
      items: rows.map(({ destination, ...rest }) => ({
        ...rest,
        destinationId: destination,
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async listAdminTours(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.TourWhereInput = {};
    if (query.status) where.status = query.status as TourStatus;
    if (query.vendorId) where.vendorId = String(query.vendorId);
    if (query.search) {
      where.title = { contains: String(query.search), mode: 'insensitive' };
    }

    const [rows, total] = await Promise.all([
      prisma.tour.findMany({
        where,
        include: {
          vendor: {
            select: { id: true, businessName: true, slug: true, isInternal: true, status: true },
          },
          destination: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.tour.count({ where }),
    ]);

    return {
      items: rows.map((r) => this.mapTourRelations(r)),
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async getTourForManagement(tourId: string) {
    const row = await prisma.tour.findUnique({
      where: { id: tourId },
      include: {
        vendor: {
          select: { id: true, businessName: true, slug: true, isInternal: true, status: true },
        },
        destination: { select: { id: true, name: true, slug: true } },
        categories: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!row) throw new NotFoundError('Tour not found');
    return this.mapTourRelations(row);
  }

  async createTour(vendorId: string, payload: Record<string, unknown>) {
    const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundError('Vendor not found');
    if (vendor.status === VendorStatus.BLOCKED || vendor.status === VendorStatus.SUSPENDED) {
      throw new ForbiddenError(
        'Your vendor account cannot create tours while suspended or blocked'
      );
    }

    const slug = await this.generateUniqueSlug(String(payload.title));
    const categoryIds = Array.isArray(payload.categories)
      ? (payload.categories as string[])
      : [];

    const addOns = Array.isArray(payload.optionalAddOns)
      ? (payload.optionalAddOns as Record<string, unknown>[]).map((a) => ({
          _id: generateOpaqueToken(6),
          ...a,
        }))
      : [];

    return prisma.tour.create({
      data: {
        vendorId,
        title: String(payload.title),
        slug,
        shortDescription: String(payload.shortDescription),
        fullDescription: String(payload.fullDescription),
        destinationId: String(payload.destinationId),
        tourType: (payload.tourType as TourType) ?? TourType.DOMESTIC,
        durationDays: Number(payload.durationDays),
        durationNights: Number(payload.durationNights),
        startingPricePaise: Number(payload.startingPricePaise),
        adultPricePaise: Number(payload.adultPricePaise),
        childPricePaise: Number(payload.childPricePaise),
        currency: String(payload.currency ?? 'INR'),
        maxCapacity: Number(payload.maxCapacity),
        minGroupSize: Number(payload.minGroupSize ?? 1),
        coverImageUrl: String(payload.coverImageUrl),
        galleryImages: (payload.galleryImages as string[]) ?? [],
        videoUrl: payload.videoUrl ? String(payload.videoUrl) : null,
        pickupLocation: String(payload.pickupLocation),
        dropLocation: String(payload.dropLocation),
        transportationInfo: String(payload.transportationInfo),
        accommodationInfo: String(payload.accommodationInfo),
        inclusions: (payload.inclusions as string[]) ?? [],
        exclusions: (payload.exclusions as string[]) ?? [],
        dailyItinerary: (payload.dailyItinerary ?? []) as Prisma.InputJsonValue,
        faqs: (payload.faqs ?? []) as Prisma.InputJsonValue,
        optionalAddOns: addOns as Prisma.InputJsonValue,
        cancellationPolicy: String(payload.cancellationPolicy),
        termsAndConditions: String(payload.termsAndConditions),
        seoMetadata: (payload.seoMetadata ?? {}) as Prisma.InputJsonValue,
        status: TourStatus.DRAFT,
        isApproved: false,
        categories:
          categoryIds.length > 0
            ? { connect: categoryIds.map((id) => ({ id })) }
            : undefined,
      },
    });
  }

  async updateTour(tourId: string, payload: Record<string, unknown>) {
    const tour = await prisma.tour.findUnique({ where: { id: tourId } });
    if (!tour) throw new NotFoundError('Tour not found');

    const data: Prisma.TourUpdateInput = {};
    const scalarKeys = [
      'title',
      'shortDescription',
      'fullDescription',
      'tourType',
      'durationDays',
      'durationNights',
      'startingPricePaise',
      'adultPricePaise',
      'childPricePaise',
      'currency',
      'maxCapacity',
      'minGroupSize',
      'coverImageUrl',
      'galleryImages',
      'videoUrl',
      'pickupLocation',
      'dropLocation',
      'transportationInfo',
      'accommodationInfo',
      'inclusions',
      'exclusions',
      'dailyItinerary',
      'faqs',
      'optionalAddOns',
      'cancellationPolicy',
      'termsAndConditions',
      'seoMetadata',
    ] as const;

    for (const key of scalarKeys) {
      if (payload[key] !== undefined) {
        (data as Record<string, unknown>)[key] = payload[key];
      }
    }

    if (typeof payload.destinationId === 'string') {
      data.destination = { connect: { id: payload.destinationId } };
    }
    if (Array.isArray(payload.categories)) {
      data.categories = {
        set: (payload.categories as string[]).map((id) => ({ id })),
      };
    }
    if (typeof payload.title === 'string' && payload.title !== tour.title) {
      data.slug = await this.generateUniqueSlug(payload.title);
    }

    return prisma.tour.update({ where: { id: tourId }, data });
  }

  async duplicateTour(tourId: string) {
    const original = await prisma.tour.findUnique({
      where: { id: tourId },
      include: { categories: { select: { id: true } } },
    });
    if (!original) throw new NotFoundError('Tour not found');

    const newTitle = `${original.title} (Copy)`;
    const slug = await this.generateUniqueSlug(newTitle);

    return prisma.tour.create({
      data: {
        vendorId: original.vendorId,
        destinationId: original.destinationId,
        title: newTitle,
        slug,
        shortDescription: original.shortDescription,
        fullDescription: original.fullDescription,
        tourType: original.tourType,
        durationDays: original.durationDays,
        durationNights: original.durationNights,
        startingPricePaise: original.startingPricePaise,
        adultPricePaise: original.adultPricePaise,
        childPricePaise: original.childPricePaise,
        currency: original.currency,
        maxCapacity: original.maxCapacity,
        minGroupSize: original.minGroupSize,
        coverImageUrl: original.coverImageUrl,
        galleryImages: original.galleryImages,
        videoUrl: original.videoUrl,
        pickupLocation: original.pickupLocation,
        dropLocation: original.dropLocation,
        transportationInfo: original.transportationInfo,
        accommodationInfo: original.accommodationInfo,
        inclusions: original.inclusions,
        exclusions: original.exclusions,
        dailyItinerary: original.dailyItinerary as Prisma.InputJsonValue,
        faqs: original.faqs as Prisma.InputJsonValue,
        optionalAddOns: original.optionalAddOns as Prisma.InputJsonValue,
        cancellationPolicy: original.cancellationPolicy,
        termsAndConditions: original.termsAndConditions,
        seoMetadata: original.seoMetadata as Prisma.InputJsonValue,
        status: TourStatus.DRAFT,
        isApproved: false,
        isFeatured: false,
        categories:
          original.categories.length > 0
            ? { connect: original.categories.map((c) => ({ id: c.id })) }
            : undefined,
      },
    });
  }

  async vendorChangeStatus(
    tourId: string,
    targetStatus: 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'ARCHIVED'
  ) {
    const tour = await prisma.tour.findUnique({
      where: { id: tourId },
      include: { vendor: { select: { status: true } } },
    });
    if (!tour) throw new NotFoundError('Tour not found');

    if (
      (targetStatus === TourStatus.PENDING_APPROVAL || targetStatus === TourStatus.PUBLISHED) &&
      tour.vendor.status !== VendorStatus.APPROVED
    ) {
      throw new ForbiddenError(
        'Vendor must be approved by platform admin before publishing tours'
      );
    }

    if (targetStatus === TourStatus.PUBLISHED && !tour.isApproved) {
      throw new BadRequestError('Tour must be approved by an admin before publishing');
    }

    return prisma.tour.update({
      where: { id: tourId },
      data: { status: targetStatus as TourStatus },
    });
  }

  async adminReviewTour(
    tourId: string,
    payload: {
      action: 'APPROVE' | 'REJECT' | 'PUBLISH' | 'ARCHIVE';
      rejectionReason?: string;
      isFeatured?: boolean;
    }
  ) {
    const tour = await prisma.tour.findUnique({ where: { id: tourId } });
    if (!tour) throw new NotFoundError('Tour not found');

    const data: Prisma.TourUpdateInput = {};
    switch (payload.action) {
      case 'APPROVE':
        data.isApproved = true;
        data.status = TourStatus.APPROVED;
        data.rejectionReason = null;
        break;
      case 'REJECT':
        data.isApproved = false;
        data.status = TourStatus.REJECTED;
        data.rejectionReason =
          payload.rejectionReason ?? 'Does not meet marketplace guidelines';
        break;
      case 'PUBLISH':
        data.isApproved = true;
        data.status = TourStatus.PUBLISHED;
        data.rejectionReason = null;
        break;
      case 'ARCHIVE':
        data.status = TourStatus.ARCHIVED;
        break;
    }

    if (payload.isFeatured !== undefined) {
      data.isFeatured = payload.isFeatured;
    }

    return prisma.tour.update({ where: { id: tourId }, data });
  }
}

export const tourService = new TourService();
