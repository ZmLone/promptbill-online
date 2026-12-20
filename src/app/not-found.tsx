import Link from 'next/link';
import { ArrowRight, Home, Coins, Cpu, Wrench, SearchX } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';

export const metadata = { title: 'Page not found', robots: { index: false, follow: true } };

const links = [['/', 'Home', Home], ['/pricing', 'Pricing', Coins], ['/models', 'Models', Cpu], ['/tools', 'Tools', Wrench]] as const;

export default function NotFound() {
  return (
    <SiteShell hidePageHeader>
      <section className="mx-auto my-6 max-w-2xl rounded-3xl border border-teal-100 bg-gradient-to-b from-teal-50 to-white p-5 text-center sm:my-14 sm:p-12">
        <SearchX aria-hidden="true" className="mx-auto size-14 rounded-2xl bg-emerald-100 p-3 text-teal-800"/>
        <p className="mt-5 text-sm font-bold tracking-widest text-teal-800">404</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">Page not found</h1>
        <p className="mt-3 text-slate-600">This page may have moved or the link may be incorrect.</p>
        <nav aria-label="Find another page" className="mt-8 grid gap-3 sm:grid-cols-2">
          {links.map(([href, label, Icon]) => (
            <Link key={href} href={href} prefetch={false} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 font-semibold text-slate-900 hover:border-teal-600 active:bg-teal-50">
              <Icon aria-hidden="true" size={19} className="text-teal-800"/>{label}<ArrowRight aria-hidden="true" size={17} className="ml-auto"/>
            </Link>
          ))}
        </nav>
      </section>
    </SiteShell>
  );
}
