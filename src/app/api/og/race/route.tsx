import React from 'react';
import { ImageResponse } from 'next/og';
import { getModelBySlug, ALL_MODELS } from '@/lib/catalog';

export const runtime = 'edge';

const RACE_TOKENS = 240;
const RACE_INPUT_TOKENS = 3000;

function getSimSummary(model: any) {
  const ttftMs = Math.max(50, Number(model?.hostingEndpoints?.[0]?.latencyMs ?? model?.latencyMs ?? 400));
  const tokSec = Math.max(1, Number(model?.tokPerSec ?? model?.hostingEndpoints?.[0]?.tokPerSec ?? 65));
  const inRate = Number(model?.inputPer1M ?? 0);
  const outRate = Number(model?.outputPer1M ?? 0);

  const totalSec = ttftMs / 1000 + RACE_TOKENS / tokSec;
  const costUsd =
    (RACE_INPUT_TOKENS / 1_000_000) * inRate +
    (RACE_TOKENS / 1_000_000) * outRate;

  return {
    name: String(model?.name ?? 'Model'),
    provider: String(model?.provider ?? 'Provider'),
    ttftMs,
    tokSec: Math.round(tokSec),
    totalSec,
    costUsd,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const modelSlug = searchParams.get('model') || 'liquid-d1-3-ultra';
  const rivalParam = searchParams.get('rival') || '';

  const primaryModel = getModelBySlug(modelSlug) ?? ALL_MODELS[0];
  const rivalModel =
    (rivalParam ? getModelBySlug(rivalParam) : null) ??
    ALL_MODELS.find((m) => m.slug !== primaryModel?.slug) ??
    primaryModel;

  const left = getSimSummary(primaryModel);
  const right = getSimSummary(rivalModel);
  const maxSec = Math.max(left.totalSec, right.totalSec, 0.1);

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

          <div style={{ fontSize: '16px', color: '#64748b', fontWeight: 600 }}>
            3,000 In + 240 Out Tokens
          </div>
        </div>

        {/* Title */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
          <div style={{ fontSize: '40px', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
            {left.name} vs. {right.name}
          </div>
          <div style={{ fontSize: '20px', color: '#475569' }}>
            Simulated TTFT + live token generation speed &amp; API cost comparison
          </div>
        </div>

        {/* Two Side-by-Side Cards */}
        <div style={{ display: 'flex', gap: '28px', marginTop: '18px', marginBottom: '12px' }}>
          {[
            { data: left, highlight: true },
            { data: right, highlight: false },
          ].map(({ data, highlight }) => {
            const widthPct = Math.max(12, Math.min(100, Math.round((data.totalSec / maxSec) * 100)));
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
                    <span style={{ fontSize: '15px', color: '#64748b', marginTop: '4px' }}>
                      TTFT {data.ttftMs}ms · ~{data.tokSec} tok/s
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
                  <span>Time: {data.totalSec.toFixed(2)}s</span>
                  <span>Tokens: {RACE_TOKENS}</span>
                  <span style={{ color: '#047857' }}>Cost: ${data.costUsd.toFixed(5)}</span>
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
          <span>promptbill.online/models/{primaryModel?.slug}</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
