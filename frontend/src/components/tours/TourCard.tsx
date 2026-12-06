import Link from 'next/link';
import { Clock, MapPin, Star, ShieldCheck } from 'lucide-react';
import { TourItem } from '@/types/api';
import { formatINR } from '@/utils/format';
import { Badge } from '@/components/ui/badge';

export function TourCard({ tour }: { tour: TourItem }) {
  const vendor = typeof tour.vendorId === 'object' ? tour.vendorId : null;
  const dest = typeof tour.destinationId === 'object' ? tour.destinationId : null;

  return (
    <Link
      href={`/tours/${tour.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={tour.coverImageUrl}
          alt={tour.title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <Badge variant="navy" className="bg-navy-900/85 backdrop-blur-sm">
            {tour.tourType}
          </Badge>
          {vendor?.isInternal && (
            <Badge variant="emerald" className="gap-1 bg-emerald-600 text-white border-0">
              <ShieldCheck className="h-3 w-3" /> Tripora Direct
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1 font-medium text-teal-700">
            <MapPin className="h-3.5 w-3.5" />
            {dest?.name ?? 'Curated Destination'}
          </span>
          <span className="flex items-center gap-1 font-semibold text-navy-900">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {tour.ratingAverage > 0 ? tour.ratingAverage.toFixed(1) : 'New'}
            {tour.ratingCount > 0 && (
              <span className="font-normal text-slate-400">({tour.ratingCount})</span>
            )}
          </span>
        </div>

        <h3 className="mt-2 line-clamp-2 font-display text-lg font-bold text-navy-900 group-hover:text-emerald-700">
          {tour.title}
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
          {tour.shortDescription}
        </p>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between border-t border-slate-100 pt-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Clock className="h-3.5 w-3.5 text-emerald-600" />
              {tour.durationDays}D / {tour.durationNights}N
            </div>
            <div className="text-right">
              <span className="block text-[11px] text-slate-400">Starting from</span>
              <span className="font-display text-lg font-bold text-navy-900">
                {formatINR(tour.startingPricePaise)}
              </span>
            </div>
          </div>
          {vendor && (
            <div className="mt-2 text-[11px] text-slate-400">
              Operated by <span className="font-medium text-navy-800">{vendor.businessName}</span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
