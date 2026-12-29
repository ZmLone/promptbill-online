// Offline comparison of source fields against the requirements. No network or public output.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const models = JSON.parse(readFileSync('src/data/models.json', 'utf8'));
const target = process.argv[2];
const profiles = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], 'utf8')) : {};
const hasUrl = url => typeof url === 'string' && url.startsWith('https://');
const unique = xs => new Set(xs).size;
assert.equal(unique(models.map(m => m.slug)), models.length);
if (process.argv[3]) assert.deepEqual(Object.keys(profiles).sort(),models.map(m => m.slug).sort());
const rows = models.map(m => {
  const p = profiles[m.slug] ?? {};
  const h = m.priceHistory ?? [];
  const ep = m.hostingEndpoints ?? [];
  const router = p.router;
  const direct = p.direct;
  const tests = p.evaluations ?? [];
  const routes = p.routes ?? [];
  const row = {
    slug: m.slug, modality: m.modality,
    sourceReleaseDate: !!m.releaseDate,
    sourceHasOutputLimit: m.modality === 'text' && m.maxOutputTokens > 0,
    sourceHasScopedHostId: ep.some(e => e.modelId && e.modelId !== m.slug && hasUrl(e.sourceUrl)),
    sourceNamedTest: !!m.subBenchmarks && Object.keys(m.subBenchmarks).length > 0,
    sourceDatedLifecycle: !!m.lifecycleProvenance?.lastVerified && hasUrl(m.lifecycleProvenance.sourceUrl),
    sourceHasMultipleDates: unique(h.map(x => x.date)) > 1,
    sourceHasMixedHosts: unique(h.map(x => x.host)) > 1,
    sourceHasHistoryCitations: h.length > 0 && h.every(x=>hasUrl(x.sourceUrl)),
    sourceHasUnitRates: !!m.structuredRates?.length,
    sourceHasMeasuredPerformance: m.speedProvenance?.status === 'Verified' && hasUrl(m.speedProvenance?.sourceUrl) && !!m.speedProvenance.conditions,
    routeRevisionConflict: !!p.routeReview,
    decisionRate: !!p.decisionRate,
    startingPricesOnly: !!p.priceFloors,
    routeWarnings: routes.some(r=>r.review?.length),
    gatewayListing: !!p.gateway,
    inactiveRoute: !!p.inactiveRoute,
    identityConflict: !!p.identityReview,
    hostRateDifference: !!p.routerDifferences?.length,
    redirect: !!p.redirect,
    earliestShutdown: !!p.earliestShutdown,
    routerIdentity: !!router?.id,
    directionalIO: !!(p.gateway?.modalities?.input?.length && p.gateway?.modalities?.output?.length) || !!(router?.inputs?.length && router?.outputs?.length) || !!(direct?.inputs?.length && direct?.outputs?.length),
    routerParameters: !!router?.parameters?.length,
    routerReasoningOptions: !!router?.reasoning?.supported_efforts?.length,
    routerBands: !!router?.tariff?.overrides?.length,
    routerBatchListing: !!router?.batch,
    routerHostBreakdown: routes.length > 0,
    routerUptimeSnapshot: routes.some(r=>r.uptimePercent?.day != null),
    sourceScopedOutput: !!direct?.outputLimit || !!router?.routerOutputLimit,
    firstPartySpec: !!direct?.apiId && hasUrl(direct.url),
    releaseEvent: !!p.release?.date,
    datedShutdown: !!p.shutdown?.date,
    directQuote: !!direct?.quote,
    datedVendorTests: tests.length > 0,
    mediaOffer: !!p.unitOffers?.length,
    comparableHistory: !!p.histories?.some(s=>s.points.length>=2),
    performanceChart: !!p.performanceSeries?.length,
    licenseEvidence: hasUrl(p.license?.url),
    example: !!direct?.example,
    rateLimits: !!direct?.usageTiers?.length
  };
  const tasks = [];
  if(row.routeRevisionConflict) tasks.push('resolve_route_version');
  if(row.routeWarnings) tasks.push('review_endpoint_conflicts');
  if(row.startingPricesOnly) tasks.push('verify_resolution_formula');
  if (row.identityConflict) tasks.push('resolve_shared_route');
  if (row.hostRateDifference) tasks.push('reconcile_router_rate');
  if (row.inactiveRoute) tasks.push('suppress_inactive_host');
  if (!row.firstPartySpec) tasks.push('resolve_direct_id_or_gateway_scope');
  if (!row.directionalIO) tasks.push('verify_io');
  if (!row.releaseEvent) tasks.push('source_release');
  if (!row.licenseEvidence) tasks.push('source_license');
  if (!row.comparableHistory) tasks.push('collect_history');
  if (m.modality === 'text') {
    if (!row.sourceScopedOutput) tasks.push('verify_output_limit');
    if (!row.directQuote && !row.decisionRate) tasks.push('verify_text_tariff');
    if (!row.datedVendorTests) tasks.push('collect_named_tests');
    if (!row.performanceChart) tasks.push('measure_speed_and_latency');
  } else if (!row.mediaOffer) tasks.push('review_native_units');
  if (!row.example) tasks.push('validate_example');
  if (!row.rateLimits) tasks.push('check_account_tiers');
  if (m.lifecycleStatus==='Deprecated' && !row.datedShutdown) tasks.push('check_shutdown_schedule');
  return {...row, tasks:tasks.join('|')};
});
const columns = Object.keys(rows[0]);
const totals = Object.fromEntries(columns.filter(k=>typeof rows[0][k]==='boolean')
  .map(k=>[k,rows.filter(r=>r[k]).length]));
console.log({records:rows.length,...totals});
if(target) {
  const csv = v => '"' + String(v).replaceAll('"','""') + '"';
  writeFileSync(target, [columns.join(','),...rows.map(row=>columns.map(k=>csv(row[k])).join(','))].join('\n')+'\n');
}
