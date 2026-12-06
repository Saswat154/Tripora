'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';
import { dashboardApi } from '@/services/dashboard.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';

export default function AdminDestinationsPage() {
  const qc = useQueryClient();
  const { data: destRes } = useQuery({
    queryKey: ['admin-destinations'],
    queryFn: () => triporaApi.getDestinations({ limit: '50' }),
  });
  const { data: catRes } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => triporaApi.getCategories(),
  });
  const { data: countriesRes } = useQuery({
    queryKey: ['admin-countries'],
    queryFn: () => dashboardApi.getCountries(),
  });

  const [destForm, setDestForm] = useState({
    countryId: '',
    name: '',
    tagline: '',
    description: '',
    coverImageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200',
    isFeatured: true,
    isDomestic: true,
  });
  const [catName, setCatName] = useState('');

  const handleAddDest = async (e: React.FormEvent) => {
    e.preventDefault();
    await dashboardApi.createDestination({
      ...destForm,
      countryId: destForm.countryId || countriesRes?.data[0]?._id,
    });
    setDestForm({ ...destForm, name: '', tagline: '', description: '' });
    await qc.invalidateQueries({ queryKey: ['admin-destinations'] });
  };

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    await dashboardApi.createCategory({ name: catName });
    setCatName('');
    await qc.invalidateQueries({ queryKey: ['admin-categories'] });
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Destinations &amp; Categories</h2>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Add Destination</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleAddDest} className="space-y-3">
              <Select
                value={destForm.countryId || countriesRes?.data[0]?._id || ''}
                onChange={(e) => setDestForm({ ...destForm, countryId: e.target.value })}
              >
                {(countriesRes?.data ?? []).map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </Select>
              <Input required placeholder="Destination Name (e.g. Andaman Islands)" value={destForm.name} onChange={(e) => setDestForm({ ...destForm, name: e.target.value })} />
              <Input placeholder="Tagline" value={destForm.tagline} onChange={(e) => setDestForm({ ...destForm, tagline: e.target.value })} />
              <Textarea required placeholder="Description" value={destForm.description} onChange={(e) => setDestForm({ ...destForm, description: e.target.value })} />
              <Input required type="url" placeholder="Cover Image URL" value={destForm.coverImageUrl} onChange={(e) => setDestForm({ ...destForm, coverImageUrl: e.target.value })} />
              <Button type="submit">Create Destination</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Add Tour Category</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddCat} className="flex gap-2">
              <Input required placeholder="Category name (e.g. Wildlife Safari)" value={catName} onChange={(e) => setCatName(e.target.value)} />
              <Button type="submit">Add</Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {(catRes?.data ?? []).map((c) => (
                <span key={c._id} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-navy-800">
                  {c.name}
                </span>
              ))}
            </div>
            <hr />
            <h4 className="font-semibold text-sm">Published Destinations ({destRes?.data.length ?? 0})</h4>
            <div className="flex flex-wrap gap-2">
              {(destRes?.data ?? []).map((d) => (
                <span key={d._id} className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs">
                  {d.name}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
