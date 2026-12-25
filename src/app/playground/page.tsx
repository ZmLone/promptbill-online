import { SquareTerminal } from 'lucide-react';
import type { Metadata } from 'next';
import {
  getActivelyTrackedCatalogModels,
  getIncludedCatalogModels,
  type CatalogModel,
} from '@/lib/catalog';
import { clampMetaDescription, pageMetadata } from '@/lib/seo';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import type { CatalogIndexEntry } from '@/lib/catalogClient';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';
import { Suspense } from 'react';
import QuerySelection from './QuerySelection';
import { getVoteCounts } from '@/lib/votesServer';

const PAGE_URL = 'https://promptbill.online/playground';
const PAGE_TITLE = 'LLM Playground — Test & Compare Models Side by Side';
const PAGE_DESC = clampMetaDescription(
  'Run one prompt across up to 4 LLMs at once and compare latency, token usage, and cost per request using real per-1M catalog pricing. No API key required.'
);

export const metadata: Metadata = pageMetadata({ title: 'LLM Playground — Test & Compare Models Live', description: 'Run one prompt across up to 4 LLMs at once and compare streamed replies, latency, token usage, and exact cost per request. No API key required.', path: '/playground' });

function toIndexEntry(m: CatalogModel): CatalogIndexEntry {
  const licenseLabel = m.licenseLabel ?? m.license ?? null;
  return {
    id: m.id,
    slug: m.slug,
    name: m.name,
    provider: m.provider,
    providerSlug: m.providerSlug,
    modality: m.modality,
    modalities: m.modalities,
    pricingUnit: m.pricingUnit,
    category: m.tier ? m.tier.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general' : 'general',
    tier: m.tier,
    license: licenseLabel,
    evidence: m.evidence,
    lifecycleStatus: m.lifecycleStatus,
    successorSlug: m.successorSlug ?? null,
    rank: m.rank,
    elo: m.elo,
    score: m.score,
    inputPer1M: m.inputPer1M,
    outputPer1M: m.outputPer1M,
    cachedInputPer1M: m.cachedInputPer1M,
    cacheWritePer1M: m.cacheWritePer1M,
    batchDiscount: m.batchDiscount,
    tokPerSec: m.tokPerSec,
    contextWindow: m.contextWindow,
    longContextMultiplierInput: m.longContextMultiplierInput,
    longContextMultiplierOutput: m.longContextMultiplierOutput,
    longContextThresholdTokens: m.longContextThresholdTokens,
    ag: m.ag,
    co: m.co,
    re: m.re,
    mm: m.mm,
    kn: m.kn,
    ml: m.ml,
    if: m.if,
    ma: m.ma,
    bestFor: m.bestFor,
    notes: m.notes,
    family: m.family,
    isNonGenerative: m.isNonGenerative,
    inputPrice: null,
    outputPrice: null,
    speed: null,
    context: null,
    openWeight: m.license === 'Open',
    featured: m.featured,
    aliases: m.aliases ?? [],
  };
}

export default async function PlaygroundPage() {
  const included = getIncludedCatalogModels();
  const activeModels = getActivelyTrackedCatalogModels();
  const initialEntries = activeModels.map(toIndexEntry);
  const freshness = getRegistryFreshnessSummary();
  const syncDateIso = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : '2026-12-10';
  const initialVotes = await getVoteCounts(activeModels.map((m) => m.slug)).catch(() => ({}));
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.TURNSTILE_SITE_KEY || "";

  const faqItems = [
    {
      q: 'How many models can I test at once in the PromptBill playground?',
      a: `You can select up to 4 of the ${activeModels.length} currently active models in the PromptBill catalog (of ${included.length} models across all lifecycle statuses) and run the same system and user prompts against all of them in one session.`,
    },
    {
      q: 'Do I need an API key to use the LLM playground?',
      a: 'No account or API key is required to start. Responses run as live provider calls on PromptBill inference keys, and an optional “Use My Key” drawer lets you run paid models on your own OpenRouter quota.',
    },
    {
      q: 'How are latency, tokens, and cost calculated in the playground?',
      a: 'Latency is measured end-to-end for each live response. Token counts come from the provider usage data when available. Cost multiplies input and output tokens by the selected model’s catalog rates per 1M tokens, and the scale preview multiplies the per-request cost to 10K, 100K, or 1M requests.',
    },
    {
      q: 'Do follow-up messages stay separate for each model?',
      a: 'Yes. Each model keeps its own conversation thread. A follow-up is sent with only that model’s previous user and assistant turns, so answers are never mixed across models.',
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${PAGE_URL}#webpage`,
        url: PAGE_URL,
        name: PAGE_TITLE,
        description: PAGE_DESC,
        dateModified: syncDateIso,
        inLanguage: 'en-US',
        isPartOf: { '@id': 'https://promptbill.online/#website' },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://promptbill.online' },
            { '@type': 'ListItem', position: 2, name: 'LLM Playground', item: PAGE_URL },
          ],
        },
      },
      {
        '@type': 'WebApplication',
        '@id': `${PAGE_URL}#webapp`,
        name: 'PromptBill LLM Playground',
        url: PAGE_URL,
        applicationCategory: 'DeveloperApplication',
        applicationSubCategory: 'AI Model Testing',
        operatingSystem: 'Web',
        browserRequirements: 'Requires JavaScript',
        dateModified: syncDateIso,
        description: PAGE_DESC,
        publisher: { '@id': 'https://promptbill.online/#organization' },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
        featureList: [
          `Compare up to 4 of ${activeModels.length} active catalog models side by side`,
          'Per-model multi-turn threads with isolated conversation context',
          'Live latency, token counts, and per-request cost from catalog $/1M rates',
          'Scale previews at 1, 10K, 100K, and 1M requests',
          'Community upvotes shared with the leaderboard and model pages',
        ],
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${PAGE_URL}#software`,
        name: 'PromptBill LLM Playground',
        url: PAGE_URL,
        applicationCategory: 'DeveloperApplication',
        applicationSubCategory: 'AI Model Testing Tool',
        operatingSystem: 'Web',
        dateModified: syncDateIso,
        description: PAGE_DESC,
        publisher: { '@id': 'https://promptbill.online/#organization' },
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
        featureList: [
          'Live side-by-side model responses with measured latency',
          'Exact per-request and scaled request-volume cost estimates',
          'Browse the full catalog grouped by provider, speed, and price tier',
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };

  return (
    <SiteShell currentPath="/playground" hidePageHeader>
      <JsonLd data={jsonLd} />
      <div className="studio">
        <header className="studio-title">
          <SquareTerminal size={25} aria-hidden="true"/>
          <div>
            <h1 data-hero-heading="true">Playground</h1>
            <p data-summary="true">Send one prompt to up to four models. Compare answers, latency and cost.</p>
          </div>
        </header>
        <div>
          <Suspense fallback={<p role="status" className="min-h-72 py-6">Loading models…</p>}>
            <QuerySelection initialEntries={initialEntries} initialVotes={initialVotes} headingId="playground-page-heading" showHeader={false} turnstileSiteKey={turnstileSiteKey} />
          </Suspense>
        </div>

        <section aria-labelledby="playground-data-use-heading" className="mx-auto w-full max-w-3xl rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 text-xs sm:text-sm text-slate-700 space-y-1.5">
          <h2 id="playground-data-use-heading" className="font-bold text-slate-900">
            Data Processing &amp; Acceptable Use
          </h2>
          <p className="leading-relaxed">
            Prompts and per-model conversation turns are forwarded to Google Gemini or OpenRouter only when you submit a run. Responses stay private to your browser session and are never published or indexed. Do not enter sensitive personal information, credentials, or unlawful material. Free-quota runs use Cloudflare Turnstile and a 1-hour hashed-IP rate limit (15 runs/hour). Review our{' '}
            <a href="/privacy-policy" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
              Privacy Policy
            </a>{' '}
            and{' '}
            <a href="/terms" className="font-semibold text-emerald-800 underline hover:text-emerald-950">
              Terms of Use
            </a>
            .
          </p>
        </section>

        <section aria-labelledby="playground-faq-heading" className="mx-auto w-full max-w-3xl border-t border-slate-200 pt-6">
          <h2 id="playground-faq-heading" className="text-center text-lg font-extrabold tracking-tight text-slate-950">
            Frequently asked questions
          </h2>
          <div className="mt-4 divide-y divide-slate-200">
            {faqItems.map((item) => (
              <details key={item.q} className="py-3">
                <summary className="cursor-pointer text-sm font-semibold text-slate-950">{item.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
