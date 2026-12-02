import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllProviderSlugs, getModelsByProvider, getProviderMatchups } from "@/lib/catalog";
import { normalizeProvider } from "@/lib/taxonomy";
import { formatCurrency } from "@/lib/pricingEngine";

export const dynamic = "force-dynamic";

function blended3to1(inRate: number | null, outRate: number | null): number | null {
  if (typeof inRate !== "number" || typeof outRate !== "number") return null;
  return (3 * inRate + outRate) / 4;
}

export default async function ProviderComparisonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const clean = String(slug || "").toLowerCase();
  const idx = clean.indexOf("-vs-");
  if (idx <= 0) notFound();

  const provASlug = normalizeProvider(clean.slice(0, idx)).slug;
  const provBSlug = normalizeProvider(clean.slice(idx + 4)).slug;
  if (!provASlug || !provBSlug || provASlug === provBSlug) notFound();

  const modelsA = getModelsByProvider(provASlug).filter((m) => !m.isNonGenerative);
  const modelsB = getModelsByProvider(provBSlug).filter((m) => !m.isNonGenerative);
  if (modelsA.length === 0 && modelsB.length === 0) notFound();

  const allProvs = getAllProviderSlugs();
  const nameA = allProvs.find((p) => p.providerSlug === provASlug)?.providerName || provASlug;
  const nameB = allProvs.find((p) => p.providerSlug === provBSlug)?.providerName || provBSlug;

  const topA = [...modelsA].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 6);
  const topB = [...modelsB].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 6);

  const avgBlendA = (() => {
    const vals = modelsA
      .map((m) => blended3to1(m.inputPer1M, m.outputPer1M))
      .filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null;
  })();

  const avgBlendB = (() => {
    const vals = modelsB
      .map((m) => blended3to1(m.inputPer1M, m.outputPer1M))
      .filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : null;
  })();

  const otherMatchups = getProviderMatchups()
    .filter((m) => m.slug !== `${provASlug}-vs-${provBSlug}`)
    .slice(0, 6);

  return (
    <main className="min-h-screen bg-[#fffbf5] text-stone-900 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <section className="rounded-3xl border border-stone-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Provider vs. Provider API Comparison
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-stone-950">
            {nameA} vs {nameB} API Pricing &amp; Benchmarks
          </h1>
          <p className="text-sm text-stone-700 leading-relaxed">
            Compare {nameA} ({modelsA.length} active models) against {nameB} ({modelsB.length} active models) across flagship and budget tiers, 3:1 blended token pricing, context windows, and benchmark scores.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4">
              <div className="text-xs font-semibold text-stone-500">Top {nameA} Score</div>
              <div className="mt-1 font-mono text-xl font-black text-stone-950">
                {typeof topA[0]?.score === "number" ? topA[0].score.toFixed(1) : "N/A"}
              </div>
              <div className="text-xs text-stone-600">{topA[0]?.name ?? "—"}</div>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4">
              <div className="text-xs font-semibold text-stone-500">Top {nameB} Score</div>
              <div className="mt-1 font-mono text-xl font-black text-stone-950">
                {typeof topB[0]?.score === "number" ? topB[0].score.toFixed(1) : "N/A"}
              </div>
              <div className="text-xs text-stone-600">{topB[0]?.name ?? "—"}</div>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4">
              <div className="text-xs font-semibold text-stone-500">Avg 3:1 Blended / 1M</div>
              <div className="mt-1 font-mono text-sm font-extrabold text-emerald-900">
                {avgBlendA !== null ? formatCurrency(avgBlendA) : "N/A"} vs{" "}
                {avgBlendB !== null ? formatCurrency(avgBlendB) : "N/A"}
              </div>
              <div className="text-xs text-stone-600">
                {nameA} vs {nameB}
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-stone-200/90 bg-white p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-stone-950">{nameA} Lineup</h2>
            <div className="divide-y divide-stone-100">
              {topA.map((m) => {
                const b = blended3to1(m.inputPer1M, m.outputPer1M);
                return (
                  <div key={m.slug} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <Link href={`/models/${m.slug}`} className="font-bold text-stone-900 hover:text-emerald-800">
                        {m.name}
                      </Link>
                      <div className="font-mono text-[11px] text-stone-500">
                        Score {typeof m.score === "number" ? m.score.toFixed(1) : "N/A"} · {m.contextWindow ?? "N/A"}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-stone-900">
                        {b !== null ? `${formatCurrency(b)}/1M` : "N/A"}
                      </div>
                      <Link href={`/cost/${m.slug}`} className="text-[11px] text-emerald-800 hover:underline">
                        Cost calc →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl border border-stone-200/90 bg-white p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-stone-950">{nameB} Lineup</h2>
            <div className="divide-y divide-stone-100">
              {topB.map((m) => {
                const b = blended3to1(m.inputPer1M, m.outputPer1M);
                return (
                  <div key={m.slug} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <Link href={`/models/${m.slug}`} className="font-bold text-stone-900 hover:text-emerald-800">
                        {m.name}
                      </Link>
                      <div className="font-mono text-[11px] text-stone-500">
                        Score {typeof m.score === "number" ? m.score.toFixed(1) : "N/A"} · {m.contextWindow ?? "N/A"}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-stone-900">
                        {b !== null ? `${formatCurrency(b)}/1M` : "N/A"}
                      </div>
                      <Link href={`/cost/${m.slug}`} className="text-[11px] text-emerald-800 hover:underline">
                        Cost calc →
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-stone-200/90 bg-white p-6 space-y-3">
          <h2 className="text-base font-extrabold text-stone-950">More Provider Matchups</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {otherMatchups.map((item) => (
              <Link
                key={item.slug}
                href={`/compare/providers/${item.slug}`}
                className="rounded-xl border border-stone-200 bg-[#fffbf5] px-3.5 py-2 font-semibold text-stone-800 hover:border-emerald-700"
              >
                {item.providerAName} vs {item.providerBName}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
