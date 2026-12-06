'use client';

import React, { useState } from 'react';
import { useAuthStore } from '@/store/auth.store';
import { triporaApi } from '@/services/tripora.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

export default function CustomerProfilePage() {
  const { user, setUser } = useAuthStore();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await triporaApi.updateProfile({ name, phone });
    setUser(res.data);
    setSaved(true);
  };

  return (
    <Card className="max-w-xl">
      <CardHeader><CardTitle>My Profile</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          {saved && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Profile updated.</div>}
          <div className="space-y-1.5"><Label>Full Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Email</Label><Input disabled value={user?.email || ''} /></div>
          <div className="space-y-1.5"><Label>Phone</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <Button type="submit">Save Changes</Button>
        </form>
      </CardContent>
    </Card>
  );
}
