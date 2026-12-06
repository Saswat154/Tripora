import Link from 'next/link';
import { Compass, Mail, Phone, MapPin } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-slate-100 bg-navy-950 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div>
          <Link href="/" className="flex items-center gap-2.5 text-white">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600">
              <Compass className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold">Tripora</span>
          </Link>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            India’s curated travel &amp; tour marketplace uniting Tripora Holidays’ flagship journeys with verified independent tour operators.
          </p>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-white">
            Explore
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/tours" className="hover:text-emerald-400">Browse All Tours</Link></li>
            <li><Link href="/destinations" className="hover:text-emerald-400">Destinations</Link></li>
            <li><Link href="/tours?tourType=DOMESTIC" className="hover:text-emerald-400">Domestic Holidays</Link></li>
            <li><Link href="/tours?tourType=INTERNATIONAL" className="hover:text-emerald-400">International Tours</Link></li>
            <li><Link href="/tours?tourType=ADVENTURE" className="hover:text-emerald-400">Adventure Expeditions</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-white">
            Company &amp; Policies
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/about" className="hover:text-emerald-400">About Tripora</Link></li>
            <li><Link href="/contact" className="hover:text-emerald-400">Contact &amp; Support</Link></li>
            <li><Link href="/vendor-register" className="hover:text-emerald-400">Partner With Us</Link></li>
            <li><Link href="/terms" className="hover:text-emerald-400">Terms &amp; Conditions</Link></li>
            <li><Link href="/privacy" className="hover:text-emerald-400">Privacy Policy</Link></li>
            <li><Link href="/cancellation-policy" className="hover:text-emerald-400">Cancellation Policy</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-white">
            Travel Concierge
          </h4>
          <ul className="mt-4 space-y-3 text-sm text-slate-400">
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-emerald-500" /> support@tripora.in
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-emerald-500" /> +91 80 4567 8900
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              42 Residency Road, Ashok Nagar, Bengaluru 560025
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Tripora Travel Marketplace Pvt. Ltd. All rights reserved.
      </div>
    </footer>
  );
}
