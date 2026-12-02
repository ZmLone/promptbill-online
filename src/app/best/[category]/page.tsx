import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllCatalogModels } from "@/lib/catalog";
import { formatCurrency } from "@/lib/pricingEngine";

export const dynamic = "force-dynamic";

const BEST_CATEGORIES: Record<
  string,
  {
    title: string;
    description: string;
    pickMetric: (m: ReturnType<typeof getAllCatalogModels>[number]) => number;
    sortAsc?: boolean;
  }
> = {
  "coding-llms": {
    title: "Best Coding LLMs Ranked by Benchmark & 3:1 Blended Cost",
    description:
      "Top active models for software engineering, code generation, and debugging, ranked by Coding (CO), Agentic (AG), and composite benchmark performance.",
    pickMetric: (m) => m.co ?? m.score ?? -1,
  },
  "cheapest-rag-models": {
    title: "Best & Cheapest RAG Models by 3:1 Blended Token Cost",
    description:
      "Cost-efficient models for retrieval-augmented generation and high-context prompt workloads, sorted by lowest 3:1 blended cost per 1M tokens.",
    sortAsc: true,
    pickMetric: (m) =>
      typeof m.inputPer1M === "number" && typeof m.outputPer1M === "number"
        ? (3 * m.inputPer1M + m.outputPer1M) / 4
        : Number.POSITIVE_INFINITY,
  },
  "high-context-models": {
    title: "Best High-Context LLMs for Long Documents & Codebases",
    description:
      "Models offering expansive context windows alongside strong reasoning and benchmark accuracy.",
    pickMetric: (m) => m.score ?? -1,
  },
  "reasoning-llms": {
    title: "Best Reasoning & Agentic LLMs (RE & AG Scores)",
    description:
      "Models leading multi-step reasoning (RE), quantitative math (MA), and tool-calling workflows (AG).",
    pickMetric: (m) => m.re ?? m.score ?? -1,
  },
};

export default async function BestWorkloadPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const cfg = BEST_CATEGORIES[category];
  if (!cfg) notFound();

  const models = getAllCatalogModels().filter((m) => !m.archived && !m.isNonGenerative);
  const ranked = [...models]
    .filter((m) => Number.isFinite(cfg.pickMetric(m)) && cfg.pickMetric(m) >= 0)
    .sort((a, b) =>
      cfg.sortAsc ? cfg.pickMetric(a) - cfg.pickMetric(b) : cfg.pickMetric(b) - cfg.pickMetric(a)
    )
    .slice(0, 20);

  return (
    <main className="min-h-screen bg-[#fffbf5] text-stone-900 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <section className="rounded-3xl border border-stone-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Workload Matchup
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-stone-950">
            {cfg.title}
          </h1>
          <p className="text-sm text-stone-700 leading-relaxed">{cfg.description}</p>
          <div className="flex flex-wrap gap-2 pt-2 text-xs">
            {Object.keys(BEST_CATEGORIES).map((slug) => (
              <Link
                key={slug}
                href={`/best/${slug}`}
                className={`rounded-full px-3.5 py-1.5 font-semibold ${
                  slug === category
                    ? "bg-stone-900 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                }`}
              >
                {slug}
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-stone-200/90 bg-white p-4 sm:p-6 shadow-2xs overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs font-bold text-stone-600">
                <th className="py-3 px-3">#</th>
                <th className="py-3 px-3">Model</th>
                <th className="py-3 px-3">Score</th>
                <th className="py-3 px-3">CO / AG / RE</th>
                <th className="py-3 px-3">Input / Output</th>
                <th className="py-3 px-3">3:1 Blended</th>
                <th className="py-3 px-3">Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {ranked.map((m, i) => {
                const blend =
                  typeof m.inputPer1M === "number" && typeof m.outputPer1M === "number"
                    ? (3 * m.inputPer1M + m.outputPer1M) / 4
                    : null;
                return (
                  <tr key={m.slug}>
                    <td className="py-3 px-3 font-mono text-stone-500">{i + 1}</td>
                    <td className="py-3 px-3">
                      <Link href={`/models/${m.slug}`} className="font-bold text-stone-900 hover:text-emerald-800">
                        {m.name}
                      </Link>
                      <div className="text-[11px] text-stone-500">{m.provider}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold">
                      {typeof m.score === "number" ? m.score.toFixed(1) : "N/A"}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-stone-700">
                      {m.co ?? "–"} / {m.ag ?? "–"} / {m.re ?? "–"}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs">
                      {typeof m.inputPer1M === "number" ? formatCurrency(m.inputPer1M) : "N/A"} /{" "}
                      {typeof m.outputPer1M === "number" ? formatCurrency(m.outputPer1M) : "N/A"}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-900">
                      {blend !== null ? `${formatCurrency(blend)}/1M` : "N/A"}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs">{m.contextWindow ?? "N/A"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
