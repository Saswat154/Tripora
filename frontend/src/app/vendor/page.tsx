'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';

export default function VendorOverviewPage() {
  const { data: overviewRes } = useQuery({
    queryKey: ['vendor-overview'],
    queryFn: () => dashboardApi.getVendorOverview(),
  });
  const { data: profileRes } = useQuery({
    queryKey: ['vendor-profile-me'],
    queryFn: () => dashboardApi.getMyVendorProfile(),
  });

  const ov = overviewRes?.data;
  const vendor = profileRes?.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-navy-900">
              {vendor?.businessName ?? 'Vendor Overview'}
            </h2>
            {vendor && <StatusBadge status={vendor.status} />}
          </div>
          <p className="text-sm text-slate-500">
            {vendor?.isInternal
              ? 'Tripora Flagship Internal Agency — zero platform commission'
              : 'Track departures, confirmed travelers, commissions, and payouts'}
          </p>
        </div>
        <Link href="/vendor/tours/new">
          <Button>+ Create Tour Package</Button>
        </Link>
      </div>

      {vendor?.status === 'PENDING' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Your agency application is currently <strong>PENDING</strong> admin verification. You can draft tours now; publishing unlocks once approved.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Confirmed Revenue</CardTitle></CardHeader>
          <CardContent><p className="font-display text-2xl font-bold text-navy-900">{formatINR(ov?.metrics.totalRevenuePaise ?? 0)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Payable Balance</CardTitle></CardHeader>
          <CardContent><p className="font-display text-2xl font-bold text-emerald-700">{formatINR(ov?.balanceSummary.payableBalancePaise ?? 0)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Active Published Tours</CardTitle></CardHeader>
          <CardContent><p className="font-display text-2xl font-bold text-navy-900">{ov?.activeTours ?? 0}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs text-slate-500">Upcoming Departures</CardTitle></CardHeader>
          <CardContent><p className="font-display text-2xl font-bold text-teal-700">{ov?.upcomingDepartures ?? 0}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recent Bookings</CardTitle></CardHeader>
        <CardContent>
          {(ov?.recentBookings ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No bookings received yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {ov!.recentBookings.map((b) => (
                <div key={b._id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <span className="font-mono text-xs font-bold text-teal-700">{b.bookingReference}</span>
                    <p className="font-semibold text-navy-900">{b.tourSnapshot.title}</p>
                    <p className="text-xs text-slate-500">{formatDate(b.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-navy-900">{formatINR(b.totalAmountPaise)}</span>
                    <StatusBadge status={b.bookingStatus} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
