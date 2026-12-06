'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Compass,
  Menu,
  X,
  User,
  LogOut,
  Heart,
  LayoutDashboard,
  Briefcase,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth.store';
import { triporaApi } from '@/services/tripora.service';
import { Button } from '@/components/ui/button';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, refreshToken, clearSession } = useAuthStore();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await triporaApi.logout(refreshToken);
    } catch {
      // ignore network error on logout
    }
    clearSession();
    router.push('/');
  };

  const getDashboardHref = () => {
    if (!user) return '/login';
    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'SUPPORT_AGENT') {
      return '/admin';
    }
    if (user.role === 'VENDOR' || user.role === 'INTERNAL_VENDOR') {
      return '/vendor';
    }
    return '/dashboard';
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-xl font-bold tracking-tight text-navy-900">
              Tripora
            </span>
            <span className="-mt-1 text-[10px] font-semibold uppercase tracking-widest text-teal-600">
              Travel Marketplace
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          <Link href="/tours" className="text-sm font-medium text-navy-800 hover:text-emerald-600">
            Tours
          </Link>
          <Link href="/destinations" className="text-sm font-medium text-navy-800 hover:text-emerald-600">
            Destinations
          </Link>
          <Link href="/tours?tourType=DOMESTIC" className="text-sm font-medium text-navy-800 hover:text-emerald-600">
            Domestic
          </Link>
          <Link href="/tours?tourType=INTERNATIONAL" className="text-sm font-medium text-navy-800 hover:text-emerald-600">
            International
          </Link>
          <Link href="/about" className="text-sm font-medium text-navy-800 hover:text-emerald-600">
            About
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {!user ? (
            <>
              <Link href="/vendor-register" className="text-sm font-medium text-slate-600 hover:text-navy-900">
                List Your Tours
              </Link>
              <Link href="/login">
                <Button variant="outline" size="sm">
                  Sign In
                </Button>
              </Link>
              <Link href="/register">
                <Button size="sm">Create Account</Button>
              </Link>
            </>
          ) : (
            <div className="flex items-center gap-2">
              {user.role === 'CUSTOMER' && (
                <Link href="/wishlist">
                  <Button variant="ghost" size="icon" aria-label="Wishlist">
                    <Heart className="h-4 w-4 text-navy-800" />
                  </Button>
                </Link>
              )}
              <Link href={getDashboardHref()}>
                <Button variant="outline" size="sm" className="gap-1.5">
                  {user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  ) : user.role === 'VENDOR' || user.role === 'INTERNAL_VENDOR' ? (
                    <Briefcase className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <LayoutDashboard className="h-4 w-4 text-emerald-600" />
                  )}
                  <span className="max-w-[120px] truncate">{user.name.split(' ')[0]}</span>
                </Button>
              </Link>
              <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Logout">
                <LogOut className="h-4 w-4 text-slate-500" />
              </Button>
            </div>
          )}
        </div>

        <button
          className="rounded-lg p-2 text-navy-800 md:hidden"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-100 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link href="/tours" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-navy-900">
              All Tours
            </Link>
            <Link href="/destinations" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-navy-900">
              Destinations
            </Link>
            <Link href="/about" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-navy-900">
              About Us
            </Link>
            <Link href="/contact" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-navy-900">
              Contact Us
            </Link>
            <hr className="border-slate-100" />
            {!user ? (
              <div className="flex flex-col gap-2">
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <Button variant="outline" className="w-full">
                    Sign In
                  </Button>
                </Link>
                <Link href="/register" onClick={() => setMobileOpen(false)}>
                  <Button className="w-full">Register</Button>
                </Link>
                <Link href="/vendor-register" onClick={() => setMobileOpen(false)}>
                  <Button variant="ghost" className="w-full">
                    Become a Travel Partner
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Link href={getDashboardHref()} onClick={() => setMobileOpen(false)}>
                  <Button className="w-full gap-2">
                    <User className="h-4 w-4" /> My Dashboard
                  </Button>
                </Link>
                <Button variant="outline" onClick={handleLogout} className="w-full">
                  Sign Out
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
