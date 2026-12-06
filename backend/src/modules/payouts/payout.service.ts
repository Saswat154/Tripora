import { z } from 'zod';
import { PayoutModel, PayoutStatus } from './payout.model';
import { commissionService } from '../commissions/commission.service';
import { BalanceBucket, CommissionLedgerModel, LedgerEntryType } from '../commissions/commission.model';
import { settingsService } from '../settings/settings.service';
import { withOptionalTransaction } from '../../config/database';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { generateReferenceCode } from '../../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { notificationService } from '../notifications/notification.service';
import { NotificationType } from '../notifications/notification.model';
import { VendorModel } from '../vendors/vendor.model';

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

    return PayoutModel.create({
      payoutReference: generateReferenceCode('PAY'),
      vendorId,
      amountPaise: payload.amountPaise,
      status: PayoutStatus.REQUESTED,
      requestedBy: userId,
      notes: payload.notes,
    });
  }

  async listPayouts(filterScope: { vendorId?: string }, query: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (filterScope.vendorId) filter.vendorId = filterScope.vendorId;
    if (query.status) filter.status = query.status;

    const [items, total] = await Promise.all([
      PayoutModel.find(filter)
        .populate('vendorId', 'businessName slug email isInternal payoutDetails')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PayoutModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }

  async adminProcessPayout(
    payoutId: string,
    adminUserId: string,
    payload: z.infer<typeof adminUpdatePayoutSchema>
  ) {
    const payout = await PayoutModel.findById(payoutId);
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

    await withOptionalTransaction(async (session) => {
      payout.status = payload.status;
      payout.processedBy = adminUserId as unknown as typeof payout.processedBy;
      if (payload.providerPayoutId) payout.providerPayoutId = payload.providerPayoutId;
      if (payload.failureReason) payout.failureReason = payload.failureReason;
      if (payload.notes) payout.notes = payload.notes;

      if (payload.status === PayoutStatus.COMPLETED) {
        payout.completedAt = new Date();
        const existingLedger = await CommissionLedgerModel.findOne({
          payoutId: payout._id,
          entryType: LedgerEntryType.PAYOUT_DEBIT,
        }).session(session ?? null);

        if (!existingLedger) {
          await CommissionLedgerModel.create(
            [
              {
                vendorId: payout.vendorId,
                payoutId: payout._id,
                entryType: LedgerEntryType.PAYOUT_DEBIT,
                balanceBucket: BalanceBucket.PAYABLE,
                amountPaise: -payout.amountPaise,
                description: `Completed payout ${payout.payoutReference} (Provider ref: ${payload.providerPayoutId})`,
              },
            ],
            { session: session ?? undefined }
          );
        }
      }

      await payout.save({ session: session ?? undefined });
    });

    if (payload.status === PayoutStatus.COMPLETED) {
      const vendor = await VendorModel.findById(payout.vendorId);
      if (vendor) {
        await notificationService.notifyUser({
          userId: vendor.ownerUserId.toString(),
          email: vendor.email,
          type: NotificationType.PAYOUT_COMPLETED,
          title: `Payout ${payout.payoutReference} Completed`,
          message: `₹${(payout.amountPaise / 100).toFixed(2)} has been settled to your bank account (Ref: ${payload.providerPayoutId}).`,
          link: '/vendor/payouts',
        });
      }
    }

    return payout;
  }
}

export const payoutService = new PayoutService();
