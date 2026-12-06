import { z } from 'zod';
import { getRazorpayClient, isRazorpayConfigured } from '../../config/razorpay';
import { withOptionalTransaction } from '../../config/database';
import { PaymentModel, PaymentRecordStatus } from '../payments/payment.model';
import { BookingModel, BookingPaymentStatus, BookingStatus } from '../bookings/booking.model';
import { RefundModel, RefundStatus } from './refund.model';
import { commissionService } from '../commissions/commission.service';
import { availabilityService } from '../availability/availability.service';
import { bookingService } from '../bookings/booking.service';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { generateOpaqueToken, generateReferenceCode } from '../../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { notificationService } from '../notifications/notification.service';
import { NotificationType } from '../notifications/notification.model';

export const initiateRefundSchema = z.object({
  bookingId: z.string().min(1),
  amountPaise: z.number().int().min(1).optional(),
  reason: z.string().min(4).max(500),
});

export class RefundService {
  async initiateRefund(
    initiatedBy: string,
    payload: { bookingId: string; amountPaise?: number; reason: string }
  ) {
    const booking = await BookingModel.findById(payload.bookingId);
    if (!booking) throw new NotFoundError('Booking not found');

    const payment = await PaymentModel.findOne({
      bookingId: booking._id,
      status: {
        $in: [PaymentRecordStatus.CAPTURED, PaymentRecordStatus.PARTIALLY_REFUNDED],
      },
    });
    if (!payment || !payment.razorpayPaymentId) {
      throw new BadRequestError('No captured payment found for this booking');
    }

    const refundableRemaining = payment.amountPaise - payment.refundedAmountPaise;
    const refundAmountPaise = payload.amountPaise ?? refundableRemaining;
    if (refundAmountPaise <= 0 || refundAmountPaise > refundableRemaining) {
      throw new ConflictError(
        `Invalid refund amount. Remaining refundable balance is ₹${(refundableRemaining / 100).toFixed(2)}`
      );
    }

    // Proportional commission reversal
    const commissionReversalPaise = Math.round(
      (booking.commissionSnapshot.commissionAmountPaise * refundAmountPaise) /
        Math.max(1, booking.totalAmountPaise)
    );

    let razorpayRefundId: string;
    if (isRazorpayConfigured()) {
      const rp = getRazorpayClient();
      const rpRefund = await rp.payments.refund(payment.razorpayPaymentId, {
        amount: refundAmountPaise,
        notes: { bookingReference: booking.bookingReference, reason: payload.reason },
      });
      razorpayRefundId = rpRefund.id;
    } else {
      razorpayRefundId = `rfnd_test_${generateOpaqueToken(8)}`;
    }

    const refund = await withOptionalTransaction(async (session) => {
      const [createdRefund] = await RefundModel.create(
        [
          {
            refundReference: generateReferenceCode('RFD'),
            bookingId: booking._id,
            paymentId: payment._id,
            vendorId: booking.vendorId,
            customerId: booking.customerId,
            amountPaise: refundAmountPaise,
            commissionReversalPaise,
            razorpayRefundId,
            reason: payload.reason,
            status: RefundStatus.PROCESSED,
            initiatedBy,
            processedAt: new Date(),
          },
        ],
        { session: session ?? undefined }
      );

      payment.refundedAmountPaise += refundAmountPaise;
      const isFullRefund = payment.refundedAmountPaise >= payment.amountPaise;
      payment.status = isFullRefund
        ? PaymentRecordStatus.REFUNDED
        : PaymentRecordStatus.PARTIALLY_REFUNDED;
      await payment.save({ session: session ?? undefined });

      booking.paymentStatus = isFullRefund
        ? BookingPaymentStatus.REFUNDED
        : BookingPaymentStatus.PARTIALLY_REFUNDED;

      if (isFullRefund && booking.bookingStatus !== BookingStatus.CANCELLED) {
        await availabilityService.releaseConfirmedSeats(
          booking._id,
          booking.departureId,
          booking.totalSeats,
          session
        );
        await bookingService.transitionStatus({
          bookingId: booking._id,
          toStatus: BookingStatus.CANCELLED,
          actorType: 'ADMIN',
          changedBy: initiatedBy,
          reason: `Full refund processed: ${payload.reason}`,
          paymentStatus: BookingPaymentStatus.REFUNDED,
          session,
        });
      } else {
        await booking.save({ session: session ?? undefined });
      }

      await commissionService.recordRefundReversal({
        vendorId: booking.vendorId,
        bookingId: booking._id,
        refundId: createdRefund._id,
        bookingReference: booking.bookingReference,
        refundAmountPaise,
        commissionReversalPaise,
        session,
      });

      return createdRefund;
    });

    await notificationService.notifyUser({
      userId: booking.customerId.toString(),
      email: booking.leadContact.email,
      type: NotificationType.REFUND_PROCESSED,
      title: `Refund Processed for ${booking.bookingReference}`,
      message: `A refund of ₹${(refundAmountPaise / 100).toFixed(2)} has been initiated (Ref: ${refund.refundReference}).`,
      link: `/bookings/${booking._id.toString()}`,
    });

    return refund;
  }

  async listRefunds(filterScope: { vendorId?: string; customerId?: string }, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (filterScope.vendorId) filter.vendorId = filterScope.vendorId;
    if (filterScope.customerId) filter.customerId = filterScope.customerId;

    const [items, total] = await Promise.all([
      RefundModel.find(filter)
        .populate('bookingId', 'bookingReference totalAmountPaise')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      RefundModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }
}

export const refundService = new RefundService();
