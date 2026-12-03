"use client";

import React from "react";
import { ModelIcon } from "@lobehub/icons";

interface ProviderBrandBadgeProps {
  provider: string;
  providerSlug?: string;
  modelSlug?: string;
  modelName?: string;
  size?: "sm" | "md" | "lg";
}

const KNOWN_ICON_MODELS = new Set([
  "openai",
  "claude",
  "gemini",
  "deepseek",
  "meta",
  "mistral",
  "qwen",
  "xai",
  "cohere",
  "aws",
  "microsoft",
  "liquid",
]);

function normalizeIconLookup(
  provider: string,
  providerSlug?: string,
  modelSlug?: string,
  modelName?: string
): string {
  const raw = `${providerSlug || ""} ${provider || ""}`.toLowerCase().trim();

  if (raw.includes("openai")) return "openai";
  if (raw.includes("anthropic") || raw.includes("claude")) return "claude";
  if (raw.includes("google") || raw.includes("gemini") || raw.includes("deepmind")) return "gemini";
  if (raw.includes("deepseek")) return "deepseek";
  if (raw.includes("meta") || raw.includes("llama")) return "meta";
  if (raw.includes("mistral") || raw.includes("codestral")) return "mistral";
  if (raw.includes("qwen") || raw.includes("alibaba")) return "qwen";
  if (raw.includes("xai") || raw.includes("x-ai") || raw.includes("grok")) return "xai";
  if (raw.includes("cohere")) return "cohere";
  if (raw.includes("amazon") || raw.includes("aws")) return "aws";
  if (raw.includes("microsoft")) return "microsoft";
  if (raw.includes("liquid")) return "liquid";

  const modelHint = `${modelSlug || ""} ${modelName || ""}`.toLowerCase().trim();
  if (
    modelHint.startsWith("gpt-") ||
    modelHint.startsWith("o1") ||
    modelHint.startsWith("o3") ||
    modelHint.startsWith("o4")
  ) {
    return "openai";
  }
  if (modelHint.startsWith("claude")) return "claude";
  if (modelHint.startsWith("gemini") || modelHint.startsWith("gemma")) return "gemini";
  if (modelHint.startsWith("deepseek")) return "deepseek";
  if (modelHint.startsWith("llama")) return "meta";
  if (
    modelHint.startsWith("mistral") ||
    modelHint.startsWith("mixtral") ||
    modelHint.startsWith("codestral")
  ) {
    return "mistral";
  }
  if (modelHint.startsWith("qwen")) return "qwen";
  if (modelHint.startsWith("grok")) return "xai";

  return (providerSlug || provider || modelSlug || "ai")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ProviderBrandBadge({
  provider,
  providerSlug,
  modelSlug,
  modelName,
  size = "md",
}: ProviderBrandBadgeProps) {
  const px = size === "sm" ? 16 : size === "lg" ? 24 : 20;
  const lookup = normalizeIconLookup(provider, providerSlug, modelSlug, modelName);
  const fallbackCode = (provider || "AI").trim().slice(0, 2).toUpperCase();
  const hasKnownIcon = KNOWN_ICON_MODELS.has(lookup);

  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-white p-1 ring-1 ring-stone-200/90 shadow-2xs">
        {hasKnownIcon ? (
          <ModelIcon model={lookup} size={px} type="mono" />
        ) : (
          <span className="inline-flex h-5 w-5 items-center justify-center font-mono text-[10px] font-extrabold text-stone-800">
            {fallbackCode}
          </span>
        )}
      </span>
      <span className="text-xs font-bold text-stone-800">{provider}</span>
    </span>
  );
}

export default ProviderBrandBadge;