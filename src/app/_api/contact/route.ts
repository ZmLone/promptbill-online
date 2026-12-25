import { NextRequest, NextResponse } from 'next/server';
import { processContactSubmission } from '@/lib/contactDelivery';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body.', deliveryStatus: 'invalid' },
      { status: 400 },
    );
  }

  const clientIp =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for') ||
    req.headers.get('x-real-ip') ||
    'unknown';

  try {
    const result = await processContactSubmission({
      body,
      referer: req.headers.get('referer'),
      clientIp,
      env: {
        RESEND_API_KEY: process.env.RESEND_API_KEY,
        CONTACT_WEBHOOK_URL: process.env.CONTACT_WEBHOOK_URL,
        CONTACT_NOTIFY_EMAIL: process.env.CONTACT_NOTIFY_EMAIL,
        ADVERTISE_NOTIFY_EMAIL: process.env.ADVERTISE_NOTIFY_EMAIL,
        CONTACT_FROM_EMAIL: process.env.CONTACT_FROM_EMAIL,
        KV_REST_API_URL: process.env.KV_REST_API_URL,
        KV_REST_API_TOKEN: process.env.KV_REST_API_TOKEN,
      },
    });
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    console.error('[Contact API]', JSON.stringify({ event: 'contact_unexpected_error' }));
    return NextResponse.json(
      {
        ok: false,
        error: 'Could not process your message right now. Please email contact@promptbill.online directly.',
        deliveryStatus: 'failed',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
