import type { Metadata } from 'next';
import Link from 'next/link';
import { getIncludedCatalogModels, type CatalogModel } from '@/lib/catalog';
import { clampMetaDescription } from '@/lib/seo';
import { getRegistryFreshnessSummary } from '@/lib/freshness';
import type { CatalogIndexEntry } from '@/lib/catalogClient';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';
import { LazyLLMPlayground as LLMPlayground } from '@/components/LazyLLMPlayground';
import { getVoteCounts } from '@/lib/votesServer';

const PAGE_URL = 'https://promptbill.online/playground';
const PAGE_TITLE = 'LLM Playground — Test & Compare Models Side by Side';
const PAGE_DESC = clampMetaDescription(
  'Run one prompt across up to 4 LLMs at once and compare latency, token usage, and cost per request using real per-1M catalog pricing. No API key required.'
);
const OG_DESC =
  'Compare up to 4 LLMs side by side: streamed responses with latency, token counts, and exact cost from catalog rates.';
const OG_IMAGE = 'https://promptbill.online/api/og/race?view=playground';

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: PAGE_TITLE,
    description: OG_DESC,
    url: PAGE_URL,
    siteName: 'PromptBill',
    type: 'website',
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: PAGE_TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    title: PAGE_TITLE,
    description: OG_DESC,
    images: [OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
    'max-video-preview': -1,
  },
};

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
  };
}

export default async function PlaygroundPage() {
  const included = getIncludedCatalogModels();
  const initialEntries = included.map(toIndexEntry);
  const freshness = getRegistryFreshnessSummary();
  const syncDateIso = freshness.latestVerifiedDate
    ? freshness.latestVerifiedDate.slice(0, 10)
    : '2026-12-10';
  const initialVotes = await getVoteCounts(included.map((m) => m.slug)).catch(() => ({}));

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
          `Compare up to 4 of ${included.length} catalog models side by side`,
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
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How many models can I test at once in the PromptBill playground?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: `You can select up to 4 models from the ${included.length}-model PromptBill catalog and run the same system and user prompts against all of them in one session.`,
            },
          },
          {
            '@type': 'Question',
            name: 'Do I need an API key to use the LLM playground?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'No account or API key is required to start. Responses run as live provider calls on PromptBill inference keys, and an optional “Use My Key” drawer lets you run paid models on your own OpenRouter quota.',
            },
          },
          {
            '@type': 'Question',
            name: 'How are latency, tokens, and cost calculated in the playground?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Latency is measured end-to-end for each live response. Token counts come from the provider usage data when available. Cost multiplies input and output tokens by the selected model’s catalog rates per 1M tokens, and the scale preview multiplies the per-request cost to 10K, 100K, or 1M requests.',
            },
          },
          {
            '@type': 'Question',
            name: 'Do follow-up messages stay separate for each model?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Yes. Each model keeps its own conversation thread. A follow-up is sent with only that model’s previous user and assistant turns, so answers are never mixed across models.',
            },
          },
        ],
      },
    ],
  };

  return (
    <SiteShell currentPath="/playground" hidePageHeader>
      <JsonLd data={jsonLd} />
      <div className="space-y-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <Link href="/" className="inline-flex min-h-[40px] items-center rounded hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="inline-flex min-h-[40px] items-center font-semibold text-slate-950">
            LLM Playground
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex min-h-[40px] items-center">{included.length} models available</span>
        </nav>

        <div className="max-w-3xl">
          <h1 className="text-[26px] font-extrabold tracking-tight text-slate-950 sm:text-[32px]">
            LLM Playground — test &amp; compare models side by side
          </h1>
          <p data-summary="true" className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
            Run the same prompt across up to 4 models from the {included.length}-model PromptBill
            catalog and compare streamed responses with latency, token usage, and exact per-request
            cost from real per-1M pricing. Conversations continue across follow-up turns — no API
            key required.
          </p>
        </div>

        <LLMPlayground initialEntries={initialEntries} initialVotes={initialVotes} headingId="playground-page-heading" />

        <section aria-label="Playground details" className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-relaxed text-slate-700 sm:p-6 md:grid-cols-3">
          <div>
            <h2 className="font-bold text-slate-950">One prompt, four models</h2>
            <p className="mt-1 text-xs sm:text-sm">
              Pick any combination — frontier reasoning models, fast flash tiers, or open-weight
              options — and send identical system and user prompts to each. Differences in latency,
              verbosity, and cost show up immediately.
            </p>
          </div>
          <div>
            <h2 className="font-bold text-slate-950">Separate threads per model</h2>
            <p className="mt-1 text-xs sm:text-sm">
              After the first replies, send follow-ups such as “now optimize that for latency” or
              “compare cost at 1M requests”. Each model answers in context of its own conversation
              only — answers are never mixed across models.
            </p>
          </div>
          <div>
            <h2 className="font-bold text-slate-950">Priced from the catalog</h2>
            <p className="mt-1 text-xs sm:text-sm">
              Every cost figure uses the same USD per 1M input/output rates as the{' '}
              <Link href="/pricing" className="font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950">
                pricing table
              </Link>{' '}
              and{' '}
              <Link href="/leaderboard" className="font-bold text-emerald-900 underline underline-offset-4 hover:text-emerald-950">
                leaderboard
              </Link>
              , so playground numbers reconcile with production estimates.
            </p>
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
