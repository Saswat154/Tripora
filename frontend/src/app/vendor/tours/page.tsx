'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Send, Globe, Archive } from 'lucide-react';
import { dashboardApi } from '@/services/dashboard.service';
import { formatINR } from '@/utils/format';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';

export default function VendorToursPage() {
  const qc = useQueryClient();
  const { data: res, isLoading } = useQuery({
    queryKey: ['vendor-tours'],
    queryFn: () => dashboardApi.getVendorTours(),
  });

  const tours = res?.data ?? [];

  const handleDuplicate = async (id: string) => {
    await dashboardApi.duplicateTour(id);
    await qc.invalidateQueries({ queryKey: ['vendor-tours'] });
  };

  const handleStatus = async (id: string, status: string) => {
    await dashboardApi.changeTourStatus(id, status);
    await qc.invalidateQueries({ queryKey: ['vendor-tours'] });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold text-navy-900">My Tour Packages</h2>
        <Link href="/vendor/tours/new"><Button>+ Add Tour</Button></Link>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />
      ) : tours.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-sm text-slate-500">No tour packages created yet.</CardContent></Card>
      ) : (
        <div className="space-y-4">
          {tours.map((tour) => (
            <Card key={tour._id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={tour.status} />
                    <span className="text-xs text-slate-500">{tour.tourType} · {tour.durationDays}D/{tour.durationNights}N</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-navy-900">{tour.title}</h3>
                  <p className="text-xs text-slate-500">
                    Starting {formatINR(tour.startingPricePaise)} · Max {tour.maxCapacity} seats
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {tour.status === 'DRAFT' && (
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => handleStatus(tour._id, 'PENDING_APPROVAL')}>
                      <Send className="h-3.5 w-3.5" /> Submit Approval
                    </Button>
                  )}
                  {tour.isApproved && tour.status !== 'PUBLISHED' && (
                    <Button size="sm" className="gap-1" onClick={() => handleStatus(tour._id, 'PUBLISHED')}>
                      <Globe className="h-3.5 w-3.5" /> Publish
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => handleDuplicate(tour._id)}>
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </Button>
                  {tour.status !== 'ARCHIVED' && (
                    <Button size="sm" variant="ghost" className="gap-1 text-slate-500" onClick={() => handleStatus(tour._id, 'ARCHIVED')}>
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
