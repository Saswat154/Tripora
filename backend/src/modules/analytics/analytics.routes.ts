import { Request, Response, Router } from 'express';
import { BookingStatus, TourStatus, VendorStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { Permission, UserRole } from '../roles/role.types';
import { commissionService } from '../commissions/commission.service';

export class AnalyticsService {
  async getPlatformOverview() {
    const [
      confirmedBookingsList,
      bookingsByStatusRaw,
      totalUsers,
      approvedVendors,
      pendingVendors,
      publishedTours,
      pendingTours,
    ] = await Promise.all([
      prisma.booking.findMany({
        where: {
          bookingStatus: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
        },
        select: {
          vendorId: true,
          totalAmountPaise: true,
          totalSeats: true,
          commissionSnapshot: true,
          createdAt: true,
          vendor: { select: { businessName: true, isInternal: true } },
        },
      }),
      prisma.booking.groupBy({
        by: ['bookingStatus'],
        _count: { bookingStatus: true },
      }),
      prisma.user.count(),
      prisma.vendor.count({ where: { status: VendorStatus.APPROVED } }),
      prisma.vendor.count({ where: { status: VendorStatus.PENDING } }),
      prisma.tour.count({ where: { status: TourStatus.PUBLISHED } }),
      prisma.tour.count({ where: { status: TourStatus.PENDING_APPROVAL } }),
    ]);

    let gmvPaise = 0;
    let commissionPaise = 0;
    let vendorNetPaise = 0;
    let totalTravelers = 0;

    const monthMap = new Map<
      string,
      { year: number; month: number; gmvPaise: number; commissionPaise: number; bookings: number }
    >();
    const vendorMap = new Map<
      string,
      { vendorId: string; businessName: string; isInternal: boolean; gmvPaise: number; bookings: number }
    >();

    for (const b of confirmedBookingsList) {
      const snap = b.commissionSnapshot as {
        commissionAmountPaise?: number;
        vendorNetPaise?: number;
      };
      const comm = snap?.commissionAmountPaise ?? 0;
      const vNet = snap?.vendorNetPaise ?? 0;

      gmvPaise += b.totalAmountPaise;
      commissionPaise += comm;
      vendorNetPaise += vNet;
      totalTravelers += b.totalSeats;

      const d = b.createdAt;
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
      const m = monthMap.get(key) ?? {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        gmvPaise: 0,
        commissionPaise: 0,
        bookings: 0,
      };
      m.gmvPaise += b.totalAmountPaise;
      m.commissionPaise += comm;
      m.bookings += 1;
      monthMap.set(key, m);

      const v = vendorMap.get(b.vendorId) ?? {
        vendorId: b.vendorId,
        businessName: b.vendor.businessName,
        isInternal: b.vendor.isInternal,
        gmvPaise: 0,
        bookings: 0,
      };
      v.gmvPaise += b.totalAmountPaise;
      v.bookings += 1;
      vendorMap.set(b.vendorId, v);
    }

    const monthlyRevenue = Array.from(monthMap.values())
      .sort((a, b) => a.year - b.year || a.month - b.month)
      .slice(0, 12)
      .map((m) => ({
        _id: { year: m.year, month: m.month },
        gmvPaise: m.gmvPaise,
        commissionPaise: m.commissionPaise,
        bookings: m.bookings,
      }));

    const topVendors = Array.from(vendorMap.values())
      .sort((a, b) => b.gmvPaise - a.gmvPaise)
      .slice(0, 5);

    const bookingsByStatus = bookingsByStatusRaw.map((row) => ({
      _id: row.bookingStatus,
      count: row._count.bookingStatus,
    }));

    return {
      totals: {
        gmvPaise,
        commissionPaise,
        vendorNetPaise,
        confirmedBookings: confirmedBookingsList.length,
        totalTravelers,
      },
      bookingsByStatus,
      counts: {
        totalUsers,
        approvedVendors,
        pendingVendors,
        publishedTours,
        pendingTours,
      },
      monthlyRevenue,
      topVendors,
    };
  }

  async getVendorOverview(vendorId: string) {
    const [confirmedAgg, activeTours, upcomingDepartures, balanceSummary, recentBookings] =
      await Promise.all([
        prisma.booking.aggregate({
          where: {
            vendorId,
            bookingStatus: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
          },
          _sum: { totalAmountPaise: true, totalSeats: true },
          _count: { id: true },
        }),
        prisma.tour.count({ where: { vendorId, status: TourStatus.PUBLISHED } }),
        prisma.tourDeparture.count({
          where: { vendorId, startDate: { gte: new Date() } },
        }),
        commissionService.getVendorBalanceSummary(vendorId),
        prisma.booking.findMany({
          where: { vendorId },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            bookingReference: true,
            tourSnapshot: true,
            totalAmountPaise: true,
            bookingStatus: true,
            createdAt: true,
          },
        }),
      ]);

    return {
      metrics: {
        totalRevenuePaise: confirmedAgg._sum.totalAmountPaise ?? 0,
        confirmedBookings: confirmedAgg._count.id,
        totalTravelers: confirmedAgg._sum.totalSeats ?? 0,
      },
      activeTours,
      upcomingDepartures,
      balanceSummary,
      recentBookings,
    };
  }

  async getVendorCustomers(vendorId: string) {
    const bookings = await prisma.booking.findMany({
      where: {
        vendorId,
        bookingStatus: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        customerId: true,
        totalAmountPaise: true,
        totalSeats: true,
        createdAt: true,
        leadContact: true,
      },
    });

    const customerMap = new Map<
      string,
      {
        _id: string;
        bookingsCount: number;
        totalSpentPaise: number;
        totalSeats: number;
        lastBookedAt: Date;
        leadContact: unknown;
      }
    >();

    for (const b of bookings) {
      const existing = customerMap.get(b.customerId) ?? {
        _id: b.customerId,
        bookingsCount: 0,
        totalSpentPaise: 0,
        totalSeats: 0,
        lastBookedAt: b.createdAt,
        leadContact: b.leadContact,
      };
      existing.bookingsCount += 1;
      existing.totalSpentPaise += b.totalAmountPaise;
      existing.totalSeats += b.totalSeats;
      if (b.createdAt > existing.lastBookedAt) existing.lastBookedAt = b.createdAt;
      customerMap.set(b.customerId, existing);
    }

    return Array.from(customerMap.values())
      .sort((a, b) => b.lastBookedAt.getTime() - a.lastBookedAt.getTime())
      .slice(0, 100);
  }
}

export const analyticsService = new AnalyticsService();

const router = Router();
router.use(authenticate);

router.get(
  '/admin/overview',
  authorize([UserRole.SUPER_ADMIN, UserRole.ADMIN], [Permission.VIEW_ANALYTICS]),
  asyncHandler(async (_req: Request, res: Response) => {
    const data = await analyticsService.getPlatformOverview();
    res.json({ success: true, data });
  })
);

router.get(
  '/vendor/overview',
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  asyncHandler(async (req: Request, res: Response) => {
    const data = await analyticsService.getVendorOverview(req.user!.vendorId!);
    res.json({ success: true, data });
  })
);

router.get(
  '/vendor/customers',
  authorize([UserRole.VENDOR, UserRole.INTERNAL_VENDOR]),
  asyncHandler(async (req: Request, res: Response) => {
    const data = await analyticsService.getVendorCustomers(req.user!.vendorId!);
    res.json({ success: true, data });
  })
);

export default router;
