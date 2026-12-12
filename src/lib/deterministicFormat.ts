/**
 * Deterministic formatting for SSR + hydration.
 *
 * Server and client must produce byte-identical text on the first render,
 * so every number/date that crosses the SSR boundary is formatted here with
 * a pinned locale and timezone instead of the ambient runtime defaults:
 *  - bare Number.prototype.toLocaleString() inherits the runtime locale
 *    (server ICU vs. visitor browser), causing React hydration (#418) text
 *    mismatches.
 *  - Date#toLocaleDateString() inherits the runtime timezone, so "Dec 12"
 *    on the server can hydrate as "Dec 11" for visitors west of it.
 *  - new Date() fallbacks differ between the prerender pass and hydration,
 *    and can even flip at midnight. Never use them for rendered text.
 */

/** Pinned-locale integer with thousands separators (e.g. 6500 -> "6,500"). */
export function formatIntDeterministic(
  value: number | null | undefined,
  opts?: { maximumFractionDigits?: number; minimumFractionDigits?: number },
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'N/A';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: opts?.minimumFractionDigits ?? 0,
    maximumFractionDigits: opts?.maximumFractionDigits ?? 0,
  });
}

const MONTHS_SHORT = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
] as const;

/**
 * Formats an ISO date/datetime as "DEC 12, 2026" from its UTC calendar day.
 * Deliberately string-based (no Date/timezone conversion): the calendar day
 * written in the data is the calendar day rendered everywhere, on server and
 * client alike. Falls back to the raw value when it is not ISO-shaped.
 */
export function formatIsoDateUpper(value: string | null | undefined): string {
  const raw = (value ?? '').trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return raw.toUpperCase();
  const month = MONTHS_SHORT[Number(match[2]) - 1];
  const day = Number(match[3]);
  if (!month || Number.isNaN(day)) return raw.toUpperCase();
  return `${month} ${day}, ${match[1]}`;
}

/** YYYY-MM-DD slice of an ISO date/datetime string, or '' when absent. */
export function isoDateOnly(value: string | null | undefined): string {
  const match = (value ?? '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}
