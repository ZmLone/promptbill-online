import { NextResponse } from 'next/server';

const HOST = 'promptbill.online';
const DEFAULT_KEY = 'ba1b3cd68ceb3e9efd3344a95abd5bd3';

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('authorization');
    const adminSecret = process.env.ADMIN_PASSWORD;
    if (adminSecret && authHeader !== `Bearer ${adminSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as { urlList?: unknown; fromSitemap?: boolean };
    const key = (process.env.INDEXNOW_KEY || DEFAULT_KEY).trim();

    let urlList: string[] = [];

    if (body.fromSitemap) {
      const smRes = await fetch(`https://${HOST}/sitemap.xml`, { cache: 'no-store' });
      const xml = await smRes.text();
      const matches = [...xml.matchAll(/<loc>(https:\/\/promptbill\.online[^<]+)<\/loc>/g)];
      urlList = matches.map((m) => m[1].trim()).slice(0, 10000);
    } else {
      const rawUrls = Array.isArray(body.urlList) ? body.urlList : [];
      urlList = rawUrls
        .filter((u): u is string => typeof u === 'string')
        .map((u) => u.trim())
        .filter((u) => {
          try {
            const parsed = new URL(u);
            return parsed.protocol === 'https:' && parsed.hostname === HOST;
          } catch {
            return false;
          }
        })
        .slice(0, 10000);
    }

    if (urlList.length === 0) {
      return NextResponse.json({ error: 'No valid promptbill.online URLs found.' }, { status: 400 });
    }

    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: HOST,
        key,
        keyLocation: `https://${HOST}/${key}.txt`,
        urlList,
      }),
    });

    const text = await res.text();
    return NextResponse.json(
      { ok: res.ok, status: res.status, submittedCount: urlList.length, response: text },
      { status: res.ok ? 200 : res.status }
    );
  } catch {
    return NextResponse.json({ error: 'IndexNow submission failed.' }, { status: 500 });
  }
}
