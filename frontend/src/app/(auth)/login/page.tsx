'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { triporaApi } from '@/services/tripora.service';
import { useAuthStore } from '@/store/auth.store';
import { ApiClientError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const setSession = useAuthStore((s) => s.setSession);
  const router = useRouter();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const res = await triporaApi.login(values);
      const { user, accessToken, refreshToken } = res.data;
      setSession(user, accessToken, refreshToken);
      if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'SUPPORT_AGENT') {
        router.push('/admin');
      } else if (user.role === 'VENDOR' || user.role === 'INTERNAL_VENDOR') {
        router.push('/vendor');
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to sign in right now'
      );
    }
  };

  return (
    <Card className="w-full max-w-md border-slate-200/80 shadow-lg">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Welcome back to Tripora</CardTitle>
        <p className="mt-1 text-sm text-slate-500">
          Sign in to manage your bookings, vendor tours, or marketplace operations
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 border border-red-200">
              {serverError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email Address</Label>
            <Input id="email" type="email" placeholder="you@example.com" {...register('email')} />
            {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link href="/forgot-password" className="text-xs font-medium text-emerald-600 hover:underline">
                Forgot password?
              </Link>
            </div>
            <Input id="password" type="password" placeholder="••••••••" {...register('password')} />
            {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>

        <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
          <p>
            New traveler?{' '}
            <Link href="/register" className="font-semibold text-emerald-600 hover:underline">
              Create Customer Account
            </Link>
          </p>
          <p>
            Travel operator?{' '}
            <Link href="/vendor-register" className="font-semibold text-teal-700 hover:underline">
              Register as a Vendor
            </Link>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
