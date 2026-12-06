'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function VendorPayoutsPage() {
  const qc = useQueryClient();
  const [amountRupees, setAmountRupees] = useState('');
  const [error, setError] = useState<string | null>(null);

  const { data: ovRes } = useQuery({
    queryKey: ['vendor-overview-finance'],
    queryFn: () => dashboardApi.getVendorOverview(),
  });
  const { data: stmtRes } = useQuery({
    queryKey: ['vendor-statements'],
    queryFn: () => dashboardApi.getVendorStatements(),
  });
  const { data: payoutsRes } = useQuery({
    queryKey: ['vendor-payouts'],
    queryFn: () => dashboardApi.getVendorPayouts(),
  });

  const summary = ovRes?.data.balanceSummary;
  const statements = (stmtRes?.data ?? []) as {
    _id: string;
    entryType: string;
    amountPaise: number;
    description: string;
    createdAt: string;
  }[];
  const payouts = (payoutsRes?.data ?? []) as {
    _id: string;
    payoutReference: string;
    amountPaise: number;
    status: string;
    providerPayoutId?: string;
    createdAt: string;
  }[];

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await dashboardApi.requestPayout({
        amountPaise: Math.round(Number(amountRupees) * 100),
      });
      setAmountRupees('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['vendor-overview-finance'] }),
        qc.invalidateQueries({ queryKey: ['vendor-payouts'] }),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request payout');
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Commissions &amp; Payouts</h2>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Gross Earnings</CardTitle></CardHeader><CardContent className="font-display text-xl font-bold">{formatINR(summary?.grossEarningsPaise ?? 0)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Platform Commission</CardTitle></CardHeader><CardContent className="font-display text-xl font-bold text-amber-700">{formatINR(summary?.totalCommissionsPaise ?? 0)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Paid Out</CardTitle></CardHeader><CardContent className="font-display text-xl font-bold">{formatINR(summary?.paidOutPaise ?? 0)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Payable Balance</CardTitle></CardHeader><CardContent className="font-display text-xl font-bold text-emerald-700">{formatINR(summary?.payableBalancePaise ?? 0)}</CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Request Bank Payout</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleRequest} className="flex flex-col gap-3 sm:flex-row">
            <Input
              type="number"
              min={1000}
              required
              placeholder="Amount in INR (min ₹1,000)"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
            />
            <Button type="submit">Submit Payout Request</Button>
          </form>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Payout History</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-sm">
            {payouts.map((p) => (
              <div key={p._id} className="flex items-center justify-between py-3">
                <div>
                  <span className="font-mono text-xs font-bold">{p.payoutReference}</span>
                  <p className="text-xs text-slate-500">{formatDate(p.createdAt)} {p.providerPayoutId ? `· Ref ${p.providerPayoutId}` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold">{formatINR(p.amountPaise)}</span>
                  <StatusBadge status={p.status} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Commission Ledger Statements</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-sm">
            {statements.map((s) => (
              <div key={s._id} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium text-navy-900">{s.description}</p>
                  <p className="text-xs text-slate-500">{s.entryType} · {formatDate(s.createdAt)}</p>
                </div>
                <span className={`font-bold ${s.amountPaise >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {s.amountPaise >= 0 ? '+' : '-'}{formatINR(Math.abs(s.amountPaise))}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
