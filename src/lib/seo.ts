/**
 * SEO & Generative Engine Optimization (GEO) metadata helpers for PromptBill.
 * Keeps meta descriptions under ~1,000px desktop SERP width (~145 chars)
 * without mid-word truncation, and caps page titles so `${title} | PromptBill`
 * stays under ~580px.
 */

export function clampMetaDescription(text: string, maxChars = 145): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function clampPageTitle(text: string, maxChars = 48): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const sliced = clean.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced).trim();
}
