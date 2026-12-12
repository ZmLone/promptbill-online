import React from 'react';
import { ImageResponse } from 'next/og';
import { getModelBySlug, ALL_MODELS } from '@/lib/catalog';

export const runtime = 'nodejs';

const RACE_TOKENS = 240;
const RACE_INPUT_TOKENS = 3000;

function getSimSummary(model: any) {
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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const modelSlug = searchParams.get('model') || 'liquid-d1-3-ultra';
  const rivalParam = searchParams.get('rival') || '';

  const generativeModels = ALL_MODELS.filter(
    (m) => !m.isNonGenerative && typeof m.tokPerSec === 'number' && m.tokPerSec > 0
  );

  const requestedModel = getModelBySlug(modelSlug);
  const primaryModel =
    requestedModel && !requestedModel.isNonGenerative && typeof requestedModel.tokPerSec === 'number' && requestedModel.tokPerSec > 0
      ? requestedModel
      : generativeModels[0] ?? requestedModel ?? ALL_MODELS[0];

  const rivalCandidate = rivalParam ? getModelBySlug(rivalParam) : null;
  const rivalModel =
    (rivalCandidate && !rivalCandidate.isNonGenerative && typeof rivalCandidate.tokPerSec === 'number' && rivalCandidate.tokPerSec > 0
      ? rivalCandidate
      : null) ??
    generativeModels.find((m) => m.slug !== primaryModel?.slug) ??
    ALL_MODELS.find((m) => m.slug !== primaryModel?.slug) ??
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
            fontSize: '15px',
            color: '#64748b',
            fontWeight: 600,
          }}
        >
          <span>Verified API Pricing, Latency &amp; Token Cost Directory</span>
          <span style={{ display: 'flex' }}>promptbill.online/models/{primaryModel?.slug}</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
