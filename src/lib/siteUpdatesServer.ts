import { parseSiteUpdatesFile, type SiteUpdate } from './siteUpdates';

/** Path to site updates JSON - loaded via fetch in edge runtimes, fs in Node. */
const SITE_UPDATES_PATH = '/src/data/site-updates.json';

/** All site updates from site-updates.json ([] when missing/invalid). */
export async function getAllSiteUpdates(): Promise<SiteUpdate[]> {
  // Try to fetch the site updates file (works in Cloudflare Workers and Node.js edge)
  try {
    const res = await fetch(new URL(SITE_UPDATES_PATH, 'https://example.com').href, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const json = await res.json();
    return parseSiteUpdatesFile(json);
  } catch {
    return [];
  }
}
