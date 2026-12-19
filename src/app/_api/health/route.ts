import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const runtime = "nodejs";

// Intentionally dependency-free: no Upstash, catalog, or fs reads here so
// Render health checks / cold starts get an immediate 200 without waiting
// on Redis or loading the catalog into the 512MB instance.
export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        "X-Robots-Tag": "noindex, nofollow",
      },
    }
  );
}
