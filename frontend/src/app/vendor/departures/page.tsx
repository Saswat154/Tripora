'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { formatDate, formatINR } from '@/utils/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function VendorDeparturesPage() {
  const qc = useQueryClient();
  const { data: toursRes } = useQuery({
    queryKey: ['vendor-tours-select'],
    queryFn: () => dashboardApi.getVendorTours(),
  });
  const { data: depsRes } = useQuery({
    queryKey: ['vendor-departures'],
    queryFn: () => dashboardApi.getVendorDepartures(),
  });

  const [tourId, setTourId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [totalCapacity, setTotalCapacity] = useState(14);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetTourId = tourId || toursRes?.data[0]?._id;
    if (!targetTourId) return;
    await dashboardApi.createDeparture({
      tourId: targetTourId,
      startDate,
      endDate,
      totalCapacity: Number(totalCapacity),
    });
    setStartDate('');
    setEndDate('');
    await qc.invalidateQueries({ queryKey: ['vendor-departures'] });
  };

  const toggleClose = async (id: string, currentStatus: string) => {
    await dashboardApi.updateDeparture(id, {
      status: currentStatus === 'CLOSED' ? 'OPEN' : 'CLOSED',
    });
    await qc.invalidateQueries({ queryKey: ['vendor-departures'] });
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Departures &amp; Seat Availability</h2>

      <Card>
        <CardHeader><CardTitle>Schedule New Departure Date</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-5 items-end">
            <div className="sm:col-span-2 space-y-1">
              <Label className="text-xs">Tour Package</Label>
              <Select value={tourId || toursRes?.data[0]?._id || ''} onChange={(e) => setTourId(e.target.value)}>
                {(toursRes?.data ?? []).map((t) => (
                  <option key={t._id} value={t._id}>{t.title}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Start Date</Label>
              <Input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">End Date</Label>
              <Input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="flex gap-2">
              <div className="w-24 space-y-1">
                <Label className="text-xs">Seats</Label>
                <Input type="number" min={1} value={totalCapacity} onChange={(e) => setTotalCapacity(Number(e.target.value))} />
              </div>
              <Button type="submit" className="self-end">Add</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {(depsRes?.data ?? []).map((d) => {
          const tourObj = typeof d.tourId === 'object' ? d.tourId : null;
          return (
            <Card key={d._id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-navy-900">{tourObj?.title ?? 'Tour Departure'}</h4>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {formatDate(d.startDate)} – {formatDate(d.endDate)} · Adult {formatINR(d.adultPricePaise)}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span className="font-semibold text-emerald-700">Available: {d.availableSeats}</span>
                  <span>Confirmed: {d.confirmedSeats}</span>
                  <span>Held: {d.heldSeats}</span>
                  <span>Cap: {d.totalCapacity}</span>
                  <Button size="sm" variant="outline" onClick={() => toggleClose(d._id, d.status)}>
                    {d.status === 'CLOSED' ? 'Reopen' : 'Close'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
