'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Star } from 'lucide-react';
import { triporaApi } from '@/services/tripora.service';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [cancelReason, setCancelReason] = useState('');
  const [voucher, setVoucher] = useState<Record<string, unknown> | null>(null);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });
  const [msg, setMsg] = useState<string | null>(null);

  const { data: res, isLoading } = useQuery({
    queryKey: ['booking-detail', id],
    queryFn: () => triporaApi.getBookingDetails(id),
  });

  const booking = res?.data.booking;

  const handleLoadVoucher = async () => {
    const doc = await triporaApi.getBookingDocument(id);
    setVoucher(doc.data);
  };

  const handleCancel = async () => {
    if (!cancelReason.trim()) return;
    await triporaApi.cancelBooking(id, cancelReason);
    setMsg('Booking cancelled.');
    await queryClient.invalidateQueries({ queryKey: ['booking-detail', id] });
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    await triporaApi.createReview({
      bookingId: id,
      rating: reviewForm.rating,
      title: reviewForm.title,
      comment: reviewForm.comment,
    });
    setMsg('Thank you! Your verified review has been published.');
  };

  if (isLoading || !booking) {
    return <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-xs font-bold text-teal-700">{booking.bookingReference}</span>
          <h2 className="font-display text-2xl font-bold text-navy-900">{booking.tourSnapshot.title}</h2>
          <p className="text-sm text-slate-500">
            {formatDate(booking.tourSnapshot.startDate)} – {formatDate(booking.tourSnapshot.endDate)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={booking.bookingStatus} />
          <StatusBadge status={booking.paymentStatus} />
          {(booking.bookingStatus === 'CONFIRMED' || booking.bookingStatus === 'COMPLETED') && (
            <Button size="sm" onClick={handleLoadVoucher} className="gap-1.5">
              <FileText className="h-4 w-4" /> Confirmation Voucher
            </Button>
          )}
        </div>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{msg}</div>}

      {voucher && (
        <Card className="border-emerald-200 bg-emerald-50/30">
          <CardHeader><CardTitle>Official Tripora Confirmation Voucher</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p><strong>Reference:</strong> {String(voucher.bookingReference)}</p>
            <p><strong>Pickup:</strong> {booking.tourSnapshot.pickupLocation} | <strong>Drop:</strong> {booking.tourSnapshot.dropLocation}</p>
            <p><strong>Travelers:</strong> {booking.travelers.map((t) => `${t.fullName} (${t.age})`).join(', ')}</p>
            <p><strong>Total Paid:</strong> {formatINR(booking.totalAmountPaise)}</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Travelers ({booking.totalSeats})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {booking.travelers.map((t, i) => (
              <div key={i} className="flex justify-between rounded-xl bg-slate-50 p-3">
                <span className="font-semibold text-navy-900">{t.fullName}</span>
                <span className="text-slate-500">{t.age} yrs · {t.gender}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Price &amp; Policy Snapshot</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Base &amp; Add-ons</span><span>{formatINR(booking.priceSnapshot.grossSubtotalPaise)}</span></div>
            <div className="flex justify-between"><span>Discount</span><span>-{formatINR(booking.discountSnapshot.discountAmountPaise)}</span></div>
            <div className="flex justify-between"><span>GST</span><span>{formatINR(booking.taxSnapshot.taxAmountPaise)}</span></div>
            <div className="flex justify-between border-t pt-2 font-bold text-navy-900">
              <span>Total</span><span>{formatINR(booking.totalAmountPaise)}</span>
            </div>
            <p className="pt-2 text-xs text-slate-500">
              <strong>Cancellation Policy Snapshot:</strong> {booking.cancellationPolicySnapshot}
            </p>
          </CardContent>
        </Card>
      </div>

      {(booking.bookingStatus === 'PENDING' ||
        booking.bookingStatus === 'PAYMENT_PENDING' ||
        booking.bookingStatus === 'CONFIRMED') && (
        <Card>
          <CardHeader><CardTitle>Cancel Reservation</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Input
              placeholder="Reason for cancellation (min 4 characters)"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
            <Button variant="destructive" onClick={handleCancel}>Cancel Booking</Button>
          </CardContent>
        </Card>
      )}

      {(booking.bookingStatus === 'CONFIRMED' || booking.bookingStatus === 'COMPLETED') && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Star className="h-4 w-4 text-amber-400" /> Leave a Verified Review</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleReview} className="space-y-3">
              <div className="flex gap-3">
                <Input
                  type="number"
                  min={1}
                  max={5}
                  className="w-24"
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                />
                <Input
                  required
                  placeholder="Review headline"
                  value={reviewForm.title}
                  onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                />
              </div>
              <Textarea
                required
                placeholder="Share your experience with this tour operator..."
                value={reviewForm.comment}
                onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
              />
              <Button type="submit">Submit Review</Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
