'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function VendorBookingsPage() {
  const { data: bookingsRes } = useQuery({
    queryKey: ['vendor-bookings'],
    queryFn: () => dashboardApi.getVendorBookings(),
  });
  const { data: customersRes } = useQuery({
    queryKey: ['vendor-customers'],
    queryFn: () => dashboardApi.getVendorCustomers(),
  });

  const bookings = bookingsRes?.data ?? [];
  const customers = (customersRes?.data ?? []) as {
    _id: string;
    bookingsCount: number;
    totalSpentPaise: number;
    totalSeats: number;
    leadContact?: { name: string; email: string; phone: string };
  }[];

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Bookings &amp; Customers</h2>

      <Card>
        <CardHeader><CardTitle>Package Reservations ({bookings.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-slate-100">
          {bookings.map((b) => (
            <div key={b._id} className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm">
              <div>
                <span className="font-mono text-xs font-bold text-teal-700">{b.bookingReference}</span>
                <p className="font-semibold text-navy-900">{b.tourSnapshot.title}</p>
                <p className="text-xs text-slate-500">
                  Lead: {b.leadContact.name} ({b.leadContact.email}) · {b.totalSeats} seats · {formatDate(b.tourSnapshot.startDate)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold text-navy-900">{formatINR(b.totalAmountPaise)}</span>
                <StatusBadge status={b.bookingStatus} />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Repeat &amp; Confirmed Customers ({customers.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-slate-100">
          {customers.map((c) => (
            <div key={c._id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <p className="font-semibold text-navy-900">{c.leadContact?.name ?? 'Traveler'}</p>
                <p className="text-xs text-slate-500">{c.leadContact?.email} · {c.leadContact?.phone}</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-bold text-navy-900">{formatINR(c.totalSpentPaise)}</p>
                <p className="text-slate-500">{c.bookingsCount} bookings · {c.totalSeats} seats</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
