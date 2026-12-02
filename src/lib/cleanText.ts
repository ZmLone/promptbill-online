import { humanizeInlineTagsInText, stripIngestionArtifacts } from "./taxonomy";

export function cleanModelCopy(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // If the string looks like an internal ingestion/discovery note or a sliced fragment
  // (such as `Discovered via OpenRouter (openai/gpt-6.2-astra-pro); ...` or `2-astra-pro);.`),
  // strip it cleanly without leaving broken slug/punctuation tails.
  const stripped = stripIngestionArtifacts(trimmed);
  if (!stripped) return null;

  // Guard against broken mid-slug tails like `2-astra-pro);.` or leading punctuation/parens
  if (/^[a-z0-9]+(?:-[a-z0-9]+){1,}\)\s*[;,.]*/i.test(stripped)) {
    return null;
  }

  const humanized = humanizeInlineTagsInText(stripped)
    .replace(/^[)\];,.\s]+/, "")
    .trim();

  return humanized.length > 0 ? humanized : null;
}
