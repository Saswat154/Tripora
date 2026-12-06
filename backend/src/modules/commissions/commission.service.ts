import mongoose, { ClientSession, Types } from 'mongoose';
import {
  BalanceBucket,
  CommissionLedgerModel,
  LedgerEntryType,
} from './commission.model';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { PayoutModel, PayoutStatus } from '../payouts/payout.model';

export class CommissionService {
  /**
   * Append-only ledger recording upon confirmed booking payment.
   * All monetary values are integer paise.
   */
  async recordBookingEarnings(params: {
    vendorId: string | Types.ObjectId;
    bookingId: string | Types.ObjectId;
    bookingReference: string;
    commissionableAmountPaise: number;
    commissionRateBps: number;
    commissionAmountPaise: number;
    session?: ClientSession | null;
  }) {
    const existing = await CommissionLedgerModel.findOne({
      bookingId: params.bookingId,
      entryType: LedgerEntryType.BOOKING_GROSS_CREDIT,
    }).session(params.session ?? null);

    if (existing) return; // Idempotent guard

    const entries = [
      {
        vendorId: params.vendorId,
        bookingId: params.bookingId,
        entryType: LedgerEntryType.BOOKING_GROSS_CREDIT,
        balanceBucket: BalanceBucket.PAYABLE,
        amountPaise: params.commissionableAmountPaise,
        commissionRateBps: params.commissionRateBps,
        description: `Gross booking earning for ${params.bookingReference}`,
      },
    ];

    if (params.commissionAmountPaise > 0) {
      entries.push({
        vendorId: params.vendorId,
        bookingId: params.bookingId,
        entryType: LedgerEntryType.PLATFORM_COMMISSION_DEBIT,
        balanceBucket: BalanceBucket.PAYABLE,
        amountPaise: -params.commissionAmountPaise,
        commissionRateBps: params.commissionRateBps,
        description: `Platform commission (${(params.commissionRateBps / 100).toFixed(2)}%) for ${params.bookingReference}`,
      });
    }

    await CommissionLedgerModel.create(entries, {
      session: params.session ?? undefined,
      ordered: true,
    });
  }

  /**
   * Append-only ledger reversal upon refund.
   */
  async recordRefundReversal(params: {
    vendorId: string | Types.ObjectId;
    bookingId: string | Types.ObjectId;
    refundId: string | Types.ObjectId;
    bookingReference: string;
    refundAmountPaise: number;
    commissionReversalPaise: number;
    session?: ClientSession | null;
  }) {
    const existing = await CommissionLedgerModel.findOne({
      refundId: params.refundId,
      entryType: LedgerEntryType.REFUND_DEBIT,
    }).session(params.session ?? null);

    if (existing) return;

    const entries: Record<string, unknown>[] = [
      {
        vendorId: params.vendorId,
        bookingId: params.bookingId,
        refundId: params.refundId,
        entryType: LedgerEntryType.REFUND_DEBIT,
        balanceBucket: BalanceBucket.PAYABLE,
        amountPaise: -params.refundAmountPaise,
        description: `Refund reversal debit for ${params.bookingReference}`,
      },
    ];

    if (params.commissionReversalPaise > 0) {
      entries.push({
        vendorId: params.vendorId,
        bookingId: params.bookingId,
        refundId: params.refundId,
        entryType: LedgerEntryType.COMMISSION_REVERSAL_CREDIT,
        balanceBucket: BalanceBucket.PAYABLE,
        amountPaise: params.commissionReversalPaise,
        description: `Platform commission reversal credit for ${params.bookingReference}`,
      });
    }

    await CommissionLedgerModel.create(entries, {
      session: params.session ?? undefined,
      ordered: true,
    });
  }

  async getVendorBalanceSummary(vendorId: string) {
    const objectId = new mongoose.Types.ObjectId(vendorId);

    const [ledgerAgg, payoutAgg] = await Promise.all([
      CommissionLedgerModel.aggregate([
        { $match: { vendorId: objectId } },
        {
          $group: {
            _id: '$entryType',
            totalPaise: { $sum: '$amountPaise' },
          },
        },
      ]),
      PayoutModel.aggregate([
        { $match: { vendorId: objectId } },
        {
          $group: {
            _id: '$status',
            totalPaise: { $sum: '$amountPaise' },
          },
        },
      ]),
    ]);

    const byType = new Map<string, number>();
    for (const row of ledgerAgg) {
      byType.set(row._id, row.totalPaise);
    }

    const byPayoutStatus = new Map<string, number>();
    for (const row of payoutAgg) {
      byPayoutStatus.set(row._id, row.totalPaise);
    }

    const grossEarningsPaise = byType.get(LedgerEntryType.BOOKING_GROSS_CREDIT) ?? 0;
    const totalCommissionsPaise = Math.abs(
      byType.get(LedgerEntryType.PLATFORM_COMMISSION_DEBIT) ?? 0
    );
    const totalRefundDebitsPaise = Math.abs(byType.get(LedgerEntryType.REFUND_DEBIT) ?? 0);
    const commissionReversalsPaise =
      byType.get(LedgerEntryType.COMMISSION_REVERSAL_CREDIT) ?? 0;
    const paidOutPaise = Math.abs(byType.get(LedgerEntryType.PAYOUT_DEBIT) ?? 0);
    const adjustmentsPaise = byType.get(LedgerEntryType.ADJUSTMENT) ?? 0;

    const netEarnedPaise =
      grossEarningsPaise -
      totalCommissionsPaise -
      totalRefundDebitsPaise +
      commissionReversalsPaise +
      adjustmentsPaise;

    const pendingPayoutRequestsPaise =
      (byPayoutStatus.get(PayoutStatus.REQUESTED) ?? 0) +
      (byPayoutStatus.get(PayoutStatus.PROCESSING) ?? 0);

    const payableBalancePaise = Math.max(
      0,
      netEarnedPaise - paidOutPaise - pendingPayoutRequestsPaise
    );

    return {
      grossEarningsPaise,
      totalCommissionsPaise: Math.max(0, totalCommissionsPaise - commissionReversalsPaise),
      totalRefundDebitsPaise,
      netEarnedPaise,
      paidOutPaise,
      pendingPayoutRequestsPaise,
      payableBalancePaise,
    };
  }

  async listStatements(
    filterScope: { vendorId?: string },
    query: Record<string, unknown>
  ) {
    const { page, limit, skip } = parsePagination(query);
    const filter: Record<string, unknown> = {};
    if (filterScope.vendorId) filter.vendorId = filterScope.vendorId;
    if (query.entryType) filter.entryType = query.entryType;

    const [items, total] = await Promise.all([
      CommissionLedgerModel.find(filter)
        .populate('vendorId', 'businessName slug isInternal')
        .populate('bookingId', 'bookingReference totalAmountPaise')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      CommissionLedgerModel.countDocuments(filter),
    ]);

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }
}

export const commissionService = new CommissionService();
