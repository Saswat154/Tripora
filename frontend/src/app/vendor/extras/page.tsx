'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function VendorExtrasPage() {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [percent, setPercent] = useState(10);
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const { data: couponsRes } = useQuery({
    queryKey: ['vendor-coupons'],
    queryFn: () => dashboardApi.getVendorCoupons(),
  });
  const { data: reviewsRes } = useQuery({
    queryKey: ['vendor-reviews'],
    queryFn: () => dashboardApi.getVendorReviews(),
  });

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await dashboardApi.createCoupon({
      code,
      discountType: 'PERCENTAGE',
      discountValue: percent * 100,
      validFrom: new Date().toISOString(),
      validUntil: new Date(Date.now() + 90 * 86400 * 1000).toISOString(),
    });
    setCode('');
    await qc.invalidateQueries({ queryKey: ['vendor-coupons'] });
  };

  const coupons = (couponsRes?.data ?? []) as { _id: string; code: string; discountValue: number; usedCount: number }[];
  const reviews = (reviewsRes?.data ?? []) as {
    _id: string;
    rating: number;
    title: string;
    comment: string;
    vendorReply?: string;
    tourId?: { title: string };
  }[];

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Coupons &amp; Traveler Reviews</h2>

      <Card>
        <CardHeader><CardTitle>Create Promo Coupon</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleCreateCoupon} className="flex flex-col gap-3 sm:flex-row">
            <Input required placeholder="SUMMER15" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <Input type="number" min={1} max={50} value={percent} onChange={(e) => setPercent(Number(e.target.value))} placeholder="% Off" />
            <Button type="submit">Create Coupon</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {coupons.map((c) => (
              <span key={c._id} className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                {c.code} · {(c.discountValue / 100).toFixed(0)}% off ({c.usedCount} used)
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Customer Reviews ({reviews.length})</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {reviews.map((r) => (
            <div key={r._id} className="rounded-xl border border-slate-100 p-4 text-sm">
              <div className="flex justify-between font-semibold">
                <span>{r.tourId?.title}</span>
                <span>{r.rating}★</span>
              </div>
              <p className="mt-1 font-medium">{r.title}</p>
              <p className="text-slate-600">{r.comment}</p>
              {r.vendorReply ? (
                <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-700">Reply: {r.vendorReply}</p>
              ) : (
                <div className="mt-3 flex gap-2">
                  <Input
                    placeholder="Write a public reply..."
                    value={replyText[r._id] || ''}
                    onChange={(e) => setReplyText({ ...replyText, [r._id]: e.target.value })}
                  />
                  <Button
                    size="sm"
                    onClick={async () => {
                      await dashboardApi.replyReview(r._id, replyText[r._id] || '');
                      await qc.invalidateQueries({ queryKey: ['vendor-reviews'] });
                    }}
                  >
                    Reply
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
