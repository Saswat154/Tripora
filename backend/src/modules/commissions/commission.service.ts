import { BalanceBucket, LedgerEntryType, PayoutStatus, Prisma } from '@prisma/client';
import { DbClient, prisma } from '../../config/database';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';

export class CommissionService {
  async recordBookingEarnings(params: {
    vendorId: string;
    bookingId: string;
    bookingReference: string;
    commissionableAmountPaise: number;
    commissionRateBps: number;
    commissionAmountPaise: number;
    tx: DbClient;
  }) {
    const existing = await params.tx.commissionLedger.findFirst({
      where: {
        bookingId: params.bookingId,
        entryType: LedgerEntryType.BOOKING_GROSS_CREDIT,
      },
    });
    if (existing) return;

    const entries: Prisma.CommissionLedgerCreateManyInput[] = [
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

    await params.tx.commissionLedger.createMany({ data: entries });
  }

  async recordRefundReversal(params: {
    vendorId: string;
    bookingId: string;
    refundId: string;
    bookingReference: string;
    refundAmountPaise: number;
    commissionReversalPaise: number;
    tx: DbClient;
  }) {
    const existing = await params.tx.commissionLedger.findFirst({
      where: {
        refundId: params.refundId,
        entryType: LedgerEntryType.REFUND_DEBIT,
      },
    });
    if (existing) return;

    const entries: Prisma.CommissionLedgerCreateManyInput[] = [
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

    await params.tx.commissionLedger.createMany({ data: entries });
  }

  async getVendorBalanceSummary(vendorId: string) {
    const [ledgerAgg, payoutAgg] = await Promise.all([
      prisma.commissionLedger.groupBy({
        by: ['entryType'],
        where: { vendorId },
        _sum: { amountPaise: true },
      }),
      prisma.payout.groupBy({
        by: ['status'],
        where: { vendorId },
        _sum: { amountPaise: true },
      }),
    ]);

    const byType = new Map<string, number>();
    for (const row of ledgerAgg) {
      byType.set(row.entryType, row._sum.amountPaise ?? 0);
    }

    const byPayoutStatus = new Map<string, number>();
    for (const row of payoutAgg) {
      byPayoutStatus.set(row.status, row._sum.amountPaise ?? 0);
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
    const where: Prisma.CommissionLedgerWhereInput = {};
    if (filterScope.vendorId) where.vendorId = filterScope.vendorId;
    if (query.entryType) where.entryType = query.entryType as LedgerEntryType;

    const [rows, total] = await Promise.all([
      prisma.commissionLedger.findMany({
        where,
        include: {
          vendor: { select: { id: true, businessName: true, slug: true, isInternal: true } },
          booking: { select: { id: true, bookingReference: true, totalAmountPaise: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.commissionLedger.count({ where }),
    ]);

    const items = rows.map(({ vendor, booking, ...rest }) => ({
      ...rest,
      vendorId: vendor ?? rest.vendorId,
      bookingId: booking ?? rest.bookingId,
    }));

    return { items, meta: buildPaginationMeta(total, page, limit) };
  }
}

export const commissionService = new CommissionService();
