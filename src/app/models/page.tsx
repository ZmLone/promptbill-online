import React from "react";
import type { Metadata } from "next";
import { getAllCatalogModels } from "@/lib/catalog";
import { normalizeProvider } from "@/lib/taxonomy";
import { ModelsDirectoryClient } from "@/components/models/ModelsDirectoryClient";

export const metadata: Metadata = {
  title: "AI Models Directory — API Pricing, Benchmarks & Context Windows | PromptBill",
  description:
    "Browse and compare verified API pricing, benchmark scores, context windows, and throughput across OpenAI, Anthropic, Google, DeepSeek, Qwen, Meta, and Mistral AI models.",
  alternates: {
    canonical: "https://promptbill.online/models",
  },
};

export default function ModelsDirectoryPage() {
  const rawModels = getAllCatalogModels();

  const models = rawModels.map((m) => {
    const canon = normalizeProvider(m.provider);
    return {
      slug: m.slug,
      name: m.name,
      provider: canon.name,
      providerSlug: canon.slug,
      rank: m.rank,
      score: m.score,
      inputPer1M: m.inputPer1M,
      outputPer1M: m.outputPer1M,
      cachedInputPer1M: m.cachedInputPer1M,
      contextWindow: m.contextWindow,
      tokPerSec: m.tokPerSec,
      isNonGenerative: Boolean(m.isNonGenerative),
      evidence: m.evidence,
      licenseLabel: m.licenseLabel,
      tier: m.tier,
      bestFor: m.bestFor,
      notes: m.notes,
      tags: (m as unknown as { tags?: string[] | string | null }).tags ?? null,
      hostingEndpointsCount: m.hostingEndpoints?.length ?? 0,
    };
  });

  return (
    <main className="min-h-screen w-full bg-[#fffbf5] text-stone-900">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <header className="space-y-2 border-b border-stone-200/80 pb-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
            AI Models Directory
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-stone-600 sm:text-base">
            Compare live API token pricing, composite benchmark scores, context windows, and
            inference throughput across {models.length} indexed models.
          </p>
        </header>

        <ModelsDirectoryClient models={models} pageSize={24} />
      </div>
    </main>
  );
}
