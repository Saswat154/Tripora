import { VendorModel, VendorStatus } from './vendor.model';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination, slugify } from '../../utils/pagination';
import { TourModel, TourStatus } from '../tours/tour.model';

export class VendorService {
  async listPublicVendors(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = { status: VendorStatus.APPROVED };
    if (query.search) {
      const rx = new RegExp(String(query.search), 'i');
      filter.$or = [{ businessName: rx }, { city: rx }, { state: rx }];
    }

    const [items, total] = await Promise.all([
      VendorModel.find(filter)
        .select(
          'businessName slug businessDescription city state country logoUrl bannerUrl website isInternal ratingAverage ratingCount totalCompletedBookings'
        )
        .sort({ isInternal: -1, ratingAverage: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      VendorModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getPublicVendorProfile(slugOrId: string) {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const vendor = await VendorModel.findOne(
      isObjectId
        ? { _id: slugOrId, status: VendorStatus.APPROVED }
        : { slug: slugOrId, status: VendorStatus.APPROVED }
    )
      .select(
        'businessName slug ownerName businessDescription city state country logoUrl bannerUrl website isInternal ratingAverage ratingCount totalCompletedBookings createdAt'
      )
      .lean();

    if (!vendor) throw new NotFoundError('Vendor not found');

    const tours = await TourModel.find({
      vendorId: vendor._id,
      status: TourStatus.PUBLISHED,
    })
      .select('title slug shortDescription durationDays durationNights startingPricePaise coverImageUrl ratingAverage ratingCount tourType')
      .sort({ isFeatured: -1, createdAt: -1 })
      .limit(24)
      .lean();

    return { vendor, tours };
  }

  async getVendorById(vendorId: string) {
    const vendor = await VendorModel.findById(vendorId);
    if (!vendor) throw new NotFoundError('Vendor not found');
    return vendor;
  }

  async updateVendorProfile(vendorId: string, payload: Record<string, unknown>) {
    if (typeof payload.businessName === 'string') {
      const baseSlug = slugify(payload.businessName);
      const conflict = await VendorModel.findOne({ slug: baseSlug, _id: { $ne: vendorId } });
      payload.slug = conflict ? `${baseSlug}-${vendorId.slice(-4)}` : baseSlug;
    }

    const vendor = await VendorModel.findByIdAndUpdate(
      vendorId,
      { $set: payload },
      { new: true, runValidators: true }
    );
    if (!vendor) throw new NotFoundError('Vendor not found');
    return vendor;
  }

  async listAdminVendors(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    if (query.isInternal !== undefined) filter.isInternal = query.isInternal === 'true';
    if (query.search) {
      const rx = new RegExp(String(query.search), 'i');
      filter.$or = [{ businessName: rx }, { ownerName: rx }, { email: rx }, { city: rx }];
    }

    const [items, total] = await Promise.all([
      VendorModel.find(filter)
        .sort({ isInternal: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('ownerUserId', 'name email role status')
        .lean(),
      VendorModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async adminUpdateVendorStatus(
    vendorId: string,
    adminUserId: string,
    payload: {
      status: VendorStatus;
      rejectionReason?: string;
      commissionRateBps?: number;
    }
  ) {
    const vendor = await VendorModel.findById(vendorId);
    if (!vendor) throw new NotFoundError('Vendor not found');

    if (vendor.isInternal && payload.status !== VendorStatus.APPROVED) {
      throw new BadRequestError('Internal agency vendor must remain APPROVED');
    }

    vendor.status = payload.status;
    if (payload.status === VendorStatus.APPROVED) {
      vendor.approvedBy = adminUserId as unknown as typeof vendor.approvedBy;
      vendor.approvedAt = new Date();
      vendor.rejectionReason = undefined;
    }
    if (payload.rejectionReason !== undefined) {
      vendor.rejectionReason = payload.rejectionReason;
    }
    if (payload.commissionRateBps !== undefined) {
      vendor.commissionRateBps = payload.commissionRateBps;
    }

    await vendor.save();
    return vendor;
  }
}

export const vendorService = new VendorService();
