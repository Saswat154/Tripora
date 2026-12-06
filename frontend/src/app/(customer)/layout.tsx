'use client';

import {
  LayoutDashboard,
  CalendarCheck,
  Heart,
  User,
  Star,
  Bell,
  LifeBuoy,
} from 'lucide-react';
import { ProtectedGuard } from '@/components/layout/ProtectedGuard';
import { DashboardShell, NavItem } from '@/components/dashboard/DashboardShell';

const customerNav: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/bookings', label: 'My Bookings', icon: CalendarCheck },
  { href: '/wishlist', label: 'Wishlist', icon: Heart },
  { href: '/reviews', label: 'My Reviews', icon: Star },
  { href: '/notifications', label: 'Notifications', icon: Bell },
  { href: '/support', label: 'Support Tickets', icon: LifeBuoy },
  { href: '/profile', label: 'Profile', icon: User },
];

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedGuard allowedRoles={['CUSTOMER', 'SUPER_ADMIN']}>
      <DashboardShell title="Traveler Portal" subtitle="My Travel Hub" navItems={customerNav}>
        {children}
      </DashboardShell>
    </ProtectedGuard>
  );
}
