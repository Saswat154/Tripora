import { TourModel, TourStatus } from './tour.model';
import { VendorModel, VendorStatus } from '../vendors/vendor.model';
import { TourDepartureModel, DepartureStatus } from '../departures/departure.model';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination, slugify } from '../../utils/pagination';
import { generateOpaqueToken } from '../../utils/crypto';

export class TourService {
  private async generateUniqueSlug(title: string): Promise<string> {
    const base = slugify(title) || 'tour';
    const exists = await TourModel.findOne({ slug: base });
    return exists ? `${base}-${generateOpaqueToken(2)}` : base;
  }

  async searchPublicTours(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);

    const approvedVendors = await VendorModel.find({ status: VendorStatus.APPROVED })
      .select('_id')
      .lean();
    const approvedVendorIds = approvedVendors.map((v) => v._id);

    const filter: Record<string, unknown> = {
      status: TourStatus.PUBLISHED,
      isApproved: true,
      vendorId: { $in: approvedVendorIds },
    };

    if (query.destinationId) filter.destinationId = query.destinationId;
    if (query.categoryId) filter.categories = query.categoryId;
    if (query.tourType) filter.tourType = query.tourType;
    if (query.vendorId) filter.vendorId = query.vendorId;
    if (query.featured === 'true') filter.isFeatured = true;

    if (query.minPrice || query.maxPrice) {
      const priceFilter: Record<string, number> = {};
      if (query.minPrice) priceFilter.$gte = Number(query.minPrice);
      if (query.maxPrice) priceFilter.$lte = Number(query.maxPrice);
      filter.startingPricePaise = priceFilter;
    }

    if (query.minDuration || query.maxDuration) {
      const durFilter: Record<string, number> = {};
      if (query.minDuration) durFilter.$gte = Number(query.minDuration);
      if (query.maxDuration) durFilter.$lte = Number(query.maxDuration);
      filter.durationDays = durFilter;
    }

    if (query.minRating) {
      filter.ratingAverage = { $gte: Number(query.minRating) };
    }

    if (query.search) {
      const rx = new RegExp(String(query.search), 'i');
      filter.$or = [{ title: rx }, { shortDescription: rx }, { pickupLocation: rx }];
    }

    // Filter by available departure dates or minimum available seats
    if (query.departureDate || query.onlyAvailable === 'true') {
      const depFilter: Record<string, unknown> = {
        status: DepartureStatus.OPEN,
        bookingCutoff: { $gt: new Date() },
        $expr: { $lt: [{ $add: ['$confirmedSeats', '$heldSeats'] }, '$totalCapacity'] },
      };
      if (query.departureDate) {
        const target = new Date(String(query.departureDate));
        const nextDay = new Date(target);
        nextDay.setDate(nextDay.getDate() + 1);
        depFilter.startDate = { $gte: target, $lt: nextDay };
      } else {
        depFilter.startDate = { $gte: new Date() };
      }

      const tourIdsWithDepartures = await TourDepartureModel.distinct('tourId', depFilter);
      filter._id = { $in: tourIdsWithDepartures };
    }

    let sortOption: Record<string, 1 | -1> = { isFeatured: -1, createdAt: -1 };
    switch (query.sort) {
      case 'price_asc':
        sortOption = { startingPricePaise: 1 };
        break;
      case 'price_desc':
        sortOption = { startingPricePaise: -1 };
        break;
      case 'rating':
        sortOption = { ratingAverage: -1, ratingCount: -1 };
        break;
      case 'duration_asc':
        sortOption = { durationDays: 1 };
        break;
      case 'popular':
        sortOption = { totalBookingsCount: -1, ratingAverage: -1 };
        break;
    }

    const [items, total] = await Promise.all([
      TourModel.find(filter)
        .populate('vendorId', 'businessName slug isInternal ratingAverage logoUrl')
        .populate('destinationId', 'name slug tagline')
        .populate('categories', 'name slug')
        .sort(sortOption)
        .skip(skip)
        .limit(limit)
        .lean(),
      TourModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getPublicTourBySlug(slugOrId: string) {
    const isId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const tour = await TourModel.findOne(
      isId
        ? { _id: slugOrId, status: TourStatus.PUBLISHED, isApproved: true }
        : { slug: slugOrId, status: TourStatus.PUBLISHED, isApproved: true }
    )
      .populate('vendorId', 'businessName slug isInternal ratingAverage ratingCount logoUrl city state status')
      .populate('destinationId', 'name slug tagline description coverImageUrl')
      .populate('categories', 'name slug')
      .lean();

    if (!tour) throw new NotFoundError('Tour package not found');

    const vendor = tour.vendorId as unknown as { status?: VendorStatus };
    if (vendor?.status && vendor.status !== VendorStatus.APPROVED) {
      throw new NotFoundError('Tour package not available');
    }

    const upcomingDepartures = await TourDepartureModel.find({
      tourId: tour._id,
      status: DepartureStatus.OPEN,
      startDate: { $gte: new Date() },
      bookingCutoff: { $gt: new Date() },
    })
      .sort({ startDate: 1 })
      .lean();

    return { tour, upcomingDepartures };
  }

  async listVendorTours(vendorId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = { vendorId };
    if (query.status) filter.status = query.status;
    if (query.search) {
      filter.title = new RegExp(String(query.search), 'i');
    }

    const [items, total] = await Promise.all([
      TourModel.find(filter)
        .populate('destinationId', 'name slug')
        .populate('categories', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      TourModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listAdminTours(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    if (query.vendorId) filter.vendorId = query.vendorId;
    if (query.search) {
      filter.title = new RegExp(String(query.search), 'i');
    }

    const [items, total] = await Promise.all([
      TourModel.find(filter)
        .populate('vendorId', 'businessName slug isInternal status')
        .populate('destinationId', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      TourModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getTourForManagement(tourId: string) {
    const tour = await TourModel.findById(tourId)
      .populate('vendorId', 'businessName slug isInternal status')
      .populate('destinationId', 'name slug')
      .populate('categories', 'name slug');
    if (!tour) throw new NotFoundError('Tour not found');
    return tour;
  }

  async createTour(vendorId: string, payload: Record<string, unknown>) {
    const vendor = await VendorModel.findById(vendorId);
    if (!vendor) throw new NotFoundError('Vendor not found');
    if (vendor.status === VendorStatus.BLOCKED || vendor.status === VendorStatus.SUSPENDED) {
      throw new ForbiddenError('Your vendor account cannot create tours while suspended or blocked');
    }

    const slug = await this.generateUniqueSlug(String(payload.title));
    return TourModel.create({
      ...payload,
      vendorId,
      slug,
      status: TourStatus.DRAFT,
      isApproved: false,
    });
  }

  async updateTour(tourId: string, payload: Record<string, unknown>) {
    const tour = await TourModel.findById(tourId);
    if (!tour) throw new NotFoundError('Tour not found');

    if (typeof payload.title === 'string' && payload.title !== tour.title) {
      payload.slug = await this.generateUniqueSlug(payload.title);
    }

    Object.assign(tour, payload);
    await tour.save();
    return tour;
  }

  async duplicateTour(tourId: string) {
    const original = await TourModel.findById(tourId).lean();
    if (!original) throw new NotFoundError('Tour not found');

    const { _id, createdAt, updatedAt, slug: _oldSlug, ...rest } = original;
    const newTitle = `${original.title} (Copy)`;
    const slug = await this.generateUniqueSlug(newTitle);

    return TourModel.create({
      ...rest,
      title: newTitle,
      slug,
      status: TourStatus.DRAFT,
      isApproved: false,
      isFeatured: false,
      ratingAverage: 0,
      ratingCount: 0,
      totalBookingsCount: 0,
    });
  }

  async vendorChangeStatus(
    tourId: string,
    targetStatus:
      | TourStatus.DRAFT
      | TourStatus.PENDING_APPROVAL
      | TourStatus.PUBLISHED
      | TourStatus.ARCHIVED
  ) {
    const tour = await TourModel.findById(tourId).populate('vendorId', 'status');
    if (!tour) throw new NotFoundError('Tour not found');

    const vendor = tour.vendorId as unknown as { status: VendorStatus };
    if (
      (targetStatus === TourStatus.PENDING_APPROVAL || targetStatus === TourStatus.PUBLISHED) &&
      vendor.status !== VendorStatus.APPROVED
    ) {
      throw new ForbiddenError('Vendor must be approved by platform admin before publishing tours');
    }

    if (targetStatus === TourStatus.PUBLISHED && !tour.isApproved) {
      throw new BadRequestError('Tour must be approved by an admin before publishing');
    }

    tour.status = targetStatus;
    await tour.save();
    return tour;
  }

  async adminReviewTour(
    tourId: string,
    payload: {
      action: 'APPROVE' | 'REJECT' | 'PUBLISH' | 'ARCHIVE';
      rejectionReason?: string;
      isFeatured?: boolean;
    }
  ) {
    const tour = await TourModel.findById(tourId);
    if (!tour) throw new NotFoundError('Tour not found');

    switch (payload.action) {
      case 'APPROVE':
        tour.isApproved = true;
        tour.status = TourStatus.APPROVED;
        tour.rejectionReason = undefined;
        break;
      case 'REJECT':
        tour.isApproved = false;
        tour.status = TourStatus.REJECTED;
        tour.rejectionReason = payload.rejectionReason ?? 'Does not meet marketplace guidelines';
        break;
      case 'PUBLISH':
        tour.isApproved = true;
        tour.status = TourStatus.PUBLISHED;
        tour.rejectionReason = undefined;
        break;
      case 'ARCHIVE':
        tour.status = TourStatus.ARCHIVED;
        break;
    }

    if (payload.isFeatured !== undefined) {
      tour.isFeatured = payload.isFeatured;
    }

    await tour.save();
    return tour;
  }
}

export const tourService = new TourService();
