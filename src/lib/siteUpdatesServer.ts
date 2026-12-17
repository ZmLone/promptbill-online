import siteUpdatesJson from '../data/site-updates.json';
import { parseSiteUpdatesFile, type SiteUpdate } from './siteUpdates';

/** All site updates from bundled site-updates.json ([] when missing/invalid). */
export async function getAllSiteUpdates(): Promise<SiteUpdate[]> {
  try {
    return parseSiteUpdatesFile(siteUpdatesJson);
  } catch {
    return [];
  }
}
