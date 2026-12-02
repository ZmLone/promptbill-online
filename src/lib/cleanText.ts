import { humanizeInlineTagsInText, stripIngestionArtifacts } from "./taxonomy";

export function cleanModelCopy(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/discovered via openrouter|review official api pricing|2-astra-pro\)\s*;/i.test(trimmed)) {
    const stripped = stripIngestionArtifacts(trimmed);
    if (!stripped || /^[a-z0-9]+(?:[.-][a-z0-9]+)+\)\s*[;,.]?/i.test(stripped)) {
      return null;
    }
  }

  const stripped = stripIngestionArtifacts(trimmed);
  if (!stripped) return null;

  if (/^[a-z0-9]+(?:[.-][a-z0-9]+)+\)\s*[;,.]?/i.test(stripped)) {
    return null;
  }

  const humanized = humanizeInlineTagsInText(stripped)
    .replace(/^[)\];,.\s]+/, "")
    .replace(/\.{2,}$/g, ".")
    .trim();

  return humanized.length > 0 ? humanized : null;
}
