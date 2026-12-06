'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';

export default function CustomerBookingsPage() {
  const { data: res, isLoading } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => triporaApi.getMyBookings(1),
  });

  const bookings = res?.data ?? [];

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">My Bookings</h2>
      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      ) : bookings.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-sm text-slate-500">You have not booked any tours yet.</CardContent></Card>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <Card key={b._id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700">{b.bookingReference}</span>
                    <StatusBadge status={b.bookingStatus} />
                    <StatusBadge status={b.paymentStatus} />
                  </div>
                  <h3 className="font-display text-lg font-bold text-navy-900">{b.tourSnapshot.title}</h3>
                  <p className="text-xs text-slate-500">
                    Departure: {formatDate(b.tourSnapshot.startDate)} – {formatDate(b.tourSnapshot.endDate)} · {b.totalSeats} seats
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <span className="block text-xs text-slate-400">Total Paid</span>
                    <span className="font-display text-lg font-bold text-navy-900">{formatINR(b.totalAmountPaise)}</span>
                  </div>
                  <Link href={`/bookings/${b._id}`}>
                    <Button variant="outline" size="sm">View Details</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
