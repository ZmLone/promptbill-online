import fs from 'node:fs';
import path from 'node:path';
import { parseSiteUpdatesFile, type SiteUpdate } from './siteUpdates';

const SITE_UPDATES_PATH = path.join(process.cwd(), 'src', 'data', 'site-updates.json');

/** All site updates from src/data/site-updates.json ([] when missing/invalid). */
export function getAllSiteUpdates(): SiteUpdate[] {
  try {
    if (!fs.existsSync(SITE_UPDATES_PATH)) return [];
    return parseSiteUpdatesFile(JSON.parse(fs.readFileSync(SITE_UPDATES_PATH, 'utf8')));
  } catch {
    return [];
  }
}
