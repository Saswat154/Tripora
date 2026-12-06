'use client';

import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { triporaApi } from '@/services/tripora.service';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function CustomerNotificationsPage() {
  const qc = useQueryClient();
  const { data: res } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () => triporaApi.getNotifications(),
  });

  const list = res?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold text-navy-900">Notifications</h2>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await triporaApi.markAllNotificationsRead();
            await qc.invalidateQueries({ queryKey: ['my-notifications'] });
          }}
        >
          Mark All Read
        </Button>
      </div>
      <div className="space-y-3">
        {list.length === 0 ? (
          <p className="text-sm text-slate-500">No notifications yet.</p>
        ) : (
          list.map((n) => (
            <Card key={n._id} className={n.isRead ? 'opacity-70' : 'border-emerald-200'}>
              <CardContent className="p-4">
                <h4 className="font-semibold text-navy-900">{n.title}</h4>
                <p className="mt-1 text-sm text-slate-600">{n.message}</p>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
