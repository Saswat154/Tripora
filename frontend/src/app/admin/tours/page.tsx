'use client';

import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { formatINR } from '@/utils/format';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';

export default function AdminToursPage() {
  const qc = useQueryClient();
  const { data: res } = useQuery({
    queryKey: ['admin-tours'],
    queryFn: () => dashboardApi.getAdminTours(),
  });

  const tours = res?.data ?? [];

  const handleReview = async (
    id: string,
    action: 'APPROVE' | 'REJECT' | 'PUBLISH' | 'ARCHIVE',
    isFeatured?: boolean
  ) => {
    await dashboardApi.reviewTour(id, { action, isFeatured });
    await qc.invalidateQueries({ queryKey: ['admin-tours'] });
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Tour Package Moderation</h2>
      <div className="space-y-4">
        {tours.map((t) => (
          <Card key={t._id}>
            <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={t.status} />
                  {t.isFeatured && <span className="text-xs font-bold text-amber-600">★ Featured</span>}
                </div>
                <h3 className="mt-1 font-display text-lg font-bold text-navy-900">{t.title}</h3>
                <p className="text-xs text-slate-500">
                  Vendor: {typeof t.vendorId === 'object' ? t.vendorId.businessName : ''} ·{' '}
                  {t.durationDays}D/{t.durationNights}N · {formatINR(t.startingPricePaise)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => handleReview(t._id, 'PUBLISH', true)}>
                  Approve &amp; Publish
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleReview(t._id, 'APPROVE')}>
                  Approve Only
                </Button>
                <Button size="sm" variant="destructive" onClick={() => handleReview(t._id, 'REJECT')}>
                  Reject
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
