import React from 'react';
import { ImageResponse } from 'next/og';
import {
  getModelBySlug,
  getActivelyTrackedCatalogModels,
  getIncludedCatalogModels,
  getIncludedModelBySlug,
} from '@/lib/catalog';

export const runtime = 'nodejs';

const RACE_TOKENS = 240;
const RACE_INPUT_TOKENS = 3000;

interface OgModelLike {
  name?: string;
  provider?: string;
  isNonGenerative?: boolean;
  latencyMs?: number | null;
  tokPerSec?: number | null;
  inputPer1M?: number | null;
  outputPer1M?: number | null;
  hostingEndpoints?: Array<{ latencyMs?: number | null; tokPerSec?: number | null }> | null;
}

function getSimSummary(model: OgModelLike | null | undefined) {
  const isNonGen = Boolean(model?.isNonGenerative);
  const rawTtft = model?.hostingEndpoints?.[0]?.latencyMs ?? model?.latencyMs ?? null;
  const ttftMs =
    typeof rawTtft === 'number' && Number.isFinite(rawTtft) && rawTtft > 0 ? Math.round(rawTtft) : null;

  const rawTokSec = isNonGen ? null : (model?.tokPerSec ?? model?.hostingEndpoints?.[0]?.tokPerSec ?? null);
  const tokSec =
    typeof rawTokSec === 'number' && Number.isFinite(rawTokSec) && rawTokSec > 0 ? Math.round(rawTokSec) : null;

  const inRate = Number(model?.inputPer1M ?? 0);
  const outRate = Number(model?.outputPer1M ?? 0);

  const totalSec =
    tokSec !== null
      ? (ttftMs ?? 0) / 1000 + RACE_TOKENS / tokSec
      : ttftMs !== null
      ? ttftMs / 1000
      : null;

  const costUsd =
    (RACE_INPUT_TOKENS / 1_000_000) * inRate +
    ((isNonGen ? 0 : RACE_TOKENS) / 1_000_000) * outRate;

  return {
    name: String(model?.name ?? 'Model'),
    provider: String(model?.provider ?? 'Provider'),
    isNonGen,
    ttftMs,
    tokSec,
    totalSec,
    costUsd,
  };
}

type OgView = 'home' | 'leaderboard' | 'models';

function fmtUsd(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? `$${value.toFixed(2)}` : 'N/A';
}

function CtaPill({ label }: { label: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        backgroundColor: '#0f172a',
        color: '#ffffff',
        fontSize: '17px',
        fontWeight: 700,
        padding: '12px 24px',
        borderRadius: '999px',
        letterSpacing: '0.01em',
      }}
    >
      {label}
    </div>
  );
}

function OgShell({
  badge,
  tagline,
  title,
  subtitle,
  footerUrl,
  ctaLabel,
  children,
}: {
  badge: string;
  tagline: string;
  title: string;
  subtitle: string;
  footerUrl: string;
  ctaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        width: '1200px',
        height: '630px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#fffbf5',
        padding: '44px 52px',
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              display: 'flex',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 700,
              padding: '6px 14px',
              borderRadius: '999px',
              letterSpacing: '0.04em',
            }}
          >
            PROMPTBILL.ONLINE
          </div>
          <div
            style={{
              display: 'flex',
              backgroundColor: '#fef3c7',
              color: '#78350f',
              fontSize: '15px',
              fontWeight: 700,
              padding: '6px 14px',
              borderRadius: '999px',
              border: '1px solid #fcd34d',
            }}
          >
            {badge}
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: '16px', color: '#64748b', fontWeight: 600 }}>
          {tagline}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
        <div style={{ display: 'flex', fontSize: '42px', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
          {title}
        </div>
        <div style={{ display: 'flex', fontSize: '20px', color: '#475569' }}>{subtitle}</div>
      </div>
      {children}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ display: 'flex', fontSize: '15px', color: '#64748b', fontWeight: 600 }}>
            Verified API Pricing, Latency &amp; Token Cost Directory
          </span>
          <span style={{ display: 'flex', fontSize: '15px', color: '#64748b', fontWeight: 600 }}>
            {footerUrl}
          </span>
        </div>
        <CtaPill label={ctaLabel} />
      </div>
    </div>
  );
}


export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const modelSlug = searchParams.get('model') || 'liquid-d1-3-ultra';
  const rivalParam = searchParams.get('rival') || '';
  const viewParam = searchParams.get('view');
  // ?model=/?rival= (1v1 race) wins over ?view= so model/compare pages keep
  // their head-to-head cards; only a bare ?view= gets a tailored layout.
  const view: OgView | null =
    !searchParams.get('model') && !searchParams.get('rival') &&
    (viewParam === 'home' || viewParam === 'leaderboard' || viewParam === 'models')
      ? viewParam
      : null;

  if (view) {
    const activeModels = getIncludedCatalogModels();
    const providerCount = new Set(activeModels.map((m) => m.providerSlug || m.provider)).size;

    if (view === 'home') {
      const topScore = [...activeModels]
        .filter((m) => typeof m.score === 'number')
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
      const cheapest = [...activeModels]
        .filter((m) => typeof m.outputPer1M === 'number' && m.outputPer1M > 0)
        .sort((a, b) => (a.outputPer1M ?? Infinity) - (b.outputPer1M ?? Infinity))[0];
      const fastest = [...activeModels]
        .filter((m) => typeof m.tokPerSec === 'number' && m.tokPerSec > 0)
        .sort((a, b) => (b.tokPerSec ?? 0) - (a.tokPerSec ?? 0))[0];
      const highlights = [
        { label: 'TOP BENCHMARK', value: topScore ? `${topScore.score} — ${topScore.name}` : 'N/A', sub: topScore?.provider ?? '' },
        { label: 'CHEAPEST OUTPUT', value: cheapest ? `${fmtUsd(cheapest.outputPer1M)}/1M` : 'N/A', sub: cheapest?.name ?? '' },
        { label: 'FASTEST THROUGHPUT', value: fastest ? `~${fastest.tokPerSec} tok/s` : 'N/A', sub: fastest?.name ?? '' },
      ];
      return new ImageResponse(
        <OgShell
          badge="LLM API PRICING & TOKEN CALCULATOR"
          tagline={`${activeModels.length} models · ${providerCount} providers`}
          title="LLM API Pricing & Token Calculator"
          subtitle="Verified USD/1M rates, 30-day cost estimates & benchmarks"
          footerUrl="promptbill.online"
          ctaLabel="Calculate API Costs →"
        >
          <div style={{ display: 'flex', gap: '24px', marginTop: '18px', marginBottom: '12px' }}>
            {highlights.map((h) => (
              <div
                key={h.label}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  backgroundColor: '#ffffff',
                  borderRadius: '20px',
                  padding: '26px 28px',
                  border: '1.5px solid #e2e8f0',
                }}
              >
                <span style={{ display: 'flex', fontSize: '14px', fontWeight: 700, color: '#64748b', letterSpacing: '0.06em' }}>
                  {h.label}
                </span>
                <span style={{ display: 'flex', fontSize: '27px', fontWeight: 800, color: '#0f172a', marginTop: '10px' }}>
                  {h.value}
                </span>
                <span style={{ display: 'flex', fontSize: '15px', color: '#047857', fontWeight: 600, marginTop: '6px' }}>
                  {h.sub}
                </span>
              </div>
            ))}
          </div>
        </OgShell>,
        { width: 1200, height: 630 }
      );
    }

    if (view === 'leaderboard') {
      const leaders = [...activeModels]
        .filter((m) => typeof m.score === 'number')
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .slice(0, 5);
      return new ImageResponse(
        <OgShell
          badge="LLM LEADERBOARD 2026"
          tagline="Benchmarks · Pricing · Speed"
          title="LLM Leaderboard 2026"
          subtitle="Ranked by composite score, Score/$ value & throughput"
          footerUrl="promptbill.online/leaderboard"
          ctaLabel="View Full Rankings →"
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              padding: '10px 28px',
              border: '1.5px solid #e2e8f0',
              marginTop: '18px',
              marginBottom: '12px',
            }}
          >
            {leaders.map((m, i) => (
              <div
                key={m.slug}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '11px 0',
                  borderTop: i === 0 ? 'none' : '1px solid #f1f5f9',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <span style={{ display: 'flex', fontSize: '18px', fontWeight: 800, color: '#059669', minWidth: '34px' }}>
                    #{i + 1}
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ display: 'flex', fontSize: '20px', fontWeight: 800, color: '#0f172a' }}>{m.name}</span>
                    <span style={{ display: 'flex', fontSize: '14px', color: '#64748b', marginTop: '2px' }}>
                      {m.provider} · {fmtUsd(m.inputPer1M)}/{fmtUsd(m.outputPer1M)} per 1M
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                  {typeof m.tokPerSec === 'number' ? (
                    <span style={{ display: 'flex', fontSize: '15px', color: '#64748b', fontWeight: 600 }}>~{m.tokPerSec} tok/s</span>
                  ) : null}
                  <span style={{ display: 'flex', fontSize: '21px', fontWeight: 800, color: '#0f172a' }}>{m.score}</span>
                </div>
              </div>
            ))}
          </div>
        </OgShell>,
        { width: 1200, height: 630 }
      );
    }


    // view === 'models'
    const cheapestModels = [...activeModels]
      .filter((m) => typeof m.outputPer1M === 'number' && m.outputPer1M > 0)
      .sort((a, b) => (a.outputPer1M ?? Infinity) - (b.outputPer1M ?? Infinity))
      .slice(0, 3);
    return new ImageResponse(
      <OgShell
        badge="AI MODELS DIRECTORY"
        tagline={`${activeModels.length} models · ${providerCount} labs & hosts`}
        title={`Browse ${activeModels.length} AI Models`}
        subtitle="Filter by lab, modality, context window & API pricing"
        footerUrl="promptbill.online/models"
        ctaLabel="Browse All Models →"
      >
        <div style={{ display: 'flex', gap: '24px', marginTop: '18px', marginBottom: '12px' }}>
          {cheapestModels.map((m) => (
            <div
              key={m.slug}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                padding: '24px 26px',
                border: '1.5px solid #e2e8f0',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ display: 'flex', fontSize: '14px', fontWeight: 700, color: '#047857', letterSpacing: '0.06em' }}>
                  CHEAPEST OUTPUT
                </span>
                <span style={{ display: 'flex', fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '8px' }}>
                  {m.name}
                </span>
                <span style={{ display: 'flex', fontSize: '15px', color: '#64748b', marginTop: '4px' }}>{m.provider}</span>
              </div>
              <span style={{ display: 'flex', fontSize: '19px', fontWeight: 800, color: '#047857', marginTop: '16px' }}>
                {fmtUsd(m.inputPer1M)} in · {fmtUsd(m.outputPer1M)} out /1M
              </span>
            </div>
          ))}
        </div>
      </OgShell>,
      { width: 1200, height: 630 }
    );

    }

  const includedModels = getActivelyTrackedCatalogModels();
  const generativeModels = includedModels.filter(
    (m) => !m.isNonGenerative && typeof m.tokPerSec === 'number' && m.tokPerSec > 0
  );

  const requestedModel =
    getIncludedModelBySlug(modelSlug) ?? getModelBySlug(modelSlug);
  const primaryModel =
    requestedModel && !requestedModel.isNonGenerative && typeof requestedModel.tokPerSec === 'number' && requestedModel.tokPerSec > 0
      ? requestedModel
      : generativeModels[0] ?? requestedModel ?? includedModels[0];

  const rivalCandidate = rivalParam
    ? getIncludedModelBySlug(rivalParam) ?? getModelBySlug(rivalParam)
    : null;
  const rivalModel =
    (rivalCandidate && !rivalCandidate.isNonGenerative && typeof rivalCandidate.tokPerSec === 'number' && rivalCandidate.tokPerSec > 0
      ? rivalCandidate
      : null) ??
    generativeModels.find((m) => m.slug !== primaryModel?.slug) ??
    includedModels.find((m) => m.slug !== primaryModel?.slug) ??
    primaryModel;

  const left = getSimSummary(primaryModel);
  const right = getSimSummary(rivalModel);
  const maxSec = Math.max(left.totalSec ?? 0, right.totalSec ?? 0, 0.1);

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#fffbf5',
          padding: '44px 52px',
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        }}
      >
        {/* Top Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                display: 'flex',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                fontSize: '15px',
                fontWeight: 700,
                padding: '6px 14px',
                borderRadius: '999px',
                letterSpacing: '0.04em',
              }}
            >
              PROMPTBILL.ONLINE
            </div>
            <div
              style={{
                display: 'flex',
                backgroundColor: '#fef3c7',
                color: '#78350f',
                fontSize: '15px',
                fontWeight: 700,
                padding: '6px 14px',
                borderRadius: '999px',
                border: '1px solid #fcd34d',
              }}
            >
              LIVE TOKEN STREAM RACE · {RACE_TOKENS} TOKENS
            </div>
          </div>

          <div style={{ display: 'flex', fontSize: '16px', color: '#64748b', fontWeight: 600 }}>
            3,000 In + 240 Out Tokens
          </div>
        </div>

        {/* Title */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
          <div style={{ display: 'flex', fontSize: '40px', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
            {left.name} vs. {right.name}
          </div>
          <div style={{ display: 'flex', fontSize: '20px', color: '#475569' }}>
            Verified TTFT + live token generation speed &amp; API cost comparison
          </div>
        </div>

        {/* Two Side-by-Side Cards */}
        <div style={{ display: 'flex', gap: '28px', marginTop: '18px', marginBottom: '12px' }}>
          {[
            { data: left, highlight: true },
            { data: right, highlight: false },
          ].map(({ data, highlight }) => {
            const widthPct =
              data.totalSec !== null
                ? Math.max(12, Math.min(100, Math.round((data.totalSec / maxSec) * 100)))
                : 12;
            const speedText = data.isNonGen
              ? 'Single-pass (non-generative)'
              : data.tokSec !== null
              ? `~${data.tokSec} tok/s`
              : 'Throughput N/A';
            const ttftText = data.ttftMs !== null ? `TTFT ${data.ttftMs}ms · ` : '';

            return (
              <div
                key={data.name}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  backgroundColor: '#ffffff',
                  borderRadius: '20px',
                  padding: '24px 28px',
                  border: highlight ? '2px solid #059669' : '1.5px solid #e2e8f0',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a' }}>
                      {data.name}
                    </span>
                    <span style={{ display: 'flex', fontSize: '15px', color: '#64748b', marginTop: '4px' }}>
                      {ttftText}{speedText}
                    </span>
                  </div>
                  <span
                    style={{
                      backgroundColor: highlight ? '#d1fae5' : '#f1f5f9',
                      color: highlight ? '#065f46' : '#0f172a',
                      fontSize: '13px',
                      fontWeight: 700,
                      padding: '5px 12px',
                      borderRadius: '999px',
                    }}
                  >
                    {highlight ? 'PRIMARY' : 'RIVAL'}
                  </span>
                </div>

                {/* Progress Track */}
                <div
                  style={{
                    width: '100%',
                    height: '12px',
                    backgroundColor: '#f1f5f9',
                    borderRadius: '999px',
                    overflow: 'hidden',
                    marginTop: '20px',
                    display: 'flex',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      width: `${widthPct}%`,
                      height: '100%',
                      backgroundColor: highlight ? '#059669' : '#1e293b',
                      borderRadius: '999px',
                    }}
                  />
                </div>

                {/* Metrics Row */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginTop: '20px',
                    paddingTop: '14px',
                    borderTop: '1px solid #f1f5f9',
                    fontSize: '17px',
                    fontWeight: 700,
                    color: '#0f172a',
                  }}
                >
                  <span style={{ display: 'flex' }}>Time: {data.totalSec !== null ? `${data.totalSec.toFixed(2)}s` : 'N/A'}</span>
                  <span style={{ display: 'flex' }}>Tokens: {data.isNonGen ? '1 pass' : RACE_TOKENS}</span>
                  <span style={{ display: 'flex', color: '#047857' }}>Cost: ${data.costUsd.toFixed(5)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '4px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ display: 'flex', fontSize: '15px', color: '#64748b', fontWeight: 600 }}>
              Verified API Pricing, Latency &amp; Token Cost Directory
            </span>
            <span style={{ display: 'flex', fontSize: '15px', color: '#64748b', fontWeight: 600 }}>
              promptbill.online/models/{primaryModel?.slug}
            </span>
          </div>
          <CtaPill label="Compare Side by Side →" />
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
