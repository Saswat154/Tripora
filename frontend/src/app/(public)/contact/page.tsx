export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
      <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">Contact Us</p>
      <h1 className="font-display text-4xl font-extrabold text-navy-900">Tripora Concierge &amp; Support</h1>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-6">
          <h3 className="font-display font-bold text-navy-900">Traveler Support</h3>
          <p className="mt-2 text-sm text-slate-600">Email: support@tripora.in</p>
          <p className="text-sm text-slate-600">Phone: +91 80 4567 8900 (9 AM – 9 PM IST)</p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-6">
          <h3 className="font-display font-bold text-navy-900">Partner Onboarding</h3>
          <p className="mt-2 text-sm text-slate-600">Email: partners@tripora.in</p>
          <p className="text-sm text-slate-600">42 Residency Road, Ashok Nagar, Bengaluru 560025</p>
        </div>
      </div>
    </div>
  );
}
