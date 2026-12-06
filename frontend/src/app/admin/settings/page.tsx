'use client';

import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const { data: settingsRes } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => dashboardApi.getAdminSettings(),
  });
  const { data: ticketsRes } = useQuery({
    queryKey: ['admin-tickets'],
    queryFn: () => dashboardApi.getAdminTickets(),
  });

  const [defaultCommissionBps, setDefaultCommissionBps] = useState(1000);
  const [taxRateBps, setTaxRateBps] = useState(500);
  const [holdDurationMinutes, setHoldDurationMinutes] = useState(15);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settingsRes?.data) {
      setDefaultCommissionBps(Number(settingsRes.data.defaultCommissionBps ?? 1000));
      setTaxRateBps(Number(settingsRes.data.taxRateBps ?? 500));
      setHoldDurationMinutes(Number(settingsRes.data.holdDurationMinutes ?? 15));
    }
  }, [settingsRes]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await dashboardApi.updateAdminSettings({
      defaultCommissionBps: Number(defaultCommissionBps),
      taxRateBps: Number(taxRateBps),
      holdDurationMinutes: Number(holdDurationMinutes),
    });
    setSaved(true);
  };

  const tickets = (ticketsRes?.data ?? []) as {
    _id: string;
    ticketReference: string;
    subject: string;
    status: string;
    userId?: { name: string; email: string };
  }[];

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Platform Settings &amp; Support Queue</h2>

      <Card className="max-w-2xl">
        <CardHeader><CardTitle>Global Commission, Tax &amp; Inventory Hold Rules</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSaveSettings} className="grid gap-4 sm:grid-cols-3">
            {saved && <div className="sm:col-span-3 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">Platform settings updated.</div>}
            <div className="space-y-1">
              <Label className="text-xs">Default Commission (bps)</Label>
              <Input type="number" value={defaultCommissionBps} onChange={(e) => setDefaultCommissionBps(Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">GST Tax Rate (bps)</Label>
              <Input type="number" value={taxRateBps} onChange={(e) => setTaxRateBps(Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Hold Duration (mins)</Label>
              <Input type="number" value={holdDurationMinutes} onChange={(e) => setHoldDurationMinutes(Number(e.target.value))} />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit">Save Global Settings</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Customer Support Queue ({tickets.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-slate-100 text-sm">
          {tickets.map((t) => (
            <div key={t._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <span className="font-mono text-xs font-bold text-teal-700">{t.ticketReference}</span>
                <p className="font-semibold text-navy-900">{t.subject}</p>
                <p className="text-xs text-slate-500">{t.userId?.name} ({t.userId?.email})</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={t.status} />
                {t.status !== 'RESOLVED' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await dashboardApi.replyAdminTicket(t._id, {
                        body: 'Resolved by Tripora Support Team.',
                        status: 'RESOLVED',
                      });
                      await qc.invalidateQueries({ queryKey: ['admin-tickets'] });
                    }}
                  >
                    Mark Resolved
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
