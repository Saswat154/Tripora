'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function AdminFinancePage() {
  const qc = useQueryClient();
  const [providerRefs, setProviderRefs] = useState<Record<string, string>>({});

  const { data: bookingsRes } = useQuery({
    queryKey: ['admin-bookings'],
    queryFn: () => dashboardApi.getAdminBookings(),
  });
  const { data: payoutsRes } = useQuery({
    queryKey: ['admin-payouts'],
    queryFn: () => dashboardApi.getAdminPayouts(),
  });

  const bookings = bookingsRes?.data ?? [];
  const payouts = (payoutsRes?.data ?? []) as {
    _id: string;
    payoutReference: string;
    amountPaise: number;
    status: string;
    vendorId?: { businessName: string };
  }[];

  const handleRefund = async (bookingId: string) => {
    await dashboardApi.initiateRefund({
      bookingId,
      reason: 'Admin approved customer refund',
    });
    await qc.invalidateQueries({ queryKey: ['admin-bookings'] });
  };

  const handleCompletePayout = async (payoutId: string) => {
    const providerPayoutId = providerRefs[payoutId];
    if (!providerPayoutId) return;
    await dashboardApi.processPayout(payoutId, {
      status: 'COMPLETED',
      providerPayoutId,
    });
    await qc.invalidateQueries({ queryKey: ['admin-payouts'] });
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Bookings, Refunds &amp; Vendor Payouts</h2>

      <Card>
        <CardHeader><CardTitle>Vendor Payout Requests ({payouts.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-slate-100 text-sm">
          {payouts.map((p) => (
            <div key={p._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <span className="font-mono text-xs font-bold">{p.payoutReference}</span>
                <p className="font-semibold text-navy-900">{p.vendorId?.businessName}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{formatINR(p.amountPaise)}</span>
                <StatusBadge status={p.status} />
                {(p.status === 'REQUESTED' || p.status === 'PROCESSING') && (
                  <>
                    <Input
                      className="w-44 h-8 text-xs"
                      placeholder="Provider UTR / Payout ID"
                      value={providerRefs[p._id] || ''}
                      onChange={(e) => setProviderRefs({ ...providerRefs, [p._id]: e.target.value })}
                    />
                    <Button size="sm" onClick={() => handleCompletePayout(p._id)}>
                      Confirm Settlement
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>All Marketplace Bookings ({bookings.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-slate-100 text-sm">
          {bookings.map((b) => (
            <div key={b._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <span className="font-mono text-xs font-bold text-teal-700">{b.bookingReference}</span>
                <p className="font-semibold text-navy-900">{b.tourSnapshot.title}</p>
                <p className="text-xs text-slate-500">
                  {b.leadContact.name} · {formatDate(b.createdAt)} · Commission: {formatINR(b.commissionSnapshot.commissionAmountPaise)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold">{formatINR(b.totalAmountPaise)}</span>
                <StatusBadge status={b.bookingStatus} />
                {b.paymentStatus === 'PAID' && (
                  <Button size="sm" variant="outline" onClick={() => handleRefund(b._id)}>
                    Issue Full Refund
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
