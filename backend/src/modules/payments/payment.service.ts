import crypto from 'crypto';
import {
  BookingActorType,
  BookingPaymentStatus,
  BookingStatus,
  HoldStatus,
  NotificationType,
  PaymentRecordStatus,
  Prisma,
} from '@prisma/client';
import { env } from '../../config/env';
import { getRazorpayClient, isRazorpayConfigured } from '../../config/razorpay';
import { prisma, withTransaction } from '../../config/database';
import { availabilityService } from '../availability/availability.service';
import { bookingService } from '../bookings/booking.service';
import { commissionService } from '../commissions/commission.service';
import { notificationService } from '../notifications/notification.service';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors';
import { generateOpaqueToken, timingSafeCompare } from '../../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';

export class PaymentService {
  async createRazorpayOrder(bookingId: string, customerId: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundError('Booking not found');
    if (booking.customerId !== customerId) {
      throw new ForbiddenError('Cannot initiate payment for another user booking');
    }

    if (booking.bookingStatus === BookingStatus.CONFIRMED) {
      throw new ConflictError('Booking is already confirmed and paid');
    }

    if (
      booking.bookingStatus === BookingStatus.FAILED ||
      booking.bookingStatus === BookingStatus.CANCELLED
    ) {
      throw new ConflictError(`Cannot pay for a booking in ${booking.bookingStatus} status`);
    }

    const hold = await prisma.inventoryHold.findUnique({ where: { bookingId: booking.id } });
    if (!hold || hold.status !== HoldStatus.ACTIVE || hold.expiresAt <= new Date()) {
      throw new ConflictError(
        'Your inventory reservation hold has expired. Please create a new booking.',
        'HOLD_EXPIRED'
      );
    }

    const existingPayment = await prisma.payment.findFirst({
      where: {
        bookingId: booking.id,
        status: PaymentRecordStatus.CREATED,
      },
    });
    if (existingPayment) {
      return {
        paymentId: existingPayment.id,
        razorpayOrderId: existingPayment.razorpayOrderId,
        amountPaise: existingPayment.amountPaise,
        currency: existingPayment.currency,
        keyId: env.RAZORPAY_KEY_ID,
        isTestMockMode: !isRazorpayConfigured(),
        bookingReference: booking.bookingReference,
      };
    }

    let razorpayOrderId: string;
    if (isRazorpayConfigured()) {
      const rp = getRazorpayClient();
      const order = await rp.orders.create({
        amount: booking.totalAmountPaise,
        currency: booking.currency || 'INR',
        receipt: booking.bookingReference,
        notes: {
          bookingId: booking.id,
          bookingReference: booking.bookingReference,
        },
      });
      razorpayOrderId = order.id;
    } else {
      razorpayOrderId = `order_test_${generateOpaqueToken(8)}`;
    }

    const payment = await prisma.payment.create({
      data: {
        bookingId: booking.id,
        customerId: booking.customerId,
        vendorId: booking.vendorId,
        razorpayOrderId,
        amountPaise: booking.totalAmountPaise,
        currency: booking.currency || 'INR',
        status: PaymentRecordStatus.CREATED,
      },
    });

    if (booking.bookingStatus === BookingStatus.PENDING) {
      await bookingService.transitionStatus({
        bookingId: booking.id,
        toStatus: BookingStatus.PAYMENT_PENDING,
        actorType: BookingActorType.CUSTOMER,
        changedBy: customerId,
        reason: `Razorpay order ${razorpayOrderId} initiated`,
      });
    }

    return {
      paymentId: payment.id,
      razorpayOrderId,
      amountPaise: payment.amountPaise,
      currency: payment.currency,
      keyId: env.RAZORPAY_KEY_ID,
      isTestMockMode: !isRazorpayConfigured(),
      bookingReference: booking.bookingReference,
    };
  }

  verifySignature(razorpayOrderId: string, razorpayPaymentId: string, signature: string): boolean {
    const expected = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
    return timingSafeCompare(expected, signature);
  }

  async verifyClientPayment(
    customerId: string,
    payload: {
      bookingId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  ) {
    const payment = await prisma.payment.findFirst({
      where: {
        bookingId: payload.bookingId,
        razorpayOrderId: payload.razorpayOrderId,
      },
    });
    if (!payment) throw new NotFoundError('Payment order not found');
    if (payment.customerId !== customerId) {
      throw new ForbiddenError('Access denied');
    }

    const valid = this.verifySignature(
      payload.razorpayOrderId,
      payload.razorpayPaymentId,
      payload.razorpaySignature
    );
    if (!valid) {
      throw new UnauthorizedError('Invalid Razorpay payment signature', 'INVALID_SIGNATURE');
    }

    return this.confirmCapturedPayment({
      razorpayOrderId: payload.razorpayOrderId,
      razorpayPaymentId: payload.razorpayPaymentId,
      razorpaySignature: payload.razorpaySignature,
      actorType: BookingActorType.CUSTOMER,
      changedBy: customerId,
    });
  }

  async confirmCapturedPayment(params: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string;
    method?: string;
    eventId?: string;
    actorType: 'CUSTOMER' | 'PAYMENT_WEBHOOK';
    changedBy?: string;
  }) {
    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId: params.razorpayOrderId },
    });
    if (!payment) throw new NotFoundError('Payment order not found');

    if (params.eventId && payment.webhookEventIds.includes(params.eventId)) {
      const existingBooking = await prisma.booking.findUnique({
        where: { id: payment.bookingId },
      });
      return { payment, booking: existingBooking, deduplicated: true };
    }

    if (payment.status === PaymentRecordStatus.CAPTURED) {
      if (params.eventId) {
        await prisma.payment.update({
          where: { id: payment.id },
          data: {
            webhookEventIds: Array.from(new Set([...payment.webhookEventIds, params.eventId])),
          },
        });
      }
      const existingBooking = await prisma.booking.findUnique({
        where: { id: payment.bookingId },
      });
      return { payment, booking: existingBooking, deduplicated: true };
    }

    const result = await withTransaction(async (tx) => {
      // Lock payment row for update to guarantee serial idempotency across concurrent webhooks
      await tx.$executeRaw`SELECT id FROM "payments" WHERE "id" = ${payment.id} FOR UPDATE`;
      const lockedPayment = await tx.payment.findUnique({ where: { id: payment.id } });
      if (!lockedPayment) throw new NotFoundError('Payment not found');

      if (lockedPayment.status === PaymentRecordStatus.CAPTURED) {
        const b = await tx.booking.findUnique({ where: { id: lockedPayment.bookingId } });
        return { payment: lockedPayment, booking: b, deduplicated: true };
      }

      const booking = await tx.booking.findUnique({ where: { id: lockedPayment.bookingId } });
      if (!booking) throw new NotFoundError('Booking not found');

      await availabilityService.confirmHoldAtomic(booking.id, tx);

      const nextEvents = params.eventId
        ? Array.from(new Set([...lockedPayment.webhookEventIds, params.eventId]))
        : lockedPayment.webhookEventIds;

      const updatedPayment = await tx.payment.update({
        where: { id: lockedPayment.id },
        data: {
          razorpayPaymentId: params.razorpayPaymentId,
          razorpaySignature: params.razorpaySignature ?? lockedPayment.razorpaySignature,
          method: params.method ?? lockedPayment.method,
          status: PaymentRecordStatus.CAPTURED,
          capturedAt: new Date(),
          webhookEventIds: nextEvents,
        },
      });

      const updatedBooking = await bookingService.transitionStatus({
        bookingId: booking.id,
        toStatus: BookingStatus.CONFIRMED,
        actorType: params.actorType as BookingActorType,
        changedBy: params.changedBy,
        reason: `Payment captured (${params.razorpayPaymentId})`,
        paymentStatus: BookingPaymentStatus.PAID,
        tx,
      });

      const commSnap = booking.commissionSnapshot as {
        commissionableAmountPaise: number;
        commissionRateBps: number;
        commissionAmountPaise: number;
      };
      await commissionService.recordBookingEarnings({
        vendorId: booking.vendorId,
        bookingId: booking.id,
        bookingReference: booking.bookingReference,
        commissionableAmountPaise: commSnap.commissionableAmountPaise,
        commissionRateBps: commSnap.commissionRateBps,
        commissionAmountPaise: commSnap.commissionAmountPaise,
        tx,
      });

      const discSnap = booking.discountSnapshot as { couponId?: string };
      await bookingService.incrementCouponOnConfirmation(discSnap.couponId, tx);

      await tx.tour.update({
        where: { id: booking.tourId },
        data: { totalBookingsCount: { increment: 1 } },
      });
      await tx.vendor.update({
        where: { id: booking.vendorId },
        data: { totalCompletedBookings: { increment: 1 } },
      });

      return { payment: updatedPayment, booking: updatedBooking, deduplicated: false };
    });

    if (!result.deduplicated && result.booking) {
      const lead = result.booking.leadContact as { email: string };
      const tourSnap = result.booking.tourSnapshot as { title: string };
      await notificationService.notifyUser({
        userId: result.booking.customerId,
        email: lead.email,
        type: NotificationType.BOOKING_CONFIRMED,
        title: `Booking Confirmed: ${result.booking.bookingReference}`,
        message: `Your booking for ${tourSnap.title} (${result.booking.totalSeats} seats) is confirmed!`,
        link: `/bookings/${result.booking.id}`,
      });
    }

    return result;
  }

  async failPaymentAndReleaseHold(params: {
    razorpayOrderId: string;
    reason?: string;
    eventId?: string;
    actorType: 'CUSTOMER' | 'PAYMENT_WEBHOOK' | 'SYSTEM';
    changedBy?: string;
  }) {
    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId: params.razorpayOrderId },
    });
    if (!payment) throw new NotFoundError('Payment order not found');

    if (params.eventId && payment.webhookEventIds.includes(params.eventId)) {
      return { payment, deduplicated: true };
    }
    if (payment.status === PaymentRecordStatus.CAPTURED) {
      return { payment, deduplicated: true };
    }

    const updatedPayment = await withTransaction(async (tx) => {
      const nextEvents = params.eventId
        ? Array.from(new Set([...payment.webhookEventIds, params.eventId]))
        : payment.webhookEventIds;

      const failReason = params.reason ?? 'Payment failed or cancelled';
      const p = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentRecordStatus.FAILED,
          failureReason: failReason,
          webhookEventIds: nextEvents,
        },
      });

      const booking = await tx.booking.findUnique({ where: { id: payment.bookingId } });
      if (
        booking &&
        (booking.bookingStatus === BookingStatus.PENDING ||
          booking.bookingStatus === BookingStatus.PAYMENT_PENDING)
      ) {
        await availabilityService.releaseHoldAtomic(booking.id, HoldStatus.RELEASED, tx);
        await bookingService.transitionStatus({
          bookingId: booking.id,
          toStatus: BookingStatus.FAILED,
          actorType: params.actorType as BookingActorType,
          changedBy: params.changedBy,
          reason: failReason,
          paymentStatus: BookingPaymentStatus.FAILED,
          tx,
        });
      }

      return p;
    });

    return { payment: updatedPayment, deduplicated: false };
  }

  async handleWebhook(rawBody: Buffer, signatureHeader: string, eventIdHeader?: string) {
    if (!signatureHeader) {
      throw new UnauthorizedError('Missing x-razorpay-signature header');
    }

    const expectedSig = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    if (!timingSafeCompare(expectedSig, signatureHeader)) {
      throw new UnauthorizedError('Invalid webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }

    let payload: {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            method?: string;
            error_description?: string;
          };
        };
      };
    };

    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestError('Malformed webhook JSON body');
    }

    const eventType = payload.event;
    const paymentEntity = payload.payload?.payment?.entity;
    const eventId =
      eventIdHeader || crypto.createHash('sha256').update(rawBody).digest('hex');

    if (!paymentEntity?.order_id) {
      return { ignored: true, eventType };
    }

    if (eventType === 'payment.captured' && paymentEntity.id) {
      const result = await this.confirmCapturedPayment({
        razorpayOrderId: paymentEntity.order_id,
        razorpayPaymentId: paymentEntity.id,
        method: paymentEntity.method,
        eventId,
        actorType: 'PAYMENT_WEBHOOK',
      });
      return { handled: true, eventType, deduplicated: result.deduplicated };
    }

    if (eventType === 'payment.failed') {
      const result = await this.failPaymentAndReleaseHold({
        razorpayOrderId: paymentEntity.order_id,
        reason: paymentEntity.error_description ?? 'Payment failed via Razorpay webhook',
        eventId,
        actorType: 'PAYMENT_WEBHOOK',
      });
      return { handled: true, eventType, deduplicated: result.deduplicated };
    }

    return { ignored: true, eventType };
  }

  async listPayments(
    filterScope: { vendorId?: string; customerId?: string },
    query: Record<string, unknown>
  ) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.PaymentWhereInput = {};
    if (filterScope.vendorId) where.vendorId = filterScope.vendorId;
    if (filterScope.customerId) where.customerId = filterScope.customerId;
    if (query.status) where.status = query.status as PaymentRecordStatus;

    const [rows, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          booking: {
            select: { id: true, bookingReference: true, tourSnapshot: true, bookingStatus: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.payment.count({ where }),
    ]);

    const items = rows.map(({ booking, ...p }) => ({ ...p, bookingId: booking }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }
}

export const paymentService = new PaymentService();
