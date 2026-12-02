import React from "react";

interface ProviderBrandBadgeProps {
  provider: string;
  providerSlug?: string;
  size?: "sm" | "md" | "lg";
}

const PROVIDER_STYLES: Record<string, { bg: string; text: string; ring: string; code: string }> = {
  openai: { bg: "bg-emerald-950", text: "text-emerald-300", ring: "ring-emerald-700/40", code: "OA" },
  anthropic: { bg: "bg-amber-950", text: "text-amber-200", ring: "ring-amber-700/40", code: "AN" },
  google: { bg: "bg-blue-950", text: "text-blue-200", ring: "ring-blue-700/40", code: "GG" },
  deepseek: { bg: "bg-indigo-950", text: "text-indigo-200", ring: "ring-indigo-700/40", code: "DS" },
  meta: { bg: "bg-sky-950", text: "text-sky-200", ring: "ring-sky-700/40", code: "MT" },
  mistral: { bg: "bg-orange-950", text: "text-orange-200", ring: "ring-orange-700/40", code: "MI" },
  qwen: { bg: "bg-violet-950", text: "text-violet-200", ring: "ring-violet-700/40", code: "QW" },
  xai: { bg: "bg-zinc-900", text: "text-zinc-100", ring: "ring-zinc-700/40", code: "XA" },
  liquid: { bg: "bg-teal-950", text: "text-teal-200", ring: "ring-teal-700/40", code: "LQ" },
  "liquid-ai": { bg: "bg-teal-950", text: "text-teal-200", ring: "ring-teal-700/40", code: "LQ" },
};

export function ProviderBrandBadge({
  provider,
  providerSlug,
  size = "md",
}: ProviderBrandBadgeProps) {
  const key = (providerSlug || provider || "").toLowerCase().trim();
  const matched =
    PROVIDER_STYLES[key] ||
    Object.entries(PROVIDER_STYLES).find(([k]) => key.includes(k))?.[1] || {
      bg: "bg-stone-900",
      text: "text-stone-100",
      ring: "ring-stone-700/40",
      code: (provider || "AI").slice(0, 2).toUpperCase(),
    };

  const dims =
    size === "sm"
      ? "h-6 w-6 text-[10px]"
      : size === "lg"
      ? "h-9 w-9 text-xs"
      : "h-7 w-7 text-[11px]";

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`inline-flex ${dims} shrink-0 items-center justify-center rounded-lg font-mono font-extrabold ring-1 ${matched.bg} ${matched.text} ${matched.ring}`}
        aria-hidden="true"
      >
        {matched.code}
      </span>
      <span className="text-xs font-bold text-stone-800">{provider}</span>
    </span>
  );
}
