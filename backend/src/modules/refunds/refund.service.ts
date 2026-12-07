import { z } from 'zod';
import {
  BookingActorType,
  BookingPaymentStatus,
  BookingStatus,
  NotificationType,
  PaymentRecordStatus,
  RefundStatus,
} from '@prisma/client';
import { getRazorpayClient, isRazorpayConfigured } from '../../config/razorpay';
import { prisma, withTransaction } from '../../config/database';
import { commissionService } from '../commissions/commission.service';
import { availabilityService } from '../availability/availability.service';
import { bookingService } from '../bookings/booking.service';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { generateOpaqueToken, generateReferenceCode } from '../../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { notificationService } from '../notifications/notification.service';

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
    const booking = await prisma.booking.findUnique({ where: { id: payload.bookingId } });
    if (!booking) throw new NotFoundError('Booking not found');

    const payment = await prisma.payment.findFirst({
      where: {
        bookingId: booking.id,
        status: {
          in: [PaymentRecordStatus.CAPTURED, PaymentRecordStatus.PARTIALLY_REFUNDED],
        },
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

    const commissionSnap = booking.commissionSnapshot as { commissionAmountPaise: number };
    const commissionReversalPaise = Math.round(
      (commissionSnap.commissionAmountPaise * refundAmountPaise) /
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

    const refund = await withTransaction(async (tx) => {
      const createdRefund = await tx.refund.create({
        data: {
          refundReference: generateReferenceCode('RFD'),
          bookingId: booking.id,
          paymentId: payment.id,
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
      });

      const nextRefundedTotal = payment.refundedAmountPaise + refundAmountPaise;
      const isFullRefund = nextRefundedTotal >= payment.amountPaise;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmountPaise: nextRefundedTotal,
          status: isFullRefund
            ? PaymentRecordStatus.REFUNDED
            : PaymentRecordStatus.PARTIALLY_REFUNDED,
        },
      });

      if (isFullRefund && booking.bookingStatus !== BookingStatus.CANCELLED) {
        await availabilityService.releaseConfirmedSeats(
          booking.id,
          booking.departureId,
          booking.totalSeats,
          tx
        );
        await bookingService.transitionStatus({
          bookingId: booking.id,
          toStatus: BookingStatus.CANCELLED,
          actorType: BookingActorType.ADMIN,
          changedBy: initiatedBy,
          reason: `Full refund processed: ${payload.reason}`,
          paymentStatus: BookingPaymentStatus.REFUNDED,
          tx,
        });
      } else {
        await tx.booking.update({
          where: { id: booking.id },
          data: {
            paymentStatus: isFullRefund
              ? BookingPaymentStatus.REFUNDED
              : BookingPaymentStatus.PARTIALLY_REFUNDED,
          },
        });
      }

      await commissionService.recordRefundReversal({
        vendorId: booking.vendorId,
        bookingId: booking.id,
        refundId: createdRefund.id,
        bookingReference: booking.bookingReference,
        refundAmountPaise,
        commissionReversalPaise,
        tx,
      });

      return createdRefund;
    });

    const lead = booking.leadContact as { email: string };
    await notificationService.notifyUser({
      userId: booking.customerId,
      email: lead.email,
      type: NotificationType.REFUND_PROCESSED,
      title: `Refund Processed for ${booking.bookingReference}`,
      message: `A refund of ₹${(refundAmountPaise / 100).toFixed(2)} has been initiated (Ref: ${refund.refundReference}).`,
      link: `/bookings/${booking.id}`,
    });

    return refund;
  }

  async listRefunds(
    filterScope: { vendorId?: string; customerId?: string },
    query: Record<string, unknown>
  ) {
    const { page, limit, skip } = parsePagination(query);
    const where: Record<string, unknown> = {};
    if (filterScope.vendorId) where.vendorId = filterScope.vendorId;
    if (filterScope.customerId) where.customerId = filterScope.customerId;

    const [rows, total] = await Promise.all([
      prisma.refund.findMany({
        where,
        include: {
          booking: { select: { id: true, bookingReference: true, totalAmountPaise: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.refund.count({ where }),
    ]);

    const items = rows.map(({ booking, ...r }) => ({ ...r, bookingId: booking }));
    return { items, meta: buildPaginationMeta(total, page, limit) };
  }
}

export const refundService = new RefundService();
