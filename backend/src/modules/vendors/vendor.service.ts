import { Prisma, TourStatus, VendorStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { BadRequestError, NotFoundError } from '../../utils/errors';
import { buildPaginationMeta, parsePagination, slugify } from '../../utils/pagination';

export class VendorService {
  async listPublicVendors(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.VendorWhereInput = { status: VendorStatus.APPROVED };
    if (query.search) {
      const s = String(query.search);
      where.OR = [
        { businessName: { contains: s, mode: 'insensitive' } },
        { city: { contains: s, mode: 'insensitive' } },
        { state: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        select: {
          id: true,
          businessName: true,
          slug: true,
          businessDescription: true,
          city: true,
          state: true,
          country: true,
          logoUrl: true,
          bannerUrl: true,
          website: true,
          isInternal: true,
          ratingAverage: true,
          ratingCount: true,
          totalCompletedBookings: true,
        },
        orderBy: [{ isInternal: 'desc' }, { ratingAverage: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.vendor.count({ where }),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getPublicVendorProfile(slugOrId: string) {
    const vendor = await prisma.vendor.findFirst({
      where: {
        status: VendorStatus.APPROVED,
        OR: [{ id: slugOrId }, { slug: slugOrId }],
      },
      select: {
        id: true,
        businessName: true,
        slug: true,
        ownerName: true,
        businessDescription: true,
        city: true,
        state: true,
        country: true,
        logoUrl: true,
        bannerUrl: true,
        website: true,
        isInternal: true,
        ratingAverage: true,
        ratingCount: true,
        totalCompletedBookings: true,
        createdAt: true,
      },
    });

    if (!vendor) throw new NotFoundError('Vendor not found');

    const tours = await prisma.tour.findMany({
      where: {
        vendorId: vendor.id,
        status: TourStatus.PUBLISHED,
      },
      select: {
        id: true,
        title: true,
        slug: true,
        shortDescription: true,
        durationDays: true,
        durationNights: true,
        startingPricePaise: true,
        coverImageUrl: true,
        ratingAverage: true,
        ratingCount: true,
        tourType: true,
        vendorId: true,
      },
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      take: 24,
    });

    return { vendor, tours };
  }

  async getVendorById(vendorId: string) {
    const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundError('Vendor not found');
    return vendor;
  }

  async updateVendorProfile(vendorId: string, payload: Record<string, unknown>) {
    const existing = await prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!existing) throw new NotFoundError('Vendor not found');

    const data: Prisma.VendorUpdateInput = {};
    if (typeof payload.businessName === 'string') {
      data.businessName = payload.businessName;
      const baseSlug = slugify(payload.businessName) || 'vendor';
      const conflict = await prisma.vendor.findFirst({
        where: { slug: baseSlug, id: { not: vendorId } },
      });
      data.slug = conflict ? `${baseSlug}-${vendorId.slice(-4)}` : baseSlug;
    }
    if (typeof payload.ownerName === 'string') data.ownerName = payload.ownerName;
    if (typeof payload.phone === 'string') data.phone = payload.phone;
    if (typeof payload.businessDescription === 'string') {
      data.businessDescription = payload.businessDescription;
    }
    if (typeof payload.businessAddress === 'string') {
      data.businessAddress = payload.businessAddress;
    }
    if (typeof payload.city === 'string') data.city = payload.city;
    if (typeof payload.state === 'string') data.state = payload.state;
    if (typeof payload.country === 'string') data.country = payload.country;
    if (payload.gstNumber !== undefined) data.gstNumber = payload.gstNumber as string;
    if (payload.logoUrl !== undefined) data.logoUrl = (payload.logoUrl as string) || null;
    if (payload.bannerUrl !== undefined) data.bannerUrl = (payload.bannerUrl as string) || null;
    if (payload.website !== undefined) data.website = (payload.website as string) || null;
    if (payload.businessDocuments !== undefined) {
      data.businessDocuments = payload.businessDocuments as Prisma.InputJsonValue;
    }
    if (payload.payoutDetails !== undefined) {
      data.payoutDetails = payload.payoutDetails as Prisma.InputJsonValue;
    }

    return prisma.vendor.update({
      where: { id: vendorId },
      data,
    });
  }

  async listAdminVendors(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.VendorWhereInput = {};
    if (query.status) where.status = query.status as VendorStatus;
    if (query.isInternal !== undefined) where.isInternal = query.isInternal === 'true';
    if (query.search) {
      const s = String(query.search);
      where.OR = [
        { businessName: { contains: s, mode: 'insensitive' } },
        { ownerName: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { city: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.vendor.findMany({
        where,
        orderBy: [{ isInternal: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
        include: {
          owner: { select: { id: true, name: true, email: true, role: true, status: true } },
        },
      }),
      prisma.vendor.count({ where }),
    ]);

    const items = rows.map(({ owner, ...rest }) => ({
      ...rest,
      ownerUserId: owner ?? rest.ownerUserId,
    }));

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
    const vendor = await prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) throw new NotFoundError('Vendor not found');

    if (vendor.isInternal && payload.status !== VendorStatus.APPROVED) {
      throw new BadRequestError('Internal agency vendor must remain APPROVED');
    }

    const data: Prisma.VendorUpdateInput = {
      status: payload.status,
    };

    if (payload.status === VendorStatus.APPROVED) {
      data.approvedBy = adminUserId;
      data.approvedAt = new Date();
      data.rejectionReason = null;
    }
    if (payload.rejectionReason !== undefined) {
      data.rejectionReason = payload.rejectionReason;
    }
    if (payload.commissionRateBps !== undefined) {
      data.commissionRateBps = payload.commissionRateBps;
    }

    return prisma.vendor.update({
      where: { id: vendorId },
      data,
    });
  }
}

export const vendorService = new VendorService();
