'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function CustomerSupportPage() {
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('BOOKING');
  const [message, setMessage] = useState('');

  const { data: res } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => triporaApi.getMyTickets(),
  });

  const tickets = (res?.data ?? []) as {
    _id: string;
    ticketReference: string;
    subject: string;
    category: string;
    status: string;
    messages: { body: string; senderRole: string }[];
  }[];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await triporaApi.createTicket({ subject, category, message });
    setSubject('');
    setMessage('');
    await qc.invalidateQueries({ queryKey: ['my-tickets'] });
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Support Tickets</h2>

      <Card>
        <CardHeader><CardTitle>Open a New Support Request</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                required
                className="sm:col-span-2"
                placeholder="Subject (e.g. Need invoice update)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
              <select
                className="rounded-xl border border-slate-200 px-3 text-sm"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="BOOKING">Booking</option>
                <option value="PAYMENT">Payment</option>
                <option value="REFUND">Refund</option>
                <option value="GENERAL">General</option>
              </select>
            </div>
            <Textarea
              required
              placeholder="Describe how our concierge team can help..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <Button type="submit">Submit Ticket</Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {tickets.map((t) => (
          <Card key={t._id}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-teal-700">{t.ticketReference}</span>
                <StatusBadge status={t.status} />
              </div>
              <h4 className="mt-1 font-semibold text-navy-900">{t.subject}</h4>
              <p className="mt-1 text-sm text-slate-600">{t.messages?.[t.messages.length - 1]?.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
