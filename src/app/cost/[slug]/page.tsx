import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getModelBySlug } from "@/lib/catalog";
import { formatCurrency } from "@/lib/pricingEngine";

export const dynamic = "force-dynamic";

export default async function SingleModelCostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const model = getModelBySlug(slug);
  if (!model) notFound();

  const inRate = typeof model.inputPer1M === "number" ? model.inputPer1M : null;
  const outRate = typeof model.outputPer1M === "number" ? model.outputPer1M : null;
  const blendRate = inRate !== null && outRate !== null ? (3 * inRate + outRate) / 4 : null;
  const cachedRate = typeof model.cachedInputPer1M === "number" ? model.cachedInputPer1M : null;

  const volumes = [
    { label: "1M Tokens (3:1 mix)", inTok: 750_000, outTok: 250_000 },
    { label: "10M Tokens (3:1 mix)", inTok: 7_500_000, outTok: 2_500_000 },
    { label: "100M Tokens (3:1 mix)", inTok: 75_000_000, outTok: 25_000_000 },
  ];

  return (
    <main className="min-h-screen bg-[#fffbf5] text-stone-900 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="rounded-3xl border border-stone-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            API Token Cost Calculator
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-stone-950">
            {model.name} API Pricing &amp; Token Cost
          </h1>
          <p className="text-sm text-stone-700 leading-relaxed">
            How much does {model.name} ({model.provider}) cost in production? Below are exact token rates and estimated costs for 1M, 10M, and 100M tokens at a standard 3:1 input-to-output ratio.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">Input / 1M</div>
              <div className="mt-1 font-mono text-base font-black text-stone-950">
                {inRate !== null ? formatCurrency(inRate) : "N/A"}
              </div>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">Output / 1M</div>
              <div className="mt-1 font-mono text-base font-black text-stone-950">
                {outRate !== null ? formatCurrency(outRate) : "N/A"}
              </div>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">3:1 Blended / 1M</div>
              <div className="mt-1 font-mono text-base font-black text-emerald-900">
                {blendRate !== null ? formatCurrency(blendRate) : "N/A"}
              </div>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">Cached Input / 1M</div>
              <div className="mt-1 font-mono text-base font-black text-stone-950">
                {cachedRate !== null ? formatCurrency(cachedRate) : "N/A"}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-2xs space-y-4">
          <h2 className="text-lg font-extrabold text-stone-950">
            Estimated Cost by Token Volume (3:1 Input/Output Ratio)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {volumes.map((v) => {
              const total =
                inRate !== null && outRate !== null
                  ? (v.inTok * inRate + v.outTok * outRate) / 1_000_000
                  : null;
              return (
                <div key={v.label} className="rounded-2xl border border-stone-200 bg-[#fffbf5] p-4 space-y-1">
                  <div className="text-xs font-bold text-stone-700">{v.label}</div>
                  <div className="font-mono text-2xl font-black text-stone-950">
                    {total !== null ? formatCurrency(total) : "N/A"}
                  </div>
                  <div className="font-mono text-[11px] text-stone-500">
                    {(v.inTok / 1_000_000).toFixed(2)}M in · {(v.outTok / 1_000_000).toFixed(2)}M out
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 pt-2 text-xs">
            <Link
              href={`/models/${model.slug}`}
              className="rounded-xl bg-stone-900 px-4 py-2 font-bold text-white hover:bg-stone-800"
            >
              Full {model.name} Benchmark &amp; Specs →
            </Link>
            <Link
              href="/compare"
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 font-semibold text-stone-800 hover:bg-stone-50"
            >
              Compare Models Side by Side
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
