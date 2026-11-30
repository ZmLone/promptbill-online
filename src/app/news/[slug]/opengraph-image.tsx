import { ImageResponse } from 'next/og';
import {
  formatNewsDate,
  formatUsdPer1M,
  getNewsArticleBySlug,
} from '@/lib/news';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

interface OpenGraphImageProps {
  params: Promise<{ slug: string }>;
}

export default async function OpenGraphImage({ params }: OpenGraphImageProps) {
  const { slug } = await params;
  const article = getNewsArticleBySlug(slug);

  const title = article?.title || 'AI Model Pricing & Release Intelligence';
  const category = article?.category || 'Model & Pricing Update';
  const dateLabel = article?.publishedAt ? formatNewsDate(article.publishedAt) : 'PromptBill News';
  const primaryDelta = article?.priceDeltas?.[0];

  const pricingPill = primaryDelta
    ? `${primaryDelta.modelName}: ${formatUsdPer1M(primaryDelta.newInputPer1M)} In · ${formatUsdPer1M(
        primaryDelta.newOutputPer1M
      )} Out / 1M`
    : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          backgroundColor: '#fafafa',
          color: '#09090b',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}
          >
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                backgroundColor: '#09090b',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                fontWeight: 700,
              }}
            >
              P
            </div>
            <span
              style={{
                fontSize: '26px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: '#09090b',
              }}
            >
              PromptBill
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <span
              style={{
                fontSize: '20px',
                fontWeight: 600,
                color: '#3f3f46',
                backgroundColor: '#f4f4f5',
                border: '1px solid #e4e4e7',
                borderRadius: '9999px',
                padding: '8px 20px',
              }}
            >
              {category}
            </span>
          </div>
        </div>

        {/* Center Headline + Pricing Pill */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            maxWidth: '1040px',
          }}
        >
          <div
            style={{
              fontSize: title.length > 75 ? '46px' : '54px',
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: '-0.03em',
              color: '#09090b',
            }}
          >
            {title}
          </div>

          {pricingPill ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                alignSelf: 'flex-start',
                backgroundColor: '#09090b',
                color: '#fafafa',
                fontSize: '24px',
                fontWeight: 600,
                padding: '12px 24px',
                borderRadius: '14px',
              }}
            >
              {pricingPill}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid #e4e4e7',
            paddingTop: '24px',
            fontSize: '22px',
            color: '#71717a',
            fontWeight: 500,
          }}
        >
          <span>{dateLabel}</span>
          <span style={{ color: '#18181b', fontWeight: 600 }}>promptbill.online/news</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
