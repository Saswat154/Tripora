'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Star, ShieldCheck, Globe } from 'lucide-react';
import { triporaApi } from '@/services/tripora.service';
import { TourCard } from '@/components/tours/TourCard';
import { Badge } from '@/components/ui/badge';

export default function VendorProfilePage() {
  const { slug } = useParams<{ slug: string }>();

  const { data: res, isLoading } = useQuery({
    queryKey: ['public-vendor-profile', slug],
    queryFn: () => triporaApi.getVendorProfile(slug),
  });

  if (isLoading) {
    return <div className="mx-auto max-w-7xl px-4 py-12"><div className="h-64 animate-pulse rounded-2xl bg-slate-100" /></div>;
  }

  const vendor = res?.data.vendor;
  const tours = res?.data.tours ?? [];

  if (!vendor) {
    return <div className="py-20 text-center text-slate-500">Vendor not found.</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-100 bg-slate-50 p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-emerald-100 font-display text-2xl font-bold text-emerald-700">
              {vendor.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={vendor.logoUrl} alt={vendor.businessName} className="h-full w-full object-cover" />
              ) : (
                vendor.businessName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-3xl font-bold text-navy-900">
                  {vendor.businessName}
                </h1>
                {vendor.isInternal && (
                  <Badge variant="emerald" className="gap-1">
                    <ShieldCheck className="h-3 w-3" /> Tripora Flagship
                  </Badge>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-4 text-sm text-slate-600">
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4 text-emerald-600" /> {vendor.city}, {vendor.state}
                </span>
                <span className="flex items-center gap-1 font-semibold text-navy-900">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {vendor.ratingAverage > 0 ? vendor.ratingAverage.toFixed(1) : 'New'} ({vendor.ratingCount} reviews)
                </span>
                {vendor.website && (
                  <a href={vendor.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-emerald-700 hover:underline">
                    <Globe className="h-4 w-4" /> Website
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
        <p className="mt-5 max-w-3xl text-sm leading-relaxed text-slate-600">
          {vendor.businessDescription}
        </p>
      </div>

      <h2 className="mt-10 font-display text-2xl font-bold text-navy-900">
        Tour Packages by {vendor.businessName} ({tours.length})
      </h2>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {tours.map((tour) => (
          <TourCard key={tour._id} tour={tour} />
        ))}
      </div>
    </div>
  );
}
