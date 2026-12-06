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
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const vendorSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(6),
  password: z.string().min(8),
  businessName: z.string().min(2),
  businessDescription: z.string().min(10),
  businessAddress: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  country: z.string().min(2).default('India'),
  gstNumber: z.string().optional(),
  website: z.string().optional(),
});

type VendorValues = z.infer<typeof vendorSchema>;

export default function VendorRegisterPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const setSession = useAuthStore((s) => s.setSession);
  const router = useRouter();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<VendorValues>({
    resolver: zodResolver(vendorSchema),
    defaultValues: { country: 'India' },
  });

  const onSubmit = async (values: VendorValues) => {
    setServerError(null);
    try {
      const res = await triporaApi.registerVendor(values);
      setSession(res.data.user, res.data.accessToken, res.data.refreshToken);
      router.push('/vendor');
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Vendor registration failed');
    }
  };

  return (
    <Card className="w-full max-w-2xl border-slate-200/80 shadow-lg">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Partner with Tripora Marketplace</CardTitle>
        <p className="mt-1 text-sm text-slate-500">
          Onboard your travel agency to manage departures, real-time inventory, and automated payouts
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2">
          {serverError && (
            <div className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {serverError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Owner Full Name</Label>
            <Input placeholder="Tenzing Norbu" {...register('name')} />
            {errors.name && <p className="text-xs text-red-600">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Agency / Business Name</Label>
            <Input placeholder="Himalayan Trails Co." {...register('businessName')} />
            {errors.businessName && <p className="text-xs text-red-600">{errors.businessName.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Business Email</Label>
            <Input type="email" placeholder="contact@agency.in" {...register('email')} />
            {errors.email && <p className="text-xs text-red-600">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Phone Number</Label>
            <Input placeholder="+91 98100 55443" {...register('phone')} />
            {errors.phone && <p className="text-xs text-red-600">{errors.phone.message}</p>}
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <Label>Business Description</Label>
            <Textarea placeholder="Describe your destinations, expertise, and experience..." {...register('businessDescription')} />
            {errors.businessDescription && (
              <p className="text-xs text-red-600">{errors.businessDescription.message}</p>
            )}
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <Label>Registered Office Address</Label>
            <Input placeholder="18 Fort Road, Leh Market" {...register('businessAddress')} />
            {errors.businessAddress && (
              <p className="text-xs text-red-600">{errors.businessAddress.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>City</Label>
            <Input placeholder="Leh" {...register('city')} />
          </div>

          <div className="space-y-1.5">
            <Label>State</Label>
            <Input placeholder="Ladakh" {...register('state')} />
          </div>

          <div className="space-y-1.5">
            <Label>Country</Label>
            <Input {...register('country')} />
          </div>

          <div className="space-y-1.5">
            <Label>GST Number (Optional)</Label>
            <Input placeholder="29AABCT1234F1Z5" {...register('gstNumber')} />
          </div>

          <div className="space-y-1.5">
            <Label>Website (Optional)</Label>
            <Input placeholder="https://youragency.in" {...register('website')} />
          </div>

          <div className="space-y-1.5">
            <Label>Account Password</Label>
            <Input type="password" placeholder="Min 8 characters" {...register('password')} />
            {errors.password && <p className="text-xs text-red-600">{errors.password.message}</p>}
          </div>

          <div className="sm:col-span-2 pt-2">
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Submitting application...' : 'Submit Vendor Application'}
            </Button>
          </div>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Already have a partner account?{' '}
          <Link href="/login" className="font-semibold text-emerald-600 hover:underline">
            Sign In
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
