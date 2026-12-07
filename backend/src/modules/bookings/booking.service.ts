import crypto from 'crypto';
import {
  BookingActorType,
  BookingPaymentStatus,
  BookingStatus,
  HoldStatus,
  NotificationType,
  Prisma,
  TourStatus,
  VendorStatus,
} from '@prisma/client';
import { DbClient, prisma, withTransaction } from '../../config/database';
import { availabilityService } from '../availability/availability.service';
import { settingsService } from '../settings/settings.service';
import { couponService } from '../coupons/coupon.service';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors';
import { generateReferenceCode } from '../../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { notificationService } from '../notifications/notification.service';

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
    bookingId: string;
    fromStatus?: BookingStatus;
    toStatus: BookingStatus;
    changedBy?: string;
    actorType: BookingActorType;
    reason?: string;
    tx: DbClient;
  }) {
    await params.tx.bookingStatusHistory.create({
      data: {
        bookingId: params.bookingId,
        fromStatus: params.fromStatus,
        toStatus: params.toStatus,
        changedBy: params.changedBy,
        actorType: params.actorType,
        reason: params.reason,
      },
    });
  }

  async createBooking(
    customerId: string,
    payload: {
      tourId: string;
      departureId: string;
      adultsCount: number;
      childrenCount: number;
      leadContact: { name: string; email: string; phone: string };
      travelers: Record<string, unknown>[];
      selectedAddOnIds: string[];
      couponCode?: string;
      acceptTerms: true;
      idempotencyKey?: string;
    },
    headerIdempotencyKey?: string
  ) {
    const idempotencyKey =
      headerIdempotencyKey || payload.idempotencyKey || crypto.randomUUID();

    const existing = await prisma.booking.findUnique({
      where: {
        customerId_idempotencyKey: { customerId, idempotencyKey },
      },
    });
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
      prisma.tour.findUnique({ where: { id: payload.tourId } }),
      prisma.tourDeparture.findUnique({ where: { id: payload.departureId } }),
      settingsService.getSettings(),
    ]);

    if (!tour || tour.status !== TourStatus.PUBLISHED || !tour.isApproved) {
      throw new NotFoundError('Tour package is not available for booking');
    }

    if (!departure || departure.tourId !== tour.id) {
      throw new NotFoundError('Departure does not belong to this tour');
    }

    const vendor = await prisma.vendor.findUnique({ where: { id: tour.vendorId } });
    if (!vendor || vendor.status !== VendorStatus.APPROVED) {
      throw new BadRequestError('Travel vendor is currently unavailable');
    }

    if (totalSeats < tour.minGroupSize) {
      throw new BadRequestError(
        `Minimum group size for this tour is ${tour.minGroupSize} travelers`
      );
    }

    const adultUnitPaise = departure.adultPricePaise;
    const childUnitPaise = departure.childPricePaise;
    const adultsSubtotalPaise = adultUnitPaise * payload.adultsCount;
    const childrenSubtotalPaise = childUnitPaise * payload.childrenCount;

    const addOnsCatalog = (tour.optionalAddOns ?? []) as {
      _id?: string;
      id?: string;
      name: string;
      pricePaise: number;
      perPerson: boolean;
    }[];

    const selectedAddOns = payload.selectedAddOnIds.map((addOnId) => {
      const found = addOnsCatalog.find(
        (a) => a._id === addOnId || a.id === addOnId || a.name === addOnId
      );
      if (!found) {
        throw new BadRequestError(`Selected add-on "${addOnId}" does not exist on this tour`);
      }
      const quantity = found.perPerson ? totalSeats : 1;
      return {
        addOnId: found._id ?? found.id,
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
    let couponId: string | undefined;
    let appliedCouponCode: string | undefined;

    if (payload.couponCode && payload.couponCode.trim().length > 0) {
      const couponResult = await couponService.validateAndComputeDiscount({
        code: payload.couponCode,
        vendorId: vendor.id,
        grossSubtotalPaise,
      });
      discountAmountPaise = couponResult.discountPaise;
      couponId = couponResult.couponId;
      appliedCouponCode = couponResult.code;
    }

    const commissionableAmountPaise = Math.max(0, grossSubtotalPaise - discountAmountPaise);
    const taxRateBps = settings.taxRateBps;
    const taxAmountPaise = Math.round((commissionableAmountPaise * taxRateBps) / 10000);
    const totalAmountPaise = commissionableAmountPaise + taxAmountPaise;

    const commissionRateBps =
      vendor.commissionRateBps !== null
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

    return withTransaction(async (tx) => {
      const booking = await tx.booking.create({
        data: {
          bookingReference,
          idempotencyKey,
          customerId,
          vendorId: vendor.id,
          tourId: tour.id,
          departureId: departure.id,
          adultsCount: payload.adultsCount,
          childrenCount: payload.childrenCount,
          totalSeats,
          leadContact: payload.leadContact as unknown as Prisma.InputJsonValue,
          travelers: payload.travelers as unknown as Prisma.InputJsonValue,
          selectedAddOns: selectedAddOns as unknown as Prisma.InputJsonValue,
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
          } as unknown as Prisma.InputJsonValue,
          priceSnapshot: {
            adultUnitPaise,
            childUnitPaise,
            adultsSubtotalPaise,
            childrenSubtotalPaise,
            addOnsTotalPaise,
            grossSubtotalPaise,
          } as unknown as Prisma.InputJsonValue,
          taxSnapshot: {
            taxRateBps,
            taxAmountPaise,
          } as unknown as Prisma.InputJsonValue,
          discountSnapshot: {
            couponId,
            couponCode: appliedCouponCode,
            discountAmountPaise,
          } as unknown as Prisma.InputJsonValue,
          commissionSnapshot: {
            commissionRateBps,
            commissionableAmountPaise,
            commissionAmountPaise,
            vendorNetPaise,
          } as unknown as Prisma.InputJsonValue,
          totalAmountPaise,
          currency: tour.currency || 'INR',
          paymentStatus: BookingPaymentStatus.PENDING,
          bookingStatus: BookingStatus.PENDING,
          cancellationPolicySnapshot: tour.cancellationPolicy,
          termsAcceptedAt: new Date(),
          holdExpiresAt,
        },
      });

      await availabilityService.reserveSeatsAtomic({
        departureId: departure.id,
        bookingId: booking.id,
        seats: totalSeats,
        expiresAt: holdExpiresAt,
        tx,
      });

      await this.recordStatusHistory({
        bookingId: booking.id,
        toStatus: BookingStatus.PENDING,
        changedBy: customerId,
        actorType: BookingActorType.CUSTOMER,
        reason: 'Booking created and temporary inventory hold acquired',
        tx,
      });

      return booking;
    });
  }

  async transitionStatus(params: {
    bookingId: string;
    toStatus: BookingStatus;
    actorType: BookingActorType;
    changedBy?: string;
    reason?: string;
    paymentStatus?: BookingPaymentStatus;
    tx?: DbClient;
  }) {
    const db = params.tx ?? prisma;
    const booking = await db.booking.findUnique({ where: { id: params.bookingId } });
    if (!booking) throw new NotFoundError('Booking not found');

    const prevStatus = booking.bookingStatus;
    assertValidBookingTransition(prevStatus, params.toStatus);

    const updated = await db.booking.update({
      where: { id: booking.id },
      data: {
        bookingStatus: params.toStatus,
        paymentStatus: params.paymentStatus ?? booking.paymentStatus,
        confirmedAt:
          params.toStatus === BookingStatus.CONFIRMED && !booking.confirmedAt
            ? new Date()
            : booking.confirmedAt,
        cancelledAt:
          params.toStatus === BookingStatus.CANCELLED && !booking.cancelledAt
            ? new Date()
            : booking.cancelledAt,
        cancellationReason:
          params.toStatus === BookingStatus.CANCELLED && params.reason
            ? params.reason
            : booking.cancellationReason,
      },
    });

    if (prevStatus !== params.toStatus) {
      await this.recordStatusHistory({
        bookingId: booking.id,
        fromStatus: prevStatus,
        toStatus: params.toStatus,
        changedBy: params.changedBy,
        actorType: params.actorType,
        reason: params.reason,
        tx: db,
      });
    }

    return updated;
  }

  async listCustomerBookings(customerId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.BookingWhereInput = { customerId };
    if (query.status) where.bookingStatus = query.status as BookingStatus;

    const [rows, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          vendor: { select: { id: true, businessName: true, slug: true, logoUrl: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);

    const items = rows.map(({ vendor, ...b }) => ({ ...b, vendorId: vendor }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listVendorBookings(vendorId: string, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.BookingWhereInput = { vendorId };
    if (query.status) where.bookingStatus = query.status as BookingStatus;
    if (query.search) {
      const s = String(query.search);
      where.OR = [{ bookingReference: { contains: s, mode: 'insensitive' } }];
    }

    const [rows, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, email: true, phone: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);

    const items = rows.map(({ customer, ...b }) => ({ ...b, customerId: customer }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async listAdminBookings(query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.BookingWhereInput = {};
    if (query.status) where.bookingStatus = query.status as BookingStatus;
    if (query.vendorId) where.vendorId = String(query.vendorId);
    if (query.search) {
      const s = String(query.search);
      where.OR = [{ bookingReference: { contains: s, mode: 'insensitive' } }];
    }

    const [rows, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          vendor: { select: { id: true, businessName: true, slug: true, isInternal: true } },
          customer: { select: { id: true, name: true, email: true, phone: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);

    const items = rows.map(({ vendor, customer, ...b }) => ({
      ...b,
      vendorId: vendor,
      customerId: customer,
    }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async getBookingDetails(bookingId: string) {
    const row = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        vendor: {
          select: {
            id: true,
            businessName: true,
            slug: true,
            email: true,
            phone: true,
            isInternal: true,
            logoUrl: true,
          },
        },
        customer: { select: { id: true, name: true, email: true, phone: true } },
      },
    });
    if (!row) throw new NotFoundError('Booking not found');

    const history = await prisma.bookingStatusHistory.findMany({
      where: { bookingId: row.id },
      orderBy: { createdAt: 'asc' },
    });

    const { vendor, customer, ...rest } = row;
    return {
      booking: { ...rest, vendorId: vendor, customerId: customer },
      history,
    };
  }

  async getConfirmationDocument(bookingId: string) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        vendor: {
          select: {
            id: true,
            businessName: true,
            email: true,
            phone: true,
            businessAddress: true,
            city: true,
            state: true,
            country: true,
            gstNumber: true,
          },
        },
      },
    });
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
      vendor: booking.vendor,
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
    const booking = await prisma.booking.findUnique({ where: { id: params.bookingId } });
    if (!booking) throw new NotFoundError('Booking not found');

    if (params.actorType === 'CUSTOMER' && booking.customerId !== params.actorId) {
      throw new ForbiddenError('Cannot cancel another customer booking');
    }

    const updated = await withTransaction(async (tx) => {
      if (
        booking.bookingStatus === BookingStatus.PENDING ||
        booking.bookingStatus === BookingStatus.PAYMENT_PENDING
      ) {
        await availabilityService.releaseHoldAtomic(booking.id, HoldStatus.RELEASED, tx);
        return this.transitionStatus({
          bookingId: booking.id,
          toStatus: BookingStatus.CANCELLED,
          actorType: params.actorType as BookingActorType,
          changedBy: params.actorId,
          reason: params.reason,
          tx,
        });
      }

      if (booking.bookingStatus === BookingStatus.CONFIRMED) {
        await availabilityService.releaseConfirmedSeats(
          booking.id,
          booking.departureId,
          booking.totalSeats,
          tx
        );
        return this.transitionStatus({
          bookingId: booking.id,
          toStatus: BookingStatus.CANCELLED,
          actorType: params.actorType as BookingActorType,
          changedBy: params.actorId,
          reason: params.reason,
          tx,
        });
      }

      throw new ConflictError(
        `Booking in status ${booking.bookingStatus} cannot be cancelled`
      );
    });

    const lead = booking.leadContact as { email: string };
    const tourSnap = booking.tourSnapshot as { title: string };
    await notificationService.notifyUser({
      userId: booking.customerId,
      email: lead.email,
      type: NotificationType.BOOKING_CANCELLED,
      title: `Booking ${booking.bookingReference} Cancelled`,
      message: `Your booking for ${tourSnap.title} has been cancelled. Reason: ${params.reason}`,
      link: `/bookings/${booking.id}`,
    });

    return updated;
  }

  async incrementCouponOnConfirmation(couponId: string | undefined, tx: DbClient) {
    if (!couponId) return;
    await tx.coupon.update({
      where: { id: couponId },
      data: { usedCount: { increment: 1 } },
    });
  }
}

export const bookingService = new BookingService();
