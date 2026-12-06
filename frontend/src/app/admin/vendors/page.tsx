'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { dashboardApi } from '@/services/dashboard.service';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function AdminVendorsPage() {
  const qc = useQueryClient();
  const [commissionMap, setCommissionMap] = useState<Record<string, number>>({});

  const { data: res } = useQuery({
    queryKey: ['admin-vendors'],
    queryFn: () => dashboardApi.getAdminVendors(),
  });

  const vendors = res?.data ?? [];

  const handleStatus = async (id: string, status: string, commissionRateBps?: number) => {
    await dashboardApi.updateVendorStatus(id, { status, commissionRateBps });
    await qc.invalidateQueries({ queryKey: ['admin-vendors'] });
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold text-navy-900">Vendors &amp; Internal Agency</h2>
      <div className="space-y-4">
        {vendors.map((v) => (
          <Card key={v._id}>
            <CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-bold text-navy-900">{v.businessName}</h3>
                  {v.isInternal && <Badge variant="teal">Internal Agency</Badge>}
                  <StatusBadge status={v.status} />
                </div>
                <p className="text-xs text-slate-500">
                  {v.ownerName} · {v.email} · {v.city}, {v.state} · Commission: {((v.commissionRateBps ?? 1000) / 100).toFixed(1)}%
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="number"
                  placeholder="BPS (e.g. 1000)"
                  className="w-32 h-8 text-xs"
                  value={commissionMap[v._id] ?? v.commissionRateBps ?? 1000}
                  onChange={(e) =>
                    setCommissionMap({ ...commissionMap, [v._id]: Number(e.target.value) })
                  }
                />
                <Button
                  size="sm"
                  onClick={() => handleStatus(v._id, 'APPROVED', commissionMap[v._id])}
                >
                  Approve
                </Button>
                {!v.isInternal && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleStatus(v._id, 'SUSPENDED')}
                    >
                      Suspend
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleStatus(v._id, 'REJECTED')}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
