'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  MapPin,
  Calendar,
  ShieldCheck,
  Sparkles,
  Headphones,
  CreditCard,
  ArrowRight,
  Star,
  CheckCircle2,
} from 'lucide-react';
import { triporaApi } from '@/services/tripora.service';
import { TourCard } from '@/components/tours/TourCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export default function HomePage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState<string | null>(null);

  const { data: destinationsRes } = useQuery({
    queryKey: ['public-destinations-featured'],
    queryFn: () => triporaApi.getDestinations({ featured: 'true', limit: '6' }),
  });

  const { data: popularToursRes } = useQuery({
    queryKey: ['public-tours-popular'],
    queryFn: () => triporaApi.getTours({ sort: 'popular', limit: 6 }),
  });

  const { data: domesticToursRes } = useQuery({
    queryKey: ['public-tours-domestic'],
    queryFn: () => triporaApi.getTours({ tourType: 'DOMESTIC', limit: 3 }),
  });

  const { data: intlToursRes } = useQuery({
    queryKey: ['public-tours-intl'],
    queryFn: () => triporaApi.getTours({ tourType: 'INTERNATIONAL', limit: 3 }),
  });

  const { data: advToursRes } = useQuery({
    queryKey: ['public-tours-adventure'],
    queryFn: () => triporaApi.getTours({ tourType: 'ADVENTURE', limit: 3 }),
  });

  const { data: vendorsRes } = useQuery({
    queryKey: ['public-vendors'],
    queryFn: () => triporaApi.getPublicVendors(),
  });

  const { data: testimonialsRes } = useQuery({
    queryKey: ['public-testimonials'],
    queryFn: () => triporaApi.getTestimonials(),
  });

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery) params.set('search', searchQuery);
    if (departureDate) params.set('departureDate', departureDate);
    router.push(`/tours?${params.toString()}`);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await triporaApi.subscribeNewsletter(newsletterEmail);
      setNewsletterMsg('Thank you! You are subscribed to Tripora departures & offers.');
      setNewsletterEmail('');
    } catch {
      setNewsletterMsg('Could not subscribe right now. Please try again.');
    }
  };

  const destinations = destinationsRes?.data ?? [];
  const popularTours = popularToursRes?.data ?? [];
  const domesticTours = domesticToursRes?.data ?? [];
  const intlTours = intlToursRes?.data ?? [];
  const adventureTours = advToursRes?.data ?? [];
  const vendors = vendorsRes?.data ?? [];
  const testimonials = testimonialsRes?.data ?? [];

  return (
    <div>
      {/* 1. Hero Search Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-teal-950 py-20 text-white sm:py-28">
        <div
          className="absolute inset-0 opacity-20 bg-cover bg-center"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=1600')",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <Badge className="mb-4 border-emerald-400/30 bg-emerald-500/20 text-emerald-200">
              Verified Domestic &amp; Global Tour Marketplace
            </Badge>
            <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Curated journeys from <span className="text-emerald-400">verified</span> travel specialists.
            </h1>
            <p className="mt-5 text-lg text-slate-300">
              Compare live departure dates, transparent INR pricing, and real-time seat inventory from Tripora Holidays and India’s highest-rated independent operators.
            </p>
          </div>

          {/* Search Bar */}
          <form
            onSubmit={handleHeroSearch}
            className="mt-10 grid gap-3 rounded-2xl bg-white p-3 text-navy-900 shadow-2xl sm:grid-cols-12"
          >
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 sm:col-span-6">
              <MapPin className="h-5 w-5 shrink-0 text-emerald-600" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Where do you want to go? (e.g. Ladakh, Kerala, Swiss Alps)"
                className="w-full bg-transparent text-sm font-medium text-navy-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 sm:col-span-4">
              <Calendar className="h-5 w-5 shrink-0 text-teal-600" />
              <input
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="w-full bg-transparent text-sm font-medium text-navy-900 focus:outline-none"
              />
            </div>
            <Button type="submit" size="lg" className="h-full sm:col-span-2 gap-2">
              <Search className="h-4 w-4" /> Explore
            </Button>
          </form>

          {/* Quick Destination Search Chips */}
          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span className="font-medium text-slate-400">Popular searches:</span>
            {destinations.slice(0, 5).map((dest) => (
              <Link
                key={dest._id}
                href={`/destinations/${dest.slug}`}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1 transition hover:bg-emerald-600 hover:border-emerald-500"
              >
                {dest.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Featured Destinations */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              Handpicked Regions
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold text-navy-900">
              Featured Destinations
            </h2>
          </div>
          <Link href="/destinations" className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline">
            All destinations <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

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
              <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/25 to-transparent" />
              <div className="absolute bottom-0 p-6 text-white">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  {dest.isDomestic ? 'Domestic India' : 'International'}
                </span>
                <h3 className="mt-1 font-display text-2xl font-bold text-white">
                  {dest.name}
                </h3>
                {dest.tagline && (
                  <p className="mt-1 line-clamp-1 text-sm text-slate-200">{dest.tagline}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Popular Tour Packages */}
      <section className="bg-slate-50/70 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
                Most Booked
              </p>
              <h2 className="mt-1 font-display text-3xl font-bold text-navy-900">
                Popular Tour Packages
              </h2>
            </div>
            <Link href="/tours?sort=popular" className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline">
              Explore all tours <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {popularTours.map((tour) => (
              <TourCard key={tour._id} tour={tour} />
            ))}
          </div>
        </div>
      </section>

      {/* 4. Domestic, International & Adventure Rows */}
      <section className="mx-auto max-w-7xl space-y-16 px-4 py-16 sm:px-6 lg:px-8">
        {domesticTours.length > 0 && (
          <div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-600">Explore India</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-navy-900">Domestic Tour Packages</h2>
              </div>
              <Link href="/tours?tourType=DOMESTIC" className="text-sm font-semibold text-emerald-700 hover:underline">
                View all
              </Link>
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {domesticTours.map((tour) => (
                <TourCard key={tour._id} tour={tour} />
              ))}
            </div>
          </div>
        )}

        {intlTours.length > 0 && (
          <div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-600">Global Escapes</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-navy-900">International Tours</h2>
              </div>
              <Link href="/tours?tourType=INTERNATIONAL" className="text-sm font-semibold text-emerald-700 hover:underline">
                View all
              </Link>
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {intlTours.map((tour) => (
                <TourCard key={tour._id} tour={tour} />
              ))}
            </div>
          </div>
        )}

        {adventureTours.length > 0 && (
          <div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-teal-600">Active &amp; Overland</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-navy-900">Adventure Experiences</h2>
              </div>
              <Link href="/tours?tourType=ADVENTURE" className="text-sm font-semibold text-emerald-700 hover:underline">
                View all
              </Link>
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {adventureTours.map((tour) => (
                <TourCard key={tour._id} tour={tour} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 5. Featured Travel Vendors */}
      <section className="bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              Verified Marketplace Operators
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold text-navy-900">
              Featured Travel Vendors
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Book directly with Tripora’s own flagship agency or vetted regional specialists on one unified platform.
            </p>
          </div>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {vendors.slice(0, 6).map((vendor) => (
              <Link
                key={vendor._id}
                href={`/vendors/${vendor.slug}`}
                className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-emerald-50 font-display text-lg font-bold text-emerald-700">
                      {vendor.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={vendor.logoUrl} alt={vendor.businessName} className="h-full w-full object-cover" />
                      ) : (
                        vendor.businessName.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-navy-900">{vendor.businessName}</h3>
                      <p className="text-xs text-slate-500">
                        {vendor.city}, {vendor.state}
                      </p>
                    </div>
                  </div>
                  {vendor.isInternal && <Badge variant="emerald">Flagship</Badge>}
                </div>
                <p className="mt-4 line-clamp-2 text-sm text-slate-600">
                  {vendor.businessDescription}
                </p>
                <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1 font-semibold text-navy-900">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {vendor.ratingAverage > 0 ? vendor.ratingAverage.toFixed(1) : 'New'} ({vendor.ratingCount} reviews)
                  </span>
                  <span className="font-semibold text-emerald-600">View tours →</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Why Choose Tripora */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
            Built For Peace Of Mind
          </p>
          <h2 className="mt-1 font-display text-3xl font-bold text-navy-900">
            Why Choose Tripora
          </h2>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: ShieldCheck,
              title: 'Live Seat Inventory',
              desc: 'Atomic departure holds guarantee zero double-bookings during checkout.',
            },
            {
              icon: CreditCard,
              title: 'Razorpay Protected',
              desc: 'Server-verified INR checkout with transparent GST & cancellation snapshots.',
            },
            {
              icon: Sparkles,
              title: 'Vetted Operators',
              desc: 'Every agency is KYC-verified and reviewed before publishing tours.',
            },
            {
              icon: Headphones,
              title: 'Dedicated Concierge',
              desc: 'In-app support tickets and instant downloadable confirmation vouchers.',
            },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <item.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-navy-900">{item.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Customer Testimonials */}
      {testimonials.length > 0 && (
        <section className="bg-slate-50 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-3xl font-bold text-navy-900">
              Verified Traveler Stories
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {testimonials.slice(0, 3).map((rev) => (
                <div key={rev._id} className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-1 text-amber-400">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-amber-400" />
                    ))}
                  </div>
                  <h4 className="mt-3 font-display font-bold text-navy-900">{rev.title}</h4>
                  <p className="mt-2 text-sm text-slate-600">&ldquo;{rev.comment}&rdquo;</p>
                  <div className="mt-4 text-xs text-slate-500">
                    <span className="font-semibold text-navy-900">{rev.customerId?.name}</span> ·{' '}
                    {rev.tourId?.title}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 8. Newsletter */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-navy-900 to-teal-900 p-8 text-white sm:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div>
              <h2 className="font-display text-3xl font-bold text-white">
                Get seasonal departure alerts &amp; early-bird deals
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                Join travelers receiving curated weekend escapes, Himalayan fixed-departures, and coupon drops.
              </p>
            </div>
            <form onSubmit={handleNewsletter} className="flex flex-col gap-3 sm:flex-row">
              <Input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Enter your email address"
                className="h-12 bg-white text-navy-900"
              />
              <Button type="submit" size="lg" className="h-12 shrink-0">
                Subscribe
              </Button>
            </form>
          </div>
          {newsletterMsg && (
            <p className="mt-4 flex items-center gap-2 text-sm text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> {newsletterMsg}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
