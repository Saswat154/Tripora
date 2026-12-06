'use client';

import {
  LayoutDashboard,
  Map,
  PlusCircle,
  CalendarDays,
  CalendarCheck,
  Wallet,
  Building2,
  Tag,
} from 'lucide-react';
import { ProtectedGuard } from '@/components/layout/ProtectedGuard';
import { DashboardShell, NavItem } from '@/components/dashboard/DashboardShell';

const vendorNav: NavItem[] = [
  { href: '/vendor', label: 'Overview', icon: LayoutDashboard },
  { href: '/vendor/tours', label: 'My Tours', icon: Map },
  { href: '/vendor/tours/new', label: 'Add Tour', icon: PlusCircle },
  { href: '/vendor/departures', label: 'Departures & Calendar', icon: CalendarDays },
  { href: '/vendor/bookings', label: 'Bookings & Customers', icon: CalendarCheck },
  { href: '/vendor/payouts', label: 'Commissions & Payouts', icon: Wallet },
  { href: '/vendor/extras', label: 'Coupons & Reviews', icon: Tag },
  { href: '/vendor/profile', label: 'Business Profile', icon: Building2 },
];

export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedGuard allowedRoles={['VENDOR', 'INTERNAL_VENDOR', 'SUPER_ADMIN']}>
      <DashboardShell title="Vendor Studio" subtitle="Operator Management Console" navItems={vendorNav}>
        {children}
      </DashboardShell>
    </ProtectedGuard>
  );
}
