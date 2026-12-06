import crypto from 'crypto';
import { ClientSession, Types } from 'mongoose';
import {
  BookingModel,
  BookingPaymentStatus,
  BookingStatus,
  IBooking,
} from './booking.model';
import { BookingStatusHistoryModel } from './bookingStatusHistory.model';
import { TourModel, TourStatus } from '../tours/tour.model';
import { TourDepartureModel } from '../departures/departure.model';
import { VendorModel, VendorStatus } from '../vendors/vendor.model';
import { availabilityService } from '../availability/availability.service';
import { HoldStatus } from '../availability/inventoryHold.model';
import { settingsService } from '../settings/settings.service';
import { couponService } from '../coupons/coupon.service';
import { CouponModel } from '../coupons/coupon.model';
import { withOptionalTransaction } from '../../config/database';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors';
import { generateReferenceCode } from '../../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { notificationService } from '../notifications/notification.service';
import { NotificationType } from '../notifications/notification.model';

const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.PENDING]: [
    BookingStatus.PAYMENT_PENDING,
    BookingStatus.CONFIRMED,
    BookingStatus.FAILED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.PAYMENT_PENDING]: [
    BookingStatus.CONFIRMED,
    BookingStatus.FAILED,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.CONFIRMED]: [
    BookingStatus.CANCELLATION_REQUESTED,
    BookingStatus.CANCELLED,
    BookingStatus.COMPLETED,
  ],
  [BookingStatus.CANCELLATION_REQUESTED]: [
    BookingStatus.CANCELLED,
    BookingStatus.CONFIRMED,
  ],
  [BookingStatus.FAILED]: [],
  [BookingStatus.CANCELLED]: [],
  [BookingStatus.COMPLETED]: [],
};

export function assertValidBookingTransition(from: BookingStatus, to: BookingStatus) {
  if (from === to) return;
  const allowed = ALLOWED_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new ConflictError(`Invalid booking status transition from ${from} to ${to}`);
  }
}

export class BookingService {
  async recordStatusHistory(params: {
    bookingId: string | Types.ObjectId;
    fromStatus?: BookingStatus;
    toStatus: BookingStatus;
    changedBy?: string | Types.ObjectId;
    actorType: 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SYSTEM' | 'PAYMENT_WEBHOOK';
    reason?: string;
    session?: ClientSession | null;
  }) {
    await BookingStatusHistoryModel.create(
      [
        {
          bookingId: params.bookingId,
          fromStatus: params.fromStatus,
          toStatus: params.toStatus,
          changedBy: params.changedBy,
          actorType: params.actorType,
          reason: params.reason,
        },
      ],
      { session: params.session ?? undefined }
    );
  }

  async createBooking(
    customerId: string,
    payload: {
      tourId: string;
      departureId: string;
      adultsCount: number;
      childrenCount: number;
      leadContact: { name: string; email: string; phone: string };
      travelers: IBooking['travelers'];
      selectedAddOnIds: string[];
      couponCode?: string;
      acceptTerms: true;
      idempotencyKey?: string;
    },
    headerIdempotencyKey?: string
  ) {
    const idempotencyKey =
      headerIdempotencyKey || payload.idempotencyKey || crypto.randomUUID();

    // Idempotent duplicate check before touching inventory
    const existing = await BookingModel.findOne({ customerId, idempotencyKey });
    if (existing) {
      return existing;
    }

    const totalSeats = payload.adultsCount + payload.childrenCount;
    if (payload.travelers.length !== totalSeats) {
      throw new BadRequestError(
        `Traveler details count (${payload.travelers.length}) must match total passengers (${totalSeats})`
      );
    }

    const [tour, departure, settings] = await Promise.all([
      TourModel.findById(payload.tourId),
      TourDepartureModel.findById(payload.departureId),
      settingsService.getSettings(),
    ]);

    if (!tour || tour.status !== TourStatus.PUBLISHED || !tour.isApproved) {
      throw new NotFoundError('Tour package is not available for booking');
    }

    if (!departure || departure.tourId.toString() !== tour._id.toString()) {
      throw new NotFoundError('Departure does not belong to this tour');
    }

    const vendor = await VendorModel.findById(tour.vendorId);
    if (!vendor || vendor.status !== VendorStatus.APPROVED) {
      throw new BadRequestError('Travel vendor is currently unavailable');
    }

    if (totalSeats < tour.minGroupSize) {
      throw new BadRequestError(
        `Minimum group size for this tour is ${tour.minGroupSize} travelers`
      );
    }

    // Calculate pricing in integer minor currency units (paise)
    const adultUnitPaise = departure.adultPricePaise;
    const childUnitPaise = departure.childPricePaise;
    const adultsSubtotalPaise = adultUnitPaise * payload.adultsCount;
    const childrenSubtotalPaise = childUnitPaise * payload.childrenCount;

    const selectedAddOns = payload.selectedAddOnIds.map((addOnId) => {
      const found = tour.optionalAddOns.find(
        (a) => a._id?.toString() === addOnId || a.name === addOnId
      );
      if (!found) {
        throw new BadRequestError(`Selected add-on "${addOnId}" does not exist on this tour`);
      }
      const quantity = found.perPerson ? totalSeats : 1;
      return {
        addOnId: found._id?.toString(),
        name: found.name,
        unitPricePaise: found.pricePaise,
        perPerson: found.perPerson,
        quantity,
        totalPaise: found.pricePaise * quantity,
      };
    });

    const addOnsTotalPaise = selectedAddOns.reduce((sum, a) => sum + a.totalPaise, 0);
    const grossSubtotalPaise = adultsSubtotalPaise + childrenSubtotalPaise + addOnsTotalPaise;

    let discountAmountPaise = 0;
    let couponId: Types.ObjectId | undefined;
    let appliedCouponCode: string | undefined;

    if (payload.couponCode && payload.couponCode.trim().length > 0) {
      const couponResult = await couponService.validateAndComputeDiscount({
        code: payload.couponCode,
        vendorId: vendor._id.toString(),
        grossSubtotalPaise,
      });
      discountAmountPaise = couponResult.discountPaise;
      couponId = new Types.ObjectId(couponResult.couponId);
      appliedCouponCode = couponResult.code;
    }

    const commissionableAmountPaise = Math.max(0, grossSubtotalPaise - discountAmountPaise);
    const taxRateBps = settings.taxRateBps;
    const taxAmountPaise = Math.round((commissionableAmountPaise * taxRateBps) / 10000);
    const totalAmountPaise = commissionableAmountPaise + taxAmountPaise;

    const commissionRateBps =
      vendor.commissionRateBps !== undefined
        ? vendor.commissionRateBps
        : vendor.isInternal
          ? settings.internalVendorCommissionBps
          : settings.defaultCommissionBps;

    const commissionAmountPaise = Math.round(
      (commissionableAmountPaise * commissionRateBps) / 10000
    );
    const vendorNetPaise = commissionableAmountPaise - commissionAmountPaise;

    const holdExpiresAt = new Date(Date.now() + settings.holdDurationMinutes * 60 * 1000);
    const bookingReference = generateReferenceCode('TRP');

    const createdBooking = await withOptionalTransaction(async (session) => {
      const [booking] = await BookingModel.create(
        [
          {
            bookingReference,
            idempotencyKey,
            customerId,
            vendorId: vendor._id,
            tourId: tour._id,
            departureId: departure._id,
            adultsCount: payload.adultsCount,
            childrenCount: payload.childrenCount,
            totalSeats,
            leadContact: payload.leadContact,
            travelers: payload.travelers,
            selectedAddOns,
            tourSnapshot: {
              title: tour.title,
              slug: tour.slug,
              durationDays: tour.durationDays,
              durationNights: tour.durationNights,
              pickupLocation: tour.pickupLocation,
              dropLocation: tour.dropLocation,
              startDate: departure.startDate,
              endDate: departure.endDate,
              coverImageUrl: tour.coverImageUrl,
            },
            priceSnapshot: {
              adultUnitPaise,
              childUnitPaise,
              adultsSubtotalPaise,
              childrenSubtotalPaise,
              addOnsTotalPaise,
              grossSubtotalPaise,
            },
            taxSnapshot: {
              taxRateBps,
              taxAmountPaise,
            },
            discountSnapshot: {
              couponId,
              couponCode: appliedCouponCode,
              discountAmountPaise,
            },
            commissionSnapshot: {
              commissionRateBps,
              commissionableAmountPaise,
              commissionAmountPaise,
              vendorNetPaise,
            },
            totalAmountPaise,
            currency: tour.currency || 'INR',
            paymentStatus: BookingPaymentStatus.PENDING,
            bookingStatus: BookingStatus.PENDING,
            cancellationPolicySnapshot: tour.cancellationPolicy,
            termsAcceptedAt: new Date(),
            holdExpiresAt,
          },
        ],
        { session: session ?? undefined }
      );

      try {
        await availabilityService.reserveSeatsAtomic({
          departureId: departure._id,
          bookingId: booking._id,
          seats: totalSeats,
          expiresAt: holdExpiresAt,
          session,
        });
      } catch (err) {
        if (!session) {
          await BookingModel.deleteOne({ _id: booking._id });
        }
        throw err;
      }

      await this.recordStatusHistory({
        bookingId: booking._id,
        toStatus: BookingStatus.PENDING,
        changedBy: customerId,
        actorType: 'CUSTOMER',
        reason: 'Booking created and temporary inventory hold acquired',
        session,
      });

      return booking;
    });

    return createdBooking;
  }

  async transitionStatus(params: {
    bookingId: string | Types.ObjectId;
    toStatus: BookingStatus;
    actorType: 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SYSTEM' | 'PAYMENT_WEBHOOK';
    changedBy?: string;
    reason?: string;
    paymentStatus?: BookingPaymentStatus;
    session?: ClientSession | null;
  }) {
    const booking = await BookingModel.findById(params.bookingId).session(
      params.session ?? null
    );
    if (!booking) throw new NotFoundError('Booking not found');

    const prevStatus = booking.bookingStatus;
    assertValidBookingTransition(prevStatus, params.toStatus);

    booking.bookingStatus = params.toStatus;
    if (params.paymentStatus) booking.paymentStatus = params.paymentStatus;
    if (params.toStatus === BookingStatus.CONFIRMED && !booking.confirmedAt) {
      booking.confirmedAt = new Date();
    }
    if (params.toStatus === BookingStatus.CANCELLED && !booking.cancelledAt) {
      booking.cancelledAt = new Date();
      booking.cancellationReason = params.reason;
    }

    await booking.save({ session: params.session ?? undefined });

    if (prevStatus !== params.toStatus) {
      await this.recordStatusHistory({
        bookingId: booking._id,
        fromStatus: prevStatus,
        toStatus: params.toStatus,
        changedBy: params.changedBy,
        actorType: params.actorType,
        reason: params.reason,
        session: params.session,
      });
    }

    return booking;
  }

  async listCustomerBookings(customerId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = { customerId };
    if (query.status) filter.bookingStatus = query.status;

    const [items, total] = await Promise.all([
      BookingModel.find(filter)
        .populate('vendorId', 'businessName slug logoUrl')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      BookingModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listVendorBookings(vendorId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = { vendorId };
    if (query.status) filter.bookingStatus = query.status;
    if (query.search) {
      const rx = new RegExp(String(query.search), 'i');
      filter.$or = [
        { bookingReference: rx },
        { 'leadContact.name': rx },
        { 'leadContact.email': rx },
      ];
    }

    const [items, total] = await Promise.all([
      BookingModel.find(filter)
        .populate('customerId', 'name email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      BookingModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listAdminBookings(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (query.status) filter.bookingStatus = query.status;
    if (query.vendorId) filter.vendorId = query.vendorId;
    if (query.search) {
      const rx = new RegExp(String(query.search), 'i');
      filter.$or = [
        { bookingReference: rx },
        { 'leadContact.name': rx },
        { 'leadContact.email': rx },
      ];
    }

    const [items, total] = await Promise.all([
      BookingModel.find(filter)
        .populate('vendorId', 'businessName slug isInternal')
        .populate('customerId', 'name email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      BookingModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getBookingDetails(bookingId: string) {
    const booking = await BookingModel.findById(bookingId)
      .populate('vendorId', 'businessName slug email phone isInternal logoUrl')
      .populate('customerId', 'name email phone')
      .lean();
    if (!booking) throw new NotFoundError('Booking not found');

    const history = await BookingStatusHistoryModel.find({ bookingId: booking._id })
      .sort({ createdAt: 1 })
      .lean();

    return { booking, history };
  }

  async getConfirmationDocument(bookingId: string) {
    const booking = await BookingModel.findById(bookingId)
      .populate('vendorId', 'businessName email phone businessAddress city state country gstNumber')
      .lean();
    if (!booking) throw new NotFoundError('Booking not found');
    if (
      booking.bookingStatus !== BookingStatus.CONFIRMED &&
      booking.bookingStatus !== BookingStatus.COMPLETED
    ) {
      throw new BadRequestError(
        'Confirmation voucher is only available for confirmed bookings'
      );
    }

    return {
      documentType: 'TRIPORA_BOOKING_VOUCHER',
      generatedAt: new Date().toISOString(),
      bookingReference: booking.bookingReference,
      confirmedAt: booking.confirmedAt,
      leadContact: booking.leadContact,
      travelers: booking.travelers,
      tour: booking.tourSnapshot,
      vendor: booking.vendorId,
      selectedAddOns: booking.selectedAddOns,
      pricing: booking.priceSnapshot,
      taxes: booking.taxSnapshot,
      discount: booking.discountSnapshot,
      totalAmountPaise: booking.totalAmountPaise,
      currency: booking.currency,
      cancellationPolicy: booking.cancellationPolicySnapshot,
    };
  }

  async cancelBooking(params: {
    bookingId: string;
    actorId: string;
    actorType: 'CUSTOMER' | 'VENDOR' | 'ADMIN';
    reason: string;
  }) {
    const booking = await BookingModel.findById(params.bookingId);
    if (!booking) throw new NotFoundError('Booking not found');

    if (
      params.actorType === 'CUSTOMER' &&
      booking.customerId.toString() !== params.actorId
    ) {
      throw new ForbiddenError('Cannot cancel another customer booking');
    }

    const updated = await withOptionalTransaction(async (session) => {
      if (
        booking.bookingStatus === BookingStatus.PENDING ||
        booking.bookingStatus === BookingStatus.PAYMENT_PENDING
      ) {
        await availabilityService.releaseHoldAtomic(
          booking._id,
          HoldStatus.RELEASED,
          session
        );
        return this.transitionStatus({
          bookingId: booking._id,
          toStatus: BookingStatus.CANCELLED,
          actorType: params.actorType,
          changedBy: params.actorId,
          reason: params.reason,
          session,
        });
      }

      if (booking.bookingStatus === BookingStatus.CONFIRMED) {
        await availabilityService.releaseConfirmedSeats(
          booking._id,
          booking.departureId,
          booking.totalSeats,
          session
        );
        return this.transitionStatus({
          bookingId: booking._id,
          toStatus: BookingStatus.CANCELLED,
          actorType: params.actorType,
          changedBy: params.actorId,
          reason: params.reason,
          session,
        });
      }

      throw new ConflictError(
        `Booking in status ${booking.bookingStatus} cannot be cancelled`
      );
    });

    await notificationService.notifyUser({
      userId: booking.customerId.toString(),
      email: booking.leadContact.email,
      type: NotificationType.BOOKING_CANCELLED,
      title: `Booking ${booking.bookingReference} Cancelled`,
      message: `Your booking for ${booking.tourSnapshot.title} has been cancelled. Reason: ${params.reason}`,
      link: `/bookings/${booking._id.toString()}`,
    });

    return updated;
  }

  async incrementCouponOnConfirmation(couponId?: Types.ObjectId, session?: ClientSession | null) {
    if (!couponId) return;
    await CouponModel.updateOne(
      { _id: couponId },
      { $inc: { usedCount: 1 } },
      { session: session ?? undefined }
    );
  }
}

export const bookingService = new BookingService();
