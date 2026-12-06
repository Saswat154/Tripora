'use client';

import {
  LayoutDashboard,
  Building2,
  Map,
  Globe,
  Wallet,
  Settings,
} from 'lucide-react';
import { ProtectedGuard } from '@/components/layout/ProtectedGuard';
import { DashboardShell, NavItem } from '@/components/dashboard/DashboardShell';

const adminNav: NavItem[] = [
  { href: '/admin', label: 'Platform Overview', icon: LayoutDashboard },
  { href: '/admin/vendors', label: 'Vendors & Agency', icon: Building2 },
  { href: '/admin/tours', label: 'Tour Moderation', icon: Map },
  { href: '/admin/destinations', label: 'Destinations & Categories', icon: Globe },
  { href: '/admin/finance', label: 'Bookings, Refunds & Payouts', icon: Wallet },
  { href: '/admin/settings', label: 'Staff, Support & Settings', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedGuard allowedRoles={['SUPER_ADMIN', 'ADMIN', 'SUPPORT_AGENT']}>
      <DashboardShell title="Admin Control" subtitle="Tripora Marketplace Operations" navItems={adminNav}>
        {children}
      </DashboardShell>
    </ProtectedGuard>
  );
}
