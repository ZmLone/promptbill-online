export function normalizeSlug(raw: string): string {
  return decodeURIComponent(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "");
}

export const PROVIDER_SLUG_ALIASES: Record<string, string> = {
  "alibaba-qwen": "alibaba",
  "alibaba-cloud": "alibaba",
  qwen: "alibaba",
  "qwen-alibaba": "alibaba",
  "x-ai": "xai",
  "meta-ai": "meta",
  "google-deepmind": "google",
  deepmind: "google",
};

export const MODEL_SLUG_ALIASES: Record<string, string> = {
  "command-r7b": "cohere-command-r7b",
};

export function resolveProviderSlug(rawSlug: string): string {
  const clean = normalizeSlug(rawSlug);
  return PROVIDER_SLUG_ALIASES[clean] || clean;
}

export function resolveModelSlug(rawSlug: string): string {
  const clean = normalizeSlug(rawSlug);
  return MODEL_SLUG_ALIASES[clean] || clean;
}