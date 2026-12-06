'use client';

import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';
import { TourCard } from '@/components/tours/TourCard';
import { Button } from '@/components/ui/button';

export default function WishlistPage() {
  const qc = useQueryClient();
  const { data: res } = useQuery({
    queryKey: ['my-wishlist'],
    queryFn: () => triporaApi.getWishlist(),
  });

  const items = res?.data ?? [];

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Saved Wishlist</h2>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">No saved tours yet.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((w) =>
            w.tourId ? (
              <div key={w._id} className="space-y-2">
                <TourCard tour={w.tourId} />
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={async () => {
                    await triporaApi.toggleWishlist(w.tourId._id);
                    await qc.invalidateQueries({ queryKey: ['my-wishlist'] });
                  }}
                >
                  Remove
                </Button>
              </div>
            ) : null
          )}
        </div>
      )}
    </div>
  );
}
