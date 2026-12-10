import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/SiteShell';
import {
  EDITORIAL_AUTHOR_NAME,
  formatNewsDate,
  formatUsdPer1M,
  getAllNewsArticles,
  type NewsCategory,
} from '@/lib/news';
import { clampMetaDescription } from '@/lib/seo';
import { ShareBar } from '@/components/news/ShareBar';
import { JsonLd } from '@/components/JsonLd';

const SITE_URL = 'https://promptbill.online';
const PAGE_TITLE = 'LLM API Pricing News & Price Drops';
const FULL_TITLE = `${PAGE_TITLE} | PromptBill`;
const PAGE_DESC = clampMetaDescription(
  'Track verified LLM API price drops, new model launches, benchmark updates, and inference endpoint rate changes per 1M tokens (USD).'
);

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  keywords: [
    'LLM API pricing news',
    'AI token price drop',
    'new LLM models API cost',
    'OpenRouter pricing updates',
    'inference endpoint pricing',
  ],
  alternates: {
    canonical: `${SITE_URL}/news`,
  },
  openGraph: {
    title: FULL_TITLE,
    description: PAGE_DESC,
    url: `${SITE_URL}/news`,
    siteName: 'PromptBill',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: FULL_TITLE,
    description: PAGE_DESC,
  },
  robots: {
    index: true,
    follow: true,
    'max-snippet': -1,
    'max-image-preview': 'large',
  },
};

function categoryBadgeStyle(category: NewsCategory): string {
  switch (category) {
    case 'Price Drop':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'New Model':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Benchmark Shift':
      return 'bg-violet-50 text-violet-800 border-violet-200';
    case 'Deprecation':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-900 border-amber-200';
  }
}

export default function NewsIndexPage() {
  const articles = getAllNewsArticles();
  const latestArticleDate =
    articles[0]?.updatedAt || articles[0]?.publishedAt || new Date().toISOString();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${SITE_URL}/news#collection`,
        name: FULL_TITLE,
        description: PAGE_DESC,
        url: `${SITE_URL}/news`,
        dateModified: latestArticleDate,
        inLanguage: 'en-US',
        speakable: {
          '@type': 'SpeakableSpecification',
          cssSelector: ['[data-geo-summary="true"]'],
        },
        isPartOf: { '@id': `${SITE_URL}/#website` },
        publisher: { '@id': `${SITE_URL}/#organization` },
        mainEntity: { '@id': `${SITE_URL}/news#itemlist` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'News', item: `${SITE_URL}/news` },
        ],
      },
      {
        '@type': 'ItemList',
        '@id': `${SITE_URL}/news#itemlist`,
        name: 'PromptBill LLM API Pricing & Release Updates',
        numberOfItems: articles.length,
        itemListElement: articles.map((article, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: `${SITE_URL}/news/${article.slug}`,
          name: article.title,
        })),
      },
    ],
  };

  return (
    <SiteShell hidePageHeader>
      <div className="mx-auto max-w-5xl py-4 sm:py-6">
        <JsonLd data={jsonLd} />

        <nav aria-label="Breadcrumb" className="mb-6 text-xs text-slate-500 flex items-center gap-2">
          <Link href="/" className="hover:text-slate-900 transition-colors">
            Home
          </Link>
          <span>/</span>
          <span className="font-medium text-slate-900">News</span>
        </nav>

        <header className="max-w-3xl space-y-3 mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700">
            API Rate &amp; Release Wire · {EDITORIAL_AUTHOR_NAME}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950">
            LLM API Pricing &amp; Endpoint News
          </h1>
          <p data-geo-summary="true" className="text-base text-slate-600 leading-relaxed">
            Verified per-1M token rate changes (USD), new model rollouts, monthly cost benchmarks, and
            inference endpoint updates tracked by {EDITORIAL_AUTHOR_NAME}.
          </p>
        </header>

        {articles.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">No news updates published yet.</p>
            <Link
              href="/models"
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Browse Live Model Catalog
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {articles.map((article) => {
              const articleUrl = `${SITE_URL}/news/${article.slug}`;
              const authorLabel =
                !article.authorName || /zeeshan|mushtaq|lone/i.test(article.authorName)
                  ? EDITORIAL_AUTHOR_NAME
                  : article.authorName;

              return (
                <article
                  key={article.slug}
                  className="group rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-xs transition-all hover:border-slate-300 hover:shadow-md"
                >
                  <div className="flex flex-wrap items-center gap-2.5 text-xs mb-3">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold ${categoryBadgeStyle(
                        article.category
                      )}`}
                    >
                      {article.category}
                    </span>
                    {article.featured ? (
                      <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Featured
                      </span>
                    ) : null}
                    <time dateTime={article.publishedAt} className="text-slate-500 font-medium">
                      {formatNewsDate(article.publishedAt)}
                    </time>
                    <span className="text-slate-400">· {authorLabel}</span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 group-hover:text-slate-700 transition-colors">
                    <Link href={`/news/${article.slug}`}>{article.title}</Link>
                  </h2>

                  <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
                    {article.summary}
                  </p>

                  {article.keyTakeaways.length > 0 ? (
                    <ul className="mt-4 space-y-1.5 text-xs sm:text-sm text-slate-700 list-disc pl-5">
                      {article.keyTakeaways.slice(0, 3).map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  ) : null}

                  {article.priceDeltas.length > 0 ? (
                    <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/70">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-100/80 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                          <tr>
                            <th className="px-3.5 py-2.5">Model</th>
                            <th className="px-3.5 py-2.5">Endpoint</th>
                            <th className="px-3.5 py-2.5">Input / 1M</th>
                            <th className="px-3.5 py-2.5">Output / 1M</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 bg-white font-mono">
                          {article.priceDeltas.map((delta, i) => (
                            <tr key={`${delta.modelSlug}-${i}`}>
                              <td className="px-3.5 py-2.5 font-sans font-semibold text-slate-900">
                                <Link
                                  href={`/models/${delta.modelSlug}`}
                                  className="hover:underline"
                                >
                                  {delta.modelName}
                                </Link>
                              </td>
                              <td className="px-3.5 py-2.5 font-sans text-slate-600">
                                {delta.endpointHost || delta.provider}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-900">
                                {delta.oldInputPer1M != null ? (
                                  <span className="text-slate-400 line-through mr-1.5">
                                    {formatUsdPer1M(delta.oldInputPer1M)}
                                  </span>
                                ) : null}
                                <span className="font-semibold">
                                  {formatUsdPer1M(delta.newInputPer1M)}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-900">
                                {delta.oldOutputPer1M != null ? (
                                  <span className="text-slate-400 line-through mr-1.5">
                                    {formatUsdPer1M(delta.oldOutputPer1M)}
                                  </span>
                                ) : null}
                                <span className="font-semibold">
                                  {formatUsdPer1M(delta.newOutputPer1M)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <ShareBar
                      url={articleUrl}
                      title={article.title}
                      summary={article.summary}
                      compact
                    />

                    <Link
                      href={`/news/${article.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900 hover:text-slate-600"
                    >
                      Read {article.title.split(':')[0]} breakdown →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </SiteShell>
  );
}
