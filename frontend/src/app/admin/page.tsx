'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export default function AdminOverviewPage() {
  const { data: res } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => dashboardApi.getAdminOverview(),
  });

  const ov = res?.data;

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Marketplace Overview</h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Confirmed GMV</CardTitle></CardHeader><CardContent className="font-display text-2xl font-bold text-navy-900">{formatINR(ov?.totals.gmvPaise ?? 0)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Platform Commission</CardTitle></CardHeader><CardContent className="font-display text-2xl font-bold text-emerald-700">{formatINR(ov?.totals.commissionPaise ?? 0)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Approved Vendors</CardTitle></CardHeader><CardContent className="font-display text-2xl font-bold">{ov?.counts.approvedVendors ?? 0} <span className="text-xs font-normal text-amber-700">({ov?.counts.pendingVendors ?? 0} pending)</span></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs text-slate-500">Published Tours</CardTitle></CardHeader><CardContent className="font-display text-2xl font-bold">{ov?.counts.publishedTours ?? 0} <span className="text-xs font-normal text-amber-700">({ov?.counts.pendingTours ?? 0} pending)</span></CardContent></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Top Performing Vendors</CardTitle></CardHeader>
          <CardContent className="divide-y divide-slate-100 text-sm">
            {(ov?.topVendors ?? []).length === 0 ? (
              <p className="text-slate-500">No confirmed booking volume recorded yet.</p>
            ) : (
              ov!.topVendors.map((v) => (
                <div key={v.vendorId} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-navy-900">{v.businessName}</span>
                    {v.isInternal && <Badge variant="emerald">Internal Agency</Badge>}
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-navy-900">{formatINR(v.gmvPaise)}</span>
                    <p className="text-xs text-slate-500">{v.bookings} bookings</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Quick Moderation Queues</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Link href="/admin/vendors" className="flex items-center justify-between rounded-xl bg-slate-50 p-4 hover:bg-emerald-50">
              <span className="font-semibold">Vendor Applications Pending Review</span>
              <Badge variant="amber">{ov?.counts.pendingVendors ?? 0}</Badge>
            </Link>
            <Link href="/admin/tours" className="flex items-center justify-between rounded-xl bg-slate-50 p-4 hover:bg-emerald-50">
              <span className="font-semibold">Tours Pending Approval</span>
              <Badge variant="amber">{ov?.counts.pendingTours ?? 0}</Badge>
            </Link>
            <Link href="/admin/finance" className="flex items-center justify-between rounded-xl bg-slate-50 p-4 hover:bg-emerald-50">
              <span className="font-semibold">Confirmed Bookings &amp; Refunds</span>
              <Badge variant="emerald">{ov?.totals.confirmedBookings ?? 0}</Badge>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
