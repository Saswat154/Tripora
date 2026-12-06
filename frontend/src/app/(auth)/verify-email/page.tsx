'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { triporaApi } from '@/services/tripora.service';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function VerifyEmailInner() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      return;
    }
    triporaApi
      .verifyEmail(token)
      .then(() => setStatus('ok'))
      .catch(() => setStatus('error'));
  }, [token]);

  return (
    <Card className="w-full max-w-md border-slate-200/80 shadow-lg text-center">
      <CardHeader>
        <CardTitle>Email Verification</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {status === 'loading' && <p className="text-sm text-slate-500">Verifying your email...</p>}
        {status === 'ok' && (
          <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
            Your email is now verified!
          </p>
        )}
        {status === 'error' && (
          <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
            Verification token is invalid or expired.
          </p>
        )}
        <Link href="/login">
          <Button className="w-full">Continue to Sign In</Button>
        </Link>
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailInner />
    </Suspense>
  );
}
