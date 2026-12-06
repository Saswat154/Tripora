'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  MapPin,
  Clock,
  Star,
  Check,
  X,
  ShieldCheck,
  Heart,
  Calendar,
  Users,
  Tag,
  Lock,
} from 'lucide-react';
import { triporaApi } from '@/services/tripora.service';
import { useAuthStore } from '@/store/auth.store';
import { formatDate, formatINR } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiClientError } from '@/lib/api-client';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function TourDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const { data: res, isLoading } = useQuery({
    queryKey: ['tour-detail', slug],
    queryFn: () => triporaApi.getTourBySlug(slug),
  });

  const tour = res?.data.tour;
  const departures = res?.data.upcomingDepartures ?? [];

  const { data: reviewsRes } = useQuery({
    queryKey: ['tour-reviews', tour?._id],
    enabled: Boolean(tour?._id),
    queryFn: () => triporaApi.getTourReviews(tour!._id),
  });

  // Booking widget state
  const [selectedDepartureId, setSelectedDepartureId] = useState<string>('');
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountPaise: number } | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [showCheckoutForm, setShowCheckoutForm] = useState(false);

  const [leadName, setLeadName] = useState(user?.name || '');
  const [leadEmail, setLeadEmail] = useState(user?.email || '');
  const [leadPhone, setLeadPhone] = useState(user?.phone || '');
  const [travelers, setTravelers] = useState<
    { fullName: string; age: number; gender: 'MALE' | 'FEMALE' | 'OTHER' }[]
  >([
    { fullName: '', age: 28, gender: 'MALE' },
    { fullName: '', age: 26, gender: 'FEMALE' },
  ]);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [wishlistNotice, setWishlistNotice] = useState<string | null>(null);
  const [pendingOrderNotice, setPendingOrderNotice] = useState<string | null>(null);

  const activeDeparture = useMemo(() => {
    if (selectedDepartureId) {
      return departures.find((d) => d._id === selectedDepartureId) ?? departures[0];
    }
    return departures[0];
  }, [departures, selectedDepartureId]);

  const totalSeats = adultsCount + childrenCount;

  // Sync traveler array length
  const syncTravelers = (nextAdults: number, nextChildren: number) => {
    const count = nextAdults + nextChildren;
    setTravelers((prev) => {
      if (prev.length === count) return prev;
      if (prev.length < count) {
        return [
          ...prev,
          ...Array.from({ length: count - prev.length }, () => ({
            fullName: '',
            age: 25,
            gender: 'OTHER' as const,
          })),
        ];
      }
      return prev.slice(0, count);
    });
  };

  const pricing = useMemo(() => {
    const adultUnit = activeDeparture?.adultPricePaise ?? tour?.adultPricePaise ?? 0;
    const childUnit = activeDeparture?.childPricePaise ?? tour?.childPricePaise ?? 0;
    const base = adultUnit * adultsCount + childUnit * childrenCount;
    const addOnsTotal = (tour?.optionalAddOns ?? []).reduce((sum, addOn) => {
      const id = addOn._id || addOn.name;
      if (!selectedAddOns.includes(id)) return sum;
      return sum + addOn.pricePaise * (addOn.perPerson ? totalSeats : 1);
    }, 0);
    const gross = base + addOnsTotal;
    const discount = appliedCoupon ? Math.min(appliedCoupon.discountPaise, gross) : 0;
    const taxable = Math.max(0, gross - discount);
    const gst = Math.round((taxable * 500) / 10000);
    return { gross, discount, gst, total: taxable + gst };
  }, [activeDeparture, tour, adultsCount, childrenCount, selectedAddOns, totalSeats, appliedCoupon]);

  const handleApplyCoupon = async () => {
    if (!tour || !couponInput.trim()) return;
    setCouponMessage(null);
    try {
      const vendorId = typeof tour.vendorId === 'object' ? tour.vendorId._id : String(tour.vendorId);
      const resCoupon = await triporaApi.validateCoupon({
        code: couponInput.trim(),
        vendorId,
        grossSubtotalPaise: pricing.gross,
      });
      setAppliedCoupon({ code: resCoupon.data.code, discountPaise: resCoupon.data.discountPaise });
      setCouponMessage(`Applied ${resCoupon.data.code} (-${formatINR(resCoupon.data.discountPaise)})`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMessage(err instanceof ApiClientError ? err.message : 'Coupon invalid');
    }
  };

  const handleToggleWishlist = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    if (!tour) return;
    const resW = await triporaApi.toggleWishlist(tour._id);
    setWishlistNotice(resW.data.wishlisted ? 'Saved to wishlist' : 'Removed from wishlist');
  };

  const handleCreateBookingAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/login');
      return;
    }
    if (!tour || !activeDeparture) return;
    setBookingError(null);
    setPendingOrderNotice(null);
    setSubmittingBooking(true);

    try {
      const idempotencyKey = crypto.randomUUID();
      const bookingRes = await triporaApi.createBooking(
        {
          tourId: tour._id,
          departureId: activeDeparture._id,
          adultsCount,
          childrenCount,
          leadContact: {
            name: leadName || user.name,
            email: leadEmail || user.email,
            phone: leadPhone || user.phone || '9999999999',
          },
          travelers,
          selectedAddOnIds: selectedAddOns,
          couponCode: appliedCoupon?.code,
          acceptTerms,
        },
        idempotencyKey
      );

      const booking = bookingRes.data;
      const orderRes = await triporaApi.createRazorpayOrder(booking._id);
      const order = orderRes.data;

      if (!order.isTestMockMode && typeof window !== 'undefined' && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amountPaise,
          currency: order.currency,
          name: 'Tripora Travel Marketplace',
          description: `${tour.title} (${order.bookingReference})`,
          order_id: order.razorpayOrderId,
          prefill: {
            name: leadName || user.name,
            email: leadEmail || user.email,
            contact: leadPhone || user.phone,
          },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            await triporaApi.verifyRazorpayPayment({
              bookingId: booking._id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            router.push(`/bookings/${booking._id}`);
          },
        });
        rzp.open();
      } else {
        setPendingOrderNotice(
          `Booking ${booking.bookingReference} created and inventory held for 15 minutes (Razorpay Order: ${order.razorpayOrderId}). Configure live/test Razorpay keys to open checkout modal, or inspect your reservation in My Bookings.`
        );
      }
    } catch (err) {
      setBookingError(err instanceof ApiClientError ? err.message : 'Unable to create booking');
    } finally {
      setSubmittingBooking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  if (!tour) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Tour not found</h1>
        <Link href="/tours">
          <Button className="mt-4">Browse Tours</Button>
        </Link>
      </div>
    );
  }

  const vendor = typeof tour.vendorId === 'object' ? tour.vendorId : null;
  const dest = typeof tour.destinationId === 'object' ? tour.destinationId : null;
  const reviews = reviewsRes?.data ?? [];

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Hero Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="navy">{tour.tourType}</Badge>
              {vendor?.isInternal && (
                <Badge variant="emerald" className="gap-1">
                  <ShieldCheck className="h-3 w-3" /> Tripora Holidays Direct
                </Badge>
              )}
              {dest && (
                <Link href={`/destinations/${dest.slug}`} className="flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline">
                  <MapPin className="h-4 w-4" /> {dest.name}
                </Link>
              )}
            </div>
            <h1 className="mt-2 font-display text-3xl font-extrabold text-navy-900 sm:text-4xl">
              {tour.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-5 text-sm text-slate-600">
              <span className="flex items-center gap-1.5 font-medium">
                <Clock className="h-4 w-4 text-emerald-600" /> {tour.durationDays} Days / {tour.durationNights} Nights
              </span>
              <span className="flex items-center gap-1 font-semibold text-navy-900">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                {tour.ratingAverage > 0 ? tour.ratingAverage.toFixed(1) : 'New'} ({tour.ratingCount} reviews)
              </span>
              {vendor && (
                <span>
                  Operated by{' '}
                  <Link href={`/vendors/${vendor.slug}`} className="font-semibold text-emerald-700 hover:underline">
                    {vendor.businessName}
                  </Link>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleToggleWishlist} className="gap-1.5">
              <Heart className="h-4 w-4 text-rose-500" /> Save
            </Button>
            {wishlistNotice && <span className="text-xs text-emerald-700">{wishlistNotice}</span>}
          </div>
        </div>

        {/* Cover Image */}
        <div className="mt-6 grid gap-3 lg:grid-cols-12">
          <div className="overflow-hidden rounded-2xl bg-slate-100 lg:col-span-8 aspect-[16/9]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={tour.coverImageUrl} alt={tour.title} className="h-full w-full object-cover" />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:col-span-4 lg:grid-cols-1">
            {(tour.galleryImages.length > 0 ? tour.galleryImages.slice(0, 2) : [tour.coverImageUrl]).map(
              (img, idx) => (
                <div key={idx} className="overflow-hidden rounded-2xl bg-slate-100 aspect-[16/9]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt={`${tour.title} view ${idx + 1}`} className="h-full w-full object-cover" />
                </div>
              )
            )}
          </div>
        </div>

        {/* Main Content + Sticky Booking Sidebar */}
        <div className="mt-10 grid gap-10 lg:grid-cols-12">
          <div className="space-y-10 lg:col-span-7">
            <section>
              <h2 className="font-display text-2xl font-bold text-navy-900">Overview</h2>
              <p className="mt-3 whitespace-pre-line text-slate-600 leading-relaxed">
                {tour.fullDescription}
              </p>
              <div className="mt-6 grid gap-4 rounded-2xl border border-slate-100 bg-slate-50 p-5 sm:grid-cols-2">
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">Pickup</span>
                  <p className="mt-1 text-sm font-semibold text-navy-900">{tour.pickupLocation}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">Drop</span>
                  <p className="mt-1 text-sm font-semibold text-navy-900">{tour.dropLocation}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">Transport</span>
                  <p className="mt-1 text-sm text-navy-800">{tour.transportationInfo}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-400">Accommodation</span>
                  <p className="mt-1 text-sm text-navy-800">{tour.accommodationInfo}</p>
                </div>
              </div>
            </section>

            {/* Daily Itinerary */}
            {tour.dailyItinerary.length > 0 && (
              <section>
                <h2 className="font-display text-2xl font-bold text-navy-900">Day-by-Day Itinerary</h2>
                <div className="mt-4 space-y-4">
                  {tour.dailyItinerary.map((day) => (
                    <div key={day.dayNumber} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                          Day {day.dayNumber}
                        </span>
                        <h3 className="font-display font-bold text-navy-900">{day.title}</h3>
                      </div>
                      <p className="mt-2 text-sm text-slate-600">{day.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Inclusions & Exclusions */}
            <section className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-5">
                <h3 className="font-display text-lg font-bold text-navy-900">Inclusions</h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-700">
                  {tour.inclusions.map((inc, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {inc}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5">
                <h3 className="font-display text-lg font-bold text-navy-900">Exclusions</h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-600">
                  {tour.exclusions.map((exc, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" /> {exc}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Policies & FAQs */}
            <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-6">
              <h3 className="font-display text-xl font-bold text-navy-900">Cancellation &amp; Terms</h3>
              <p className="text-sm text-slate-600">
                <strong>Cancellation Policy:</strong> {tour.cancellationPolicy}
              </p>
              <p className="text-sm text-slate-600">
                <strong>Terms &amp; Conditions:</strong> {tour.termsAndConditions}
              </p>
            </section>

            {/* Reviews */}
            <section>
              <h2 className="font-display text-2xl font-bold text-navy-900">
                Traveler Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">No verified reviews yet for this departure.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {reviews.map((rev) => (
                    <div key={rev._id} className="rounded-2xl border border-slate-100 p-5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-navy-900">{rev.customerId?.name}</span>
                        <span className="flex items-center gap-1 text-sm font-bold text-amber-500">
                          <Star className="h-4 w-4 fill-amber-400" /> {rev.rating}
                        </span>
                      </div>
                      <h4 className="mt-1 font-semibold text-navy-800">{rev.title}</h4>
                      <p className="mt-1 text-sm text-slate-600">{rev.comment}</p>
                      {rev.vendorReply && (
                        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                          <strong>Operator Reply:</strong> {rev.vendorReply}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Booking Engine Panel */}
          <div className="lg:col-span-5">
            <Card className="sticky top-24 border-slate-200 shadow-xl">
              <CardHeader className="border-b border-slate-100">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-xs text-slate-500">Per adult</span>
                    <CardTitle className="text-2xl text-emerald-700">
                      {formatINR(activeDeparture?.adultPricePaise ?? tour.adultPricePaise)}
                    </CardTitle>
                  </div>
                  <Badge variant="teal">Live Inventory</Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-5 pt-5">
                {/* Departure Selector */}
                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-emerald-600" /> Select Departure Date
                  </Label>
                  {departures.length === 0 ? (
                    <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                      No upcoming open departures scheduled right now.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {departures.map((dep) => {
                        const isSelected = activeDeparture?._id === dep._id;
                        const soldOut = dep.availableSeats < totalSeats || dep.status !== 'OPEN';
                        return (
                          <button
                            key={dep._id}
                            type="button"
                            onClick={() => setSelectedDepartureId(dep._id)}
                            className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-sm transition ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-50/70'
                                : 'border-slate-200 hover:border-emerald-300'
                            }`}
                          >
                            <div>
                              <div className="font-semibold text-navy-900">
                                {formatDate(dep.startDate)} – {formatDate(dep.endDate)}
                              </div>
                              <div className="text-xs text-slate-500">
                                {soldOut ? (
                                  <span className="text-red-600 font-semibold">Insufficient seats ({dep.availableSeats} left)</span>
                                ) : (
                                  <span className="text-emerald-700 font-medium">{dep.availableSeats} seats remaining</span>
                                )}
                              </div>
                            </div>
                            <span className="font-bold text-navy-900">
                              {formatINR(dep.adultPricePaise)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Guests */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="flex items-center gap-1 text-xs">
                      <Users className="h-3.5 w-3.5" /> Adults
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={adultsCount}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value));
                        setAdultsCount(val);
                        syncTravelers(val, childrenCount);
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Children</Label>
                    <Input
                      type="number"
                      min={0}
                      max={20}
                      value={childrenCount}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value));
                        setChildrenCount(val);
                        syncTravelers(adultsCount, val);
                      }}
                    />
                  </div>
                </div>

                {/* Optional Add-ons */}
                {tour.optionalAddOns.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-xs">Optional Experiences &amp; Add-ons</Label>
                    {tour.optionalAddOns.map((addOn) => {
                      const id = addOn._id || addOn.name;
                      const checked = selectedAddOns.includes(id);
                      return (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedAddOns((prev) =>
                                  e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                                )
                              }
                              className="accent-emerald-600"
                            />
                            <span className="font-medium text-navy-900">{addOn.name}</span>
                          </div>
                          <span className="font-semibold text-slate-700">
                            +{formatINR(addOn.pricePaise)} {addOn.perPerson ? '/pp' : ''}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Coupon */}
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1 text-xs">
                    <Tag className="h-3.5 w-3.5 text-emerald-600" /> Promo Code (try TRIPORA10)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Enter coupon code"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    />
                    <Button type="button" variant="outline" onClick={handleApplyCoupon}>
                      Apply
                    </Button>
                  </div>
                  {couponMessage && <p className="text-xs text-emerald-700">{couponMessage}</p>}
                </div>

                {/* Price Breakdown */}
                <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal ({totalSeats} travelers)</span>
                    <span>{formatINR(pricing.gross)}</span>
                  </div>
                  {pricing.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Coupon Discount</span>
                      <span>-{formatINR(pricing.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>GST (5%)</span>
                    <span>{formatINR(pricing.gst)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-display text-lg font-bold text-navy-900">
                    <span>Total Payable</span>
                    <span>{formatINR(pricing.total)}</span>
                  </div>
                </div>

                {!showCheckoutForm ? (
                  <Button
                    size="lg"
                    className="w-full"
                    disabled={!activeDeparture || activeDeparture.availableSeats < totalSeats}
                    onClick={() => {
                      if (!user) {
                        router.push('/login');
                        return;
                      }
                      setShowCheckoutForm(true);
                    }}
                  >
                    Proceed to Traveler Details
                  </Button>
                ) : (
                  <form onSubmit={handleCreateBookingAndPay} className="space-y-4 border-t border-slate-100 pt-4">
                    <h4 className="font-display font-bold text-navy-900">Lead Contact &amp; Travelers</h4>
                    <div className="space-y-2">
                      <Input
                        required
                        placeholder="Lead Contact Name"
                        value={leadName}
                        onChange={(e) => setLeadName(e.target.value)}
                      />
                      <Input
                        required
                        type="email"
                        placeholder="Lead Contact Email"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                      />
                      <Input
                        required
                        placeholder="Phone (+91...)"
                        value={leadPhone}
                        onChange={(e) => setLeadPhone(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {travelers.map((t, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 rounded-xl border border-slate-100 p-2">
                          <Input
                            required
                            className="col-span-6 h-8 text-xs"
                            placeholder={`Traveler ${idx + 1} Full Name`}
                            value={t.fullName}
                            onChange={(e) => {
                              const copy = [...travelers];
                              copy[idx] = { ...copy[idx], fullName: e.target.value };
                              setTravelers(copy);
                            }}
                          />
                          <Input
                            required
                            type="number"
                            min={0}
                            max={120}
                            className="col-span-3 h-8 text-xs"
                            placeholder="Age"
                            value={t.age}
                            onChange={(e) => {
                              const copy = [...travelers];
                              copy[idx] = { ...copy[idx], age: Number(e.target.value) };
                              setTravelers(copy);
                            }}
                          />
                          <select
                            className="col-span-3 h-8 rounded-lg border border-slate-200 px-1 text-xs"
                            value={t.gender}
                            onChange={(e) => {
                              const copy = [...travelers];
                              copy[idx] = {
                                ...copy[idx],
                                gender: e.target.value as 'MALE' | 'FEMALE' | 'OTHER',
                              };
                              setTravelers(copy);
                            }}
                          >
                            <option value="MALE">Male</option>
                            <option value="FEMALE">Female</option>
                            <option value="OTHER">Other</option>
                          </select>
                        </div>
                      ))}
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        onChange={(e) => setAcceptTerms(e.target.checked)}
                        className="mt-0.5 accent-emerald-600"
                      />
                      <span>
                        I accept Tripora’s Terms &amp; Conditions and this package’s cancellation policy.
                      </span>
                    </label>

                    {bookingError && (
                      <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{bookingError}</div>
                    )}
                    {pendingOrderNotice && (
                      <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 space-y-2">
                        <p>{pendingOrderNotice}</p>
                        <Link href="/bookings" className="inline-block font-bold underline">
                          Go to My Bookings →
                        </Link>
                      </div>
                    )}

                    <Button
                      type="submit"
                      size="lg"
                      className="w-full gap-2"
                      disabled={!acceptTerms || submittingBooking}
                    >
                      <Lock className="h-4 w-4" />
                      {submittingBooking ? 'Reserving Inventory...' : `Hold Seats & Pay ${formatINR(pricing.total)}`}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
