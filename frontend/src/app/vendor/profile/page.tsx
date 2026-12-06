'use client';

import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

export default function VendorProfileSettingsPage() {
  const { data: res } = useQuery({
    queryKey: ['vendor-me-form'],
    queryFn: () => dashboardApi.getMyVendorProfile(),
  });

  const [businessName, setBusinessName] = useState('');
  const [businessDescription, setBusinessDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (res?.data) {
      setBusinessName(res.data.businessName);
      setBusinessDescription(res.data.businessDescription || '');
      setPhone(res.data.phone || '');
      setCity(res.data.city || '');
    }
  }, [res]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await dashboardApi.updateMyVendorProfile({
      businessName,
      businessDescription,
      phone,
      city,
    });
    setSaved(true);
  };

  return (
    <Card className="max-w-2xl">
      <CardHeader><CardTitle>Agency Business Profile</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          {saved && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Vendor profile saved.</div>}
          <div className="space-y-1.5"><Label>Business Name</Label><Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>City</Label><Input value={city} onChange={(e) => setCity(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Description</Label><Textarea value={businessDescription} onChange={(e) => setBusinessDescription(e.target.value)} /></div>
          <Button type="submit">Update Agency Profile</Button>
        </form>
      </CardContent>
    </Card>
  );
}
