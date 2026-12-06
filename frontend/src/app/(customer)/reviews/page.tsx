'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { triporaApi } from '@/services/tripora.service';
import { Card, CardContent } from '@/components/ui/card';

export default function CustomerReviewsPage() {
  const { data: res } = useQuery({
    queryKey: ['my-reviews'],
    queryFn: () => triporaApi.getMyReviews(),
  });

  const reviews = (res?.data ?? []) as {
    _id: string;
    rating: number;
    title: string;
    comment: string;
    tourId?: { title: string };
  }[];

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">My Reviews</h2>
      {reviews.length === 0 ? (
        <p className="text-sm text-slate-500">You have not written any reviews yet.</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <Card key={r._id}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-navy-900">{r.tourId?.title}</span>
                  <span className="flex items-center gap-1 text-sm font-bold text-amber-500">
                    <Star className="h-4 w-4 fill-amber-400" /> {r.rating}
                  </span>
                </div>
                <p className="mt-1 font-medium text-navy-800">{r.title}</p>
                <p className="mt-1 text-sm text-slate-600">{r.comment}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
