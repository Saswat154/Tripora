import type { Metadata } from 'next';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';

export const metadata: Metadata = {
  title: 'Tripora — Curated Travel & Tour Booking Marketplace',
  description:
    'Discover and book verified domestic and international tour packages from Tripora Holidays and trusted local travel specialists.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white font-sans text-navy-900">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
