import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ForbiddenPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
        <ShieldAlert className="h-8 w-8" />
      </div>
      <h1 className="mt-5 font-display text-3xl font-bold text-navy-900">Access Restricted</h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        Your current role does not have permission to open this workspace.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/">
          <Button variant="outline">Back to Marketplace</Button>
        </Link>
        <Link href="/login">
          <Button>Switch Account</Button>
        </Link>
      </div>
    </div>
  );
}
