'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';
import { dashboardApi } from '@/services/dashboard.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api-client';

export default function AddTourPage() {
  const router = useRouter();
  const { data: destRes } = useQuery({
    queryKey: ['destinations-for-tour'],
    queryFn: () => triporaApi.getDestinations({ limit: '50' }),
  });

  const [form, setForm] = useState({
    title: '',
    shortDescription: '',
    fullDescription: '',
    destinationId: '',
    tourType: 'DOMESTIC',
    durationDays: 5,
    durationNights: 4,
    adultPriceRupees: 25000,
    childPriceRupees: 18000,
    maxCapacity: 15,
    coverImageUrl: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1200',
    pickupLocation: 'Airport / Central Station',
    dropLocation: 'Airport / Central Station',
    transportationInfo: 'AC Private Coach / SUV',
    accommodationInfo: '4-Star Boutique Hotels',
    inclusionsText: 'Breakfast & Dinner\nSightseeing Transfers\nLocal Guide',
    exclusionsText: 'Flights\nPersonal Expenses',
    itineraryDay1Title: 'Arrival & Local Sightseeing',
    itineraryDay1Desc: 'Meet our tour captain, hotel check-in, and orientation walk.',
    cancellationPolicy: 'Free cancellation up to 14 days prior to departure.',
    termsAndConditions: 'Valid government photo ID required for all guests.',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const adultPaise = Math.round(form.adultPriceRupees * 100);
      const childPaise = Math.round(form.childPriceRupees * 100);
      await dashboardApi.createTour({
        title: form.title,
        shortDescription: form.shortDescription,
        fullDescription: form.fullDescription,
        destinationId: form.destinationId || destRes?.data[0]?._id,
        tourType: form.tourType,
        durationDays: Number(form.durationDays),
        durationNights: Number(form.durationNights),
        startingPricePaise: adultPaise,
        adultPricePaise: adultPaise,
        childPricePaise: childPaise,
        maxCapacity: Number(form.maxCapacity),
        minGroupSize: 1,
        coverImageUrl: form.coverImageUrl,
        pickupLocation: form.pickupLocation,
        dropLocation: form.dropLocation,
        transportationInfo: form.transportationInfo,
        accommodationInfo: form.accommodationInfo,
        inclusions: form.inclusionsText.split('\n').filter(Boolean),
        exclusions: form.exclusionsText.split('\n').filter(Boolean),
        dailyItinerary: [
          {
            dayNumber: 1,
            title: form.itineraryDay1Title,
            description: form.itineraryDay1Desc,
          },
        ],
        cancellationPolicy: form.cancellationPolicy,
        termsAndConditions: form.termsAndConditions,
      });
      router.push('/vendor/tours');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create tour');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="max-w-4xl">
      <CardHeader><CardTitle>Create New Tour Package</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          {error && <div className="sm:col-span-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          <div className="sm:col-span-2 space-y-1.5">
            <Label>Tour Title</Label>
            <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Spiti Valley High-Altitude Road Trip" />
          </div>
          <div className="space-y-1.5">
            <Label>Destination</Label>
            <Select required value={form.destinationId || destRes?.data[0]?._id || ''} onChange={(e) => setForm({ ...form, destinationId: e.target.value })}>
              {(destRes?.data ?? []).map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Tour Type</Label>
            <Select value={form.tourType} onChange={(e) => setForm({ ...form, tourType: e.target.value })}>
              <option value="DOMESTIC">Domestic</option>
              <option value="INTERNATIONAL">International</option>
              <option value="ADVENTURE">Adventure</option>
              <option value="LUXURY">Luxury</option>
              <option value="CULTURAL">Cultural</option>
            </Select>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label>Short Summary</Label>
            <Input required value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label>Full Description</Label>
            <Textarea required value={form.fullDescription} onChange={(e) => setForm({ ...form, fullDescription: e.target.value })} />
          </div>
          <div className="space-y-1.5"><Label>Duration Days</Label><Input type="number" min={1} value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Duration Nights</Label><Input type="number" min={0} value={form.durationNights} onChange={(e) => setForm({ ...form, durationNights: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Adult Price (INR ₹)</Label><Input type="number" min={100} value={form.adultPriceRupees} onChange={(e) => setForm({ ...form, adultPriceRupees: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Child Price (INR ₹)</Label><Input type="number" min={0} value={form.childPriceRupees} onChange={(e) => setForm({ ...form, childPriceRupees: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Max Group Capacity</Label><Input type="number" min={1} value={form.maxCapacity} onChange={(e) => setForm({ ...form, maxCapacity: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Cover Image URL</Label><Input type="url" required value={form.coverImageUrl} onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Pickup Location</Label><Input required value={form.pickupLocation} onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Drop Location</Label><Input required value={form.dropLocation} onChange={(e) => setForm({ ...form, dropLocation: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Transport Info</Label><Input required value={form.transportationInfo} onChange={(e) => setForm({ ...form, transportationInfo: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Accommodation Info</Label><Input required value={form.accommodationInfo} onChange={(e) => setForm({ ...form, accommodationInfo: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Inclusions (one per line)</Label><Textarea value={form.inclusionsText} onChange={(e) => setForm({ ...form, inclusionsText: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Exclusions (one per line)</Label><Textarea value={form.exclusionsText} onChange={(e) => setForm({ ...form, exclusionsText: e.target.value })} /></div>
          <div className="sm:col-span-2 space-y-1.5"><Label>Cancellation Policy</Label><Input required value={form.cancellationPolicy} onChange={(e) => setForm({ ...form, cancellationPolicy: e.target.value })} /></div>
          <div className="sm:col-span-2 space-y-1.5"><Label>Terms &amp; Conditions</Label><Input required value={form.termsAndConditions} onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })} /></div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={saving}>{saving ? 'Creating...' : 'Save Tour Draft'}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
