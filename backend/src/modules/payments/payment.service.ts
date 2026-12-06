import crypto from 'crypto';
import { env } from '../../config/env';
import { getRazorpayClient, isRazorpayConfigured } from '../../config/razorpay';
import { withOptionalTransaction } from '../../config/database';
import { PaymentModel, PaymentRecordStatus } from './payment.model';
import {
  BookingModel,
  BookingPaymentStatus,
  BookingStatus,
} from '../bookings/booking.model';
import { HoldStatus, InventoryHoldModel } from '../availability/inventoryHold.model';
import { availabilityService } from '../availability/availability.service';
import { bookingService } from '../bookings/booking.service';
import { commissionService } from '../commissions/commission.service';
import { TourModel } from '../tours/tour.model';
import { VendorModel } from '../vendors/vendor.model';
import { notificationService } from '../notifications/notification.service';
import { NotificationType } from '../notifications/notification.model';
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
    const booking = await BookingModel.findById(bookingId);
    if (!booking) throw new NotFoundError('Booking not found');
    if (booking.customerId.toString() !== customerId) {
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

    const hold = await InventoryHoldModel.findOne({ bookingId: booking._id });
    if (!hold || hold.status !== HoldStatus.ACTIVE || hold.expiresAt <= new Date()) {
      throw new ConflictError(
        'Your inventory reservation hold has expired. Please create a new booking.',
        'HOLD_EXPIRED'
      );
    }

    // Reuse existing CREATED payment order if already generated for this booking
    const existingPayment = await PaymentModel.findOne({
      bookingId: booking._id,
      status: PaymentRecordStatus.CREATED,
    });
    if (existingPayment) {
      return {
        paymentId: existingPayment._id,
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
          bookingId: booking._id.toString(),
          bookingReference: booking.bookingReference,
        },
      });
      razorpayOrderId = order.id;
    } else {
      razorpayOrderId = `order_test_${generateOpaqueToken(8)}`;
    }

    const payment = await PaymentModel.create({
      bookingId: booking._id,
      customerId: booking.customerId,
      vendorId: booking.vendorId,
      razorpayOrderId,
      amountPaise: booking.totalAmountPaise,
      currency: booking.currency || 'INR',
      status: PaymentRecordStatus.CREATED,
    });

    if (booking.bookingStatus === BookingStatus.PENDING) {
      await bookingService.transitionStatus({
        bookingId: booking._id,
        toStatus: BookingStatus.PAYMENT_PENDING,
        actorType: 'CUSTOMER',
        changedBy: customerId,
        reason: `Razorpay order ${razorpayOrderId} initiated`,
      });
    }

    return {
      paymentId: payment._id,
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
    const payment = await PaymentModel.findOne({
      bookingId: payload.bookingId,
      razorpayOrderId: payload.razorpayOrderId,
    });
    if (!payment) throw new NotFoundError('Payment order not found');
    if (payment.customerId.toString() !== customerId) {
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
      actorType: 'CUSTOMER',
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
    const payment = await PaymentModel.findOne({ razorpayOrderId: params.razorpayOrderId });
    if (!payment) throw new NotFoundError('Payment order not found');

    if (params.eventId && payment.webhookEventIds.includes(params.eventId)) {
      const existingBooking = await BookingModel.findById(payment.bookingId);
      return { payment, booking: existingBooking, deduplicated: true };
    }

    if (payment.status === PaymentRecordStatus.CAPTURED) {
      if (params.eventId) {
        await PaymentModel.updateOne(
          { _id: payment._id },
          { $addToSet: { webhookEventIds: params.eventId } }
        );
      }
      const existingBooking = await BookingModel.findById(payment.bookingId);
      return { payment, booking: existingBooking, deduplicated: true };
    }

    const result = await withOptionalTransaction(async (session) => {
      const lockedPayment = await PaymentModel.findOne({ _id: payment._id }).session(
        session ?? null
      );
      if (!lockedPayment) throw new NotFoundError('Payment not found');

      if (lockedPayment.status === PaymentRecordStatus.CAPTURED) {
        const b = await BookingModel.findById(lockedPayment.bookingId).session(session ?? null);
        return { payment: lockedPayment, booking: b, deduplicated: true };
      }

      const booking = await BookingModel.findById(lockedPayment.bookingId).session(
        session ?? null
      );
      if (!booking) throw new NotFoundError('Booking not found');

      // Confirm inventory hold atomically
      await availabilityService.confirmHoldAtomic(booking._id, session);

      // Update payment record
      lockedPayment.razorpayPaymentId = params.razorpayPaymentId;
      if (params.razorpaySignature) lockedPayment.razorpaySignature = params.razorpaySignature;
      if (params.method) lockedPayment.method = params.method;
      lockedPayment.status = PaymentRecordStatus.CAPTURED;
      lockedPayment.capturedAt = new Date();
      if (params.eventId) {
        lockedPayment.webhookEventIds.push(params.eventId);
      }
      await lockedPayment.save({ session: session ?? undefined });

      // Transition booking to CONFIRMED
      const updatedBooking = await bookingService.transitionStatus({
        bookingId: booking._id,
        toStatus: BookingStatus.CONFIRMED,
        actorType: params.actorType,
        changedBy: params.changedBy,
        reason: `Payment captured (${params.razorpayPaymentId})`,
        paymentStatus: BookingPaymentStatus.PAID,
        session,
      });

      // Record immutable commission ledger entries
      await commissionService.recordBookingEarnings({
        vendorId: booking.vendorId,
        bookingId: booking._id,
        bookingReference: booking.bookingReference,
        commissionableAmountPaise: booking.commissionSnapshot.commissionableAmountPaise,
        commissionRateBps: booking.commissionSnapshot.commissionRateBps,
        commissionAmountPaise: booking.commissionSnapshot.commissionAmountPaise,
        session,
      });

      // Increment coupon usage and counters
      await bookingService.incrementCouponOnConfirmation(
        booking.discountSnapshot.couponId,
        session
      );
      await TourModel.updateOne(
        { _id: booking.tourId },
        { $inc: { totalBookingsCount: 1 } },
        { session: session ?? undefined }
      );
      await VendorModel.updateOne(
        { _id: booking.vendorId },
        { $inc: { totalCompletedBookings: 1 } },
        { session: session ?? undefined }
      );

      return { payment: lockedPayment, booking: updatedBooking, deduplicated: false };
    });

    if (!result.deduplicated && result.booking) {
      await notificationService.notifyUser({
        userId: result.booking.customerId.toString(),
        email: result.booking.leadContact.email,
        type: NotificationType.BOOKING_CONFIRMED,
        title: `Booking Confirmed: ${result.booking.bookingReference}`,
        message: `Your booking for ${result.booking.tourSnapshot.title} (${result.booking.totalSeats} seats) is confirmed!`,
        link: `/bookings/${result.booking._id.toString()}`,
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
    const payment = await PaymentModel.findOne({ razorpayOrderId: params.razorpayOrderId });
    if (!payment) throw new NotFoundError('Payment order not found');

    if (params.eventId && payment.webhookEventIds.includes(params.eventId)) {
      return { payment, deduplicated: true };
    }
    if (payment.status === PaymentRecordStatus.CAPTURED) {
      // Never downgrade an already captured payment
      return { payment, deduplicated: true };
    }

    await withOptionalTransaction(async (session) => {
      payment.status = PaymentRecordStatus.FAILED;
      payment.failureReason = params.reason ?? 'Payment failed or cancelled';
      if (params.eventId) payment.webhookEventIds.push(params.eventId);
      await payment.save({ session: session ?? undefined });

      const booking = await BookingModel.findById(payment.bookingId).session(session ?? null);
      if (
        booking &&
        (booking.bookingStatus === BookingStatus.PENDING ||
          booking.bookingStatus === BookingStatus.PAYMENT_PENDING)
      ) {
        await availabilityService.releaseHoldAtomic(
          booking._id,
          HoldStatus.RELEASED,
          session
        );
        await bookingService.transitionStatus({
          bookingId: booking._id,
          toStatus: BookingStatus.FAILED,
          actorType: params.actorType,
          changedBy: params.changedBy,
          reason: payment.failureReason,
          paymentStatus: BookingPaymentStatus.FAILED,
          session,
        });
      }
    });

    return { payment, deduplicated: false };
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
      eventIdHeader ||
      crypto.createHash('sha256').update(rawBody).digest('hex');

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

  async listPayments(filterScope: { vendorId?: string; customerId?: string }, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (filterScope.vendorId) filter.vendorId = filterScope.vendorId;
    if (filterScope.customerId) filter.customerId = filterScope.customerId;
    if (query.status) filter.status = query.status;

    const [items, total] = await Promise.all([
      PaymentModel.find(filter)
        .populate('bookingId', 'bookingReference tourSnapshot bookingStatus')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PaymentModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }
}

export const paymentService = new PaymentService();
