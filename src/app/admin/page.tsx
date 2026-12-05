import React from 'react';
import type { Metadata } from 'next';
import modelsJson from '../../data/models.json';
import pendingJson from '../../data/pending-registry.json';
import pendingModelsJson from '../../data/pending-models.json';
import presetsJson from '../../data/presets.json';
import dealsJson from '../../data/deals.json';
import newsJson from '../../data/news.json';
import priceChangelogJson from '../../data/priceChangelog.json';
import releasesJson from '../../data/releases.json';
import leaderboardJson from '../../data/leaderboard.json';
import featuredComparePairsJson from '../../data/featured-compare-pairs.json';
import blogJson from '../../data/blog.json';
import { SiteShell } from '../../components/SiteShell';
import { AdminRegistryClient, type PendingQueuePayload } from '../../components/AdminRegistryClient';
import type { AdminSiteData } from '../../components/admin/AdminSiteDataEditor';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Registry Approval Admin · PromptBill',
  description: 'Review and approve staged LLM models, pricing updates, and benchmark changes.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function AdminRegistryPage() {
  const initialModels = Array.isArray(modelsJson) ? modelsJson : [];
  const rawPending = pendingJson as unknown as
    | PendingQueuePayload
    | PendingQueuePayload['items']
    | null;

  const initialPending: PendingQueuePayload = Array.isArray(rawPending)
    ? { updatedAt: null, items: rawPending }
    : rawPending && Array.isArray(rawPending.items)
    ? {
        updatedAt: typeof rawPending.updatedAt === 'string' ? rawPending.updatedAt : null,
        items: rawPending.items,
      }
    : { updatedAt: null, items: [] };
  const initialSiteData: AdminSiteData = {
    'pending-models.json': pendingModelsJson,
    'presets.json': presetsJson,
    'deals.json': dealsJson,
    'news.json': newsJson,
    'priceChangelog.json': priceChangelogJson,
    'releases.json': releasesJson,
    'leaderboard.json': leaderboardJson,
    'featured-compare-pairs.json': featuredComparePairsJson,
    'blog.json': blogJson,
  };

  return (
    <SiteShell
      title="PromptBill Admin — Approve Models, Prices & Benchmarks"
      subtitle="Review GitHub-staged updates, edit scores/prices if needed, and publish to promptbill.online"
    >
      <AdminRegistryClient
        initialModels={initialModels}
        initialPending={initialPending}
        initialSiteData={initialSiteData}
      />
    </SiteShell>
  );
}
