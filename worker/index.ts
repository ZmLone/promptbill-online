import { NextRequest } from 'next/dist/server/web/spec-extension/request';
import type { ExecutionContext } from '@cloudflare/workers-types';
import alertEvidence from '../public/data/worker-alerts.json';
import { emailAlertRequest, scheduledAlertEmail, type AlertEmailEnv } from './alertEmail';
import { scheduledAlertWebhook, type AlertWebhookEnv } from './alertWebhook';
import { getActivelyTrackedCatalogModels } from './catalog';
import type { TimelineEvent } from '../src/lib/updateTimeline';
import type { AlertEvidence, ObservedAlternativeChange, ObservedPriceChange } from '../src/lib/workspaceAlerts';

type Env = AlertEmailEnv & AlertWebhookEnv & { ASSETS: { fetch(request: Request): Promise<Response> } };
const reviewedAlertEvidence: AlertEvidence = {
  events: alertEvidence.events as TimelineEvent[],
  deprecatedSlugs: new Set(alertEvidence.deprecatedSlugs),
  priceChanges: alertEvidence.priceChanges as ObservedPriceChange[],
  successorChanges: alertEvidence.successorChanges as ObservedAlternativeChange[],
};
const emailModels = new Set(getActivelyTrackedCatalogModels().map(model => model.slug));
const successorEmailModels = new Set(alertEvidence.successorAlertSlugs);
const emailPaths = new Set(['/api/alert-email', '/api/alert-email/confirm', '/api/alert-email/manage']);

type Handler = (request: NextRequest) => Response | Promise<Response>;
const routes: Record<string, () => Promise<{ GET?: Handler; POST?: Handler }>> = {
  '/api/admin/registry': () => import('./registry'),
  '/api/admin/chunk-merge': () => import('../src/app/_api/admin/chunk-merge/route'),
  '/api/admin/clean-name': () => import('../src/app/_api/admin/clean-name/route'),
  '/api/admin/dedupe': () => import('../src/app/_api/admin/dedupe/route'),
  '/api/admin/login': () => import('../src/app/_api/admin/login/route'),
  '/api/admin/logout': () => import('../src/app/_api/admin/logout/route'),
  '/api/admin/publish': () => import('../src/app/_api/admin/publish/route'),
  '/api/contact': () => import('../src/app/_api/contact/route'),
  '/api/cron/sync-openrouter-prices': () => import('../src/app/_api/cron/sync-openrouter-prices/route'),
  '/api/health': () => import('../src/app/_api/health/route'),
  '/api/indexnow': () => import('../src/app/_api/indexnow/route'),
  '/api/playground': () => import('../src/app/_api/playground/route'),
  '/api/pricing-history': () => import('../src/app/_api/pricing-history/route'),
  '/api/sync-openrouter-history': () => import('../src/app/_api/sync-openrouter-history/route'),
  '/api/votes': () => import('../src/app/_api/votes/route'),
};

const worker = {
  async scheduled(_event: unknown, env: Env) {
    const now = new Date();
    const results = await Promise.allSettled([
      scheduledAlertEmail(env, reviewedAlertEvidence, now),
      scheduledAlertWebhook(env, reviewedAlertEvidence, now),
    ]);
    if (results.some(result => result.status === 'rejected')) throw new Error('Scheduled alert processing failed');
  },
  async fetch(request: Request, env: Env, context: ExecutionContext) {
    const path = new URL(request.url).pathname.replace(/\/$/, '');
    if (emailPaths.has(path)) {
      return emailAlertRequest(request, env,
        (slug, category) => (category === 'successor' ? successorEmailModels : emailModels).has(slug), undefined, undefined,
        task => context.waitUntil(task));
    }
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    // Use a static fallback for legacy share links without running image generation.
    if (path === '/api/og/race') {
      return env.ASSETS.fetch(new Request(new URL('/icon-512.png', request.url)));
    }
    const load = routes[path];
    if (!load) return Response.json({ error: 'Unknown endpoint' }, { status: 404 });
    const route = await load();
    const handler = request.method === 'GET' ? route.GET : request.method === 'POST' ? route.POST : undefined;
    if (!handler) return new Response(null, { status: 405 });
    return handler(new NextRequest(request));
  },
};

export default worker;
