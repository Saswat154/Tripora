'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Sparkles } from 'lucide-react';
import { triporaApi } from '@/services/tripora.service';
import { TourCard } from '@/components/tours/TourCard';

export default function DestinationDetailPage() {
  const { slug } = useParams<{ slug: string }>();

  const { data: res, isLoading } = useQuery({
    queryKey: ['destination-detail', slug],
    queryFn: () => triporaApi.getDestinationBySlug(slug),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="h-80 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  const dest = res?.data.destination;
  const tours = res?.data.tours ?? [];

  if (!dest) {
    return <div className="py-20 text-center text-slate-500">Destination not found.</div>;
  }

  return (
    <div>
      <div className="relative h-80 w-full overflow-hidden bg-navy-950">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dest.coverImageUrl} alt={dest.name} className="h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 py-8 text-white sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
            {dest.countryId?.name}
          </span>
          <h1 className="mt-1 font-display text-4xl font-extrabold text-white">{dest.name}</h1>
          {dest.tagline && <p className="mt-2 max-w-2xl text-slate-200">{dest.tagline}</p>}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 rounded-2xl border border-slate-100 bg-slate-50 p-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <h2 className="font-display text-xl font-bold text-navy-900">About {dest.name}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{dest.description}</p>
          </div>
          <div className="space-y-3 text-sm">
            {dest.bestTimeToVisit && (
              <div className="flex items-center gap-2 font-medium text-navy-900">
                <Calendar className="h-4 w-4 text-emerald-600" /> Best time: {dest.bestTimeToVisit}
              </div>
            )}
            {dest.highlights.length > 0 && (
              <div>
                <span className="flex items-center gap-1.5 font-semibold text-navy-900">
                  <Sparkles className="h-4 w-4 text-emerald-600" /> Highlights
                </span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {dest.highlights.map((h) => (
                    <span key={h} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200">
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <h2 className="mt-12 font-display text-2xl font-bold text-navy-900">
          Available Tours in {dest.name} ({tours.length})
        </h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {tours.map((tour) => (
            <TourCard key={tour._id} tour={tour} />
          ))}
        </div>
      </div>
    </div>
  );
}
