/**
 * SEO & Generative Engine Optimization (GEO) metadata helpers for PromptBill.
 */

export const SITE_URL = 'https://promptbill.online';
export const SITE_NAME = 'PromptBill';

export function canonicalUrl(path = '/'): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return cleanPath === '/' ? SITE_URL : `${SITE_URL}${cleanPath.replace(/\/+$/, '')}`;
}

export function clampMetaDescription(text: string, maxChars = 150): string {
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
