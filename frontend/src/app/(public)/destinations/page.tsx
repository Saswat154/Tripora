'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';

export default function DestinationsPage() {
  const { data: res, isLoading } = useQuery({
    queryKey: ['all-destinations'],
    queryFn: () => triporaApi.getDestinations({ limit: '50' }),
  });

  const destinations = res?.data ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
          Curated Regions
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-navy-900 sm:text-4xl">
          Explore Destinations
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Browse domestic Indian regions and international escapes with verified tour departures.
        </p>
      </div>

      {isLoading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-72 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {destinations.map((dest) => (
            <Link
              key={dest._id}
              href={`/destinations/${dest.slug}`}
              className="group relative h-72 overflow-hidden rounded-2xl shadow-sm"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={dest.coverImageUrl}
                alt={dest.name}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/20 to-transparent" />
              <div className="absolute bottom-0 p-6 text-white">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  {dest.countryId?.name ?? (dest.isDomestic ? 'India' : 'International')}
                </span>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">{dest.name}</h2>
                {dest.tagline && (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-200">{dest.tagline}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
