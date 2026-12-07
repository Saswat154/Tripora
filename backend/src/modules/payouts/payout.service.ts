import { z } from 'zod';
import {
  BalanceBucket,
  LedgerEntryType,
  NotificationType,
  PayoutStatus,
  Prisma,
} from '@prisma/client';
import { prisma, withTransaction } from '../../config/database';
import { commissionService } from '../commissions/commission.service';
import { settingsService } from '../settings/settings.service';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { generateReferenceCode } from '../../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { notificationService } from '../notifications/notification.service';

export const requestPayoutSchema = z.object({
  amountPaise: z.number().int().min(100),
  notes: z.string().max(500).optional(),
});

export const adminUpdatePayoutSchema = z.object({
  status: z.enum([
    PayoutStatus.PROCESSING,
    PayoutStatus.COMPLETED,
    PayoutStatus.FAILED,
    PayoutStatus.REJECTED,
  ]),
  providerPayoutId: z.string().optional(),
  failureReason: z.string().max(500).optional(),
  notes: z.string().max(500).optional(),
});

export class PayoutService {
  async requestPayout(
    vendorId: string,
    userId: string,
    payload: { amountPaise: number; notes?: string }
  ) {
    const settings = await settingsService.getSettings();
    if (payload.amountPaise < settings.minPayoutAmountPaise) {
      throw new BadRequestError(
        `Minimum payout request is ₹${(settings.minPayoutAmountPaise / 100).toFixed(2)}`
      );
    }

    const summary = await commissionService.getVendorBalanceSummary(vendorId);
    if (payload.amountPaise > summary.payableBalancePaise) {
      throw new BadRequestError(
        `Requested amount exceeds payable balance (₹${(summary.payableBalancePaise / 100).toFixed(2)})`
      );
    }

    return prisma.payout.create({
      data: {
        payoutReference: generateReferenceCode('PAY'),
        vendorId,
        amountPaise: payload.amountPaise,
        status: PayoutStatus.REQUESTED,
        requestedBy: userId,
        notes: payload.notes,
      },
    });
  }

  async listPayouts(filterScope: { vendorId?: string }, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const where: Prisma.PayoutWhereInput = {};
    if (filterScope.vendorId) where.vendorId = filterScope.vendorId;
    if (query.status) where.status = query.status as PayoutStatus;

    const [rows, total] = await Promise.all([
      prisma.payout.findMany({
        where,
        include: {
          vendor: {
            select: {
              id: true,
              businessName: true,
              slug: true,
              email: true,
              isInternal: true,
              payoutDetails: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.payout.count({ where }),
    ]);

    const items = rows.map(({ vendor, ...rest }) => ({
      ...rest,
      vendorId: vendor ?? rest.vendorId,
    }));

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async adminProcessPayout(
    payoutId: string,
    adminUserId: string,
    payload: z.infer<typeof adminUpdatePayoutSchema>
  ) {
    const payout = await prisma.payout.findUnique({ where: { id: payoutId } });
    if (!payout) throw new NotFoundError('Payout record not found');

    if (
      payout.status === PayoutStatus.COMPLETED ||
      payout.status === PayoutStatus.REJECTED ||
      payout.status === PayoutStatus.FAILED
    ) {
      throw new ConflictError(`Payout is already finalized in status ${payout.status}`);
    }

    if (payload.status === PayoutStatus.COMPLETED && !payload.providerPayoutId) {
      throw new BadRequestError(
        'Cannot mark payout COMPLETED without payment provider confirmation ID (providerPayoutId)'
      );
    }

    const updatedPayout = await withTransaction(async (tx) => {
      const updated = await tx.payout.update({
        where: { id: payoutId },
        data: {
          status: payload.status,
          processedBy: adminUserId,
          providerPayoutId: payload.providerPayoutId ?? payout.providerPayoutId,
          failureReason: payload.failureReason ?? payout.failureReason,
          notes: payload.notes ?? payout.notes,
          completedAt: payload.status === PayoutStatus.COMPLETED ? new Date() : undefined,
        },
      });

      if (payload.status === PayoutStatus.COMPLETED) {
        const existingLedger = await tx.commissionLedger.findFirst({
          where: {
            payoutId: updated.id,
            entryType: LedgerEntryType.PAYOUT_DEBIT,
          },
        });
        if (!existingLedger) {
          await tx.commissionLedger.create({
            data: {
              vendorId: updated.vendorId,
              payoutId: updated.id,
              entryType: LedgerEntryType.PAYOUT_DEBIT,
              balanceBucket: BalanceBucket.PAYABLE,
              amountPaise: -updated.amountPaise,
              description: `Completed payout ${updated.payoutReference} (Provider ref: ${payload.providerPayoutId})`,
            },
          });
        }
      }

      return updated;
    });

    if (payload.status === PayoutStatus.COMPLETED) {
      const vendor = await prisma.vendor.findUnique({ where: { id: updatedPayout.vendorId } });
      if (vendor) {
        await notificationService.notifyUser({
          userId: vendor.ownerUserId,
          email: vendor.email,
          type: NotificationType.PAYOUT_COMPLETED,
          title: `Payout ${updatedPayout.payoutReference} Completed`,
          message: `₹${(updatedPayout.amountPaise / 100).toFixed(2)} has been settled to your bank account (Ref: ${payload.providerPayoutId}).`,
          link: '/vendor/payouts',
        });
      }
    }

    return updatedPayout;
  }
}

export const payoutService = new PayoutService();
