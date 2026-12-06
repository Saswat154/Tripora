import mongoose from 'mongoose';
import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { asyncHandler } from '../../utils/asyncHandler';
import { Permission, UserRole } from '../roles/role.types';
import { BookingModel, BookingStatus } from '../bookings/booking.model';
import { TourModel, TourStatus } from '../tours/tour.model';
import { VendorModel, VendorStatus } from '../vendors/vendor.model';
import { UserModel } from '../users/user.model';
import { TourDepartureModel } from '../departures/departure.model';
import { commissionService } from '../commissions/commission.service';

export class AnalyticsService {
  async getPlatformOverview() {
    const [
      revenueAgg,
      bookingsByStatus,
      totalUsers,
      totalVendors,
      pendingVendors,
      publishedTours,
      pendingTours,
      monthlyRevenue,
      topVendors,
    ] = await Promise.all([
      BookingModel.aggregate([
        {
          $match: {
            bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: null,
            gmvPaise: { $sum: '$totalAmountPaise' },
            commissionPaise: { $sum: '$commissionSnapshot.commissionAmountPaise' },
            vendorNetPaise: { $sum: '$commissionSnapshot.vendorNetPaise' },
            confirmedBookings: { $sum: 1 },
            totalTravelers: { $sum: '$totalSeats' },
          },
        },
      ]),
      BookingModel.aggregate([
        { $group: { _id: '$bookingStatus', count: { $sum: 1 } } },
      ]),
      UserModel.countDocuments(),
      VendorModel.countDocuments({ status: VendorStatus.APPROVED }),
      VendorModel.countDocuments({ status: VendorStatus.PENDING }),
      TourModel.countDocuments({ status: TourStatus.PUBLISHED }),
      TourModel.countDocuments({ status: TourStatus.PENDING_APPROVAL }),
      BookingModel.aggregate([
        {
          $match: {
            bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            gmvPaise: { $sum: '$totalAmountPaise' },
            commissionPaise: { $sum: '$commissionSnapshot.commissionAmountPaise' },
            bookings: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
        { $limit: 12 },
      ]),
      BookingModel.aggregate([
        {
          $match: {
            bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
          },
        },
        {
          $group: {
            _id: '$vendorId',
            gmvPaise: { $sum: '$totalAmountPaise' },
            bookings: { $sum: 1 },
          },
        },
        { $sort: { gmvPaise: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'vendors',
            localField: '_id',
            foreignField: '_id',
            as: 'vendor',
          },
        },
        { $unwind: '$vendor' },
        {
          $project: {
            vendorId: '$_id',
            businessName: '$vendor.businessName',
            isInternal: '$vendor.isInternal',
            gmvPaise: 1,
            bookings: 1,
          },
        },
      ]),
    ]);

    return {
      totals: revenueAgg[0] ?? {
        gmvPaise: 0,
        commissionPaise: 0,
        vendorNetPaise: 0,
        confirmedBookings: 0,
        totalTravelers: 0,
      },
      bookingsByStatus,
      counts: {
        totalUsers,
        approvedVendors: totalVendors,
        pendingVendors,
        publishedTours,
        pendingTours,
      },
      monthlyRevenue,
      topVendors,
    };
  }

  async getVendorOverview(vendorId: string) {
    const objectId = new mongoose.Types.ObjectId(vendorId);
    const [bookingAgg, activeTours, upcomingDepartures, balanceSummary, recentBookings] =
      await Promise.all([
        BookingModel.aggregate([
          {
            $match: {
              vendorId: objectId,
              bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
            },
          },
          {
            $group: {
              _id: null,
              totalRevenuePaise: { $sum: '$totalAmountPaise' },
              confirmedBookings: { $sum: 1 },
              totalTravelers: { $sum: '$totalSeats' },
            },
          },
        ]),
        TourModel.countDocuments({ vendorId: objectId, status: TourStatus.PUBLISHED }),
        TourDepartureModel.countDocuments({
          vendorId: objectId,
          startDate: { $gte: new Date() },
        }),
        commissionService.getVendorBalanceSummary(vendorId),
        BookingModel.find({ vendorId: objectId })
          .sort({ createdAt: -1 })
          .limit(5)
          .select('bookingReference tourSnapshot totalAmountPaise bookingStatus createdAt')
          .lean(),
      ]);

    return {
      metrics: bookingAgg[0] ?? {
        totalRevenuePaise: 0,
        confirmedBookings: 0,
        totalTravelers: 0,
      },
      activeTours,
      upcomingDepartures,
      balanceSummary,
      recentBookings,
    };
  }

  async getVendorCustomers(vendorId: string) {
    const objectId = new mongoose.Types.ObjectId(vendorId);
    return BookingModel.aggregate([
      {
        $match: {
          vendorId: objectId,
          bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
        },
      },
      {
        $group: {
          _id: '$customerId',
          bookingsCount: { $sum: 1 },
          totalSpentPaise: { $sum: '$totalAmountPaise' },
          totalSeats: { $sum: '$totalSeats' },
          lastBookedAt: { $max: '$createdAt' },
          leadContact: { $first: '$leadContact' },
        },
      },
      { $sort: { lastBookedAt: -1 } },
      { $limit: 100 },
    ]);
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
