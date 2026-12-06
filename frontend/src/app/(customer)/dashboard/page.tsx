'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';
import { useAuthStore } from '@/store/auth.store';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';

export default function CustomerDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const { data: bookingsRes } = useQuery({
    queryKey: ['my-bookings-summary'],
    queryFn: () => triporaApi.getMyBookings(1),
  });
  const { data: wishlistRes } = useQuery({
    queryKey: ['my-wishlist-summary'],
    queryFn: () => triporaApi.getWishlist(),
  });
  const { data: notifRes } = useQuery({
    queryKey: ['my-notifs-summary'],
    queryFn: () => triporaApi.getNotifications(),
  });

  const bookings = bookingsRes?.data ?? [];
  const confirmedCount = bookings.filter((b) => b.bookingStatus === 'CONFIRMED').length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-navy-900">
          Welcome back, {user?.name?.split(' ')[0]}
        </h2>
        <p className="text-sm text-slate-500">
          Manage your reservations, vouchers, saved packages, and support requests.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Confirmed Trips</CardTitle></CardHeader>
          <CardContent><p className="font-display text-3xl font-bold text-navy-900">{confirmedCount}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Saved Wishlist</CardTitle></CardHeader>
          <CardContent><p className="font-display text-3xl font-bold text-emerald-700">{wishlistRes?.data.length ?? 0}</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm text-slate-500">Unread Notifications</CardTitle></CardHeader>
          <CardContent><p className="font-display text-3xl font-bold text-teal-700">{notifRes?.unreadCount ?? 0}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent Reservations</CardTitle>
          <Link href="/bookings"><Button variant="outline" size="sm">View All</Button></Link>
        </CardHeader>
        <CardContent>
          {bookings.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              No bookings yet. <Link href="/tours" className="font-semibold text-emerald-600 underline">Explore tours</Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {bookings.slice(0, 5).map((b) => (
                <div key={b._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <Link href={`/bookings/${b._id}`} className="font-semibold text-navy-900 hover:text-emerald-700">
                      {b.tourSnapshot.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      Ref: {b.bookingReference} · {formatDate(b.tourSnapshot.startDate)} · {b.totalSeats} travelers
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-navy-900">{formatINR(b.totalAmountPaise)}</span>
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
