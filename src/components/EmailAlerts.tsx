'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { Watch } from '@/lib/workspaceStorage';

const field = 'min-h-11 w-full rounded-lg border border-slate-300 px-3 font-normal';

export function EmailAlerts({ watches, eligibleSlugs }: { watches: Watch[] | null; eligibleSlugs: string[] }) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [category, setCategory] = useState<'deprecation' | 'price'>('deprecation');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const options = watches?.filter(watch => eligibleSlugs.includes(watch.slug)) ?? [];

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/alert-email', { signal: controller.signal, cache: 'no-store' })
      .then(async response => setAvailable(response.ok && (await response.json()).available === true))
      .catch(() => { if (!controller.signal.aborted) setAvailable(false); });
    return () => controller.abort();
  }, []);

  async function enroll(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/alert-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: data.get('email'), slug: data.get('slug'), category, consent: data.has('consent'),
          ...(category === 'price'
            ? { priceThresholdPercent: Number(data.get('priceThresholdPercent')) }
            : { frequency: data.get('frequency') }),
        }),
      });
      if (!response.ok) {
        setMessage('Could not submit your request. Check the details and try again.');
        return;
      }
      form.reset();
      setCategory('deprecation');
      setConsent(false);
      setMessage('If the address is eligible, we will send a confirmation link. Check your inbox to finish subscribing.');
    } catch {
      setMessage('Could not submit your request. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section aria-labelledby="email-alerts" className="space-y-3">
    <h2 id="email-alerts" className="text-xl font-semibold">Email alerts</h2>
    {available === null && <p role="status">Checking email alert availability…</p>}
    {available === false && <p>Email alerts are currently unavailable.</p>}
    {available && <>
      <p className="max-w-2xl text-slate-600">
        Get future deprecation or reviewed price-change alerts for one watched model per email address.
        Use the link in any alert or confirmation email to manage your subscription.
      </p>
      {!options.length && <p>
        Follow a currently tracked model on your <Link href="/watchlist" className="underline">watchlist</Link> to subscribe.
      </p>}
      {!!options.length && <form onSubmit={enroll} className="max-w-md space-y-3">
        <label className="grid gap-1 text-sm font-semibold">Model
          <select className={field} name="slug" defaultValue="" onChange={() => setConsent(false)} required>
            <option value="" disabled>Choose a model</option>
            {options.map(({ slug }) => <option key={slug} value={slug}>{slug}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Email address
          <input className={field} name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Alert type
          <select className={field} name="category" value={category}
            onChange={event => {
              setCategory(event.target.value === 'price' ? 'price' : 'deprecation');
              setConsent(false);
            }}>
            <option value="deprecation">Documented deprecations</option>
            <option value="price">Reviewed price changes</option>
          </select>
        </label>
        {category === 'price' ? <>
          <label className="grid gap-1 text-sm font-semibold">Minimum rate change (%)
            <input className={field} name="priceThresholdPercent" type="number" min="0" step="any"
              aria-describedby="price-email-threshold" onChange={() => setConsent(false)} required />
          </label>
          <p id="price-email-threshold" className="text-sm text-slate-600">
            Get an email when either the standard input or output rate rises or falls by at least this percentage.
            Enter 0 to include any reviewed change.
          </p>
        </> : <>
          <label className="grid gap-1 text-sm font-semibold">Email delivery
            <select className={field} name="frequency" defaultValue="as-published" onChange={() => setConsent(false)}>
              <option value="as-published">As published in the catalog</option>
              <option value="weekly">Weekly digest</option>
            </select>
          </label>
          <p className="text-sm text-slate-600">We send a weekly digest only if the previous week had a documented deprecation for your model.</p>
        </>}
        <label className="flex items-start gap-2 text-sm">
          <input className="mt-1" name="consent" type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} required />
          <span>{category === 'price'
            ? 'I agree to receive reviewed price-change alerts for this model at the threshold I entered.'
            : 'I agree to receive deprecation alerts for this model on the schedule I selected.'} I can unsubscribe at any time.</span>
        </label>
        <p className="text-sm"><Link className="underline" href="/privacy-policy#email-alert-privacy">Email alert privacy</Link></p>
        <button disabled={busy} className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-60">
          Send confirmation email
        </button>
      </form>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </>}
  </section>;
}
