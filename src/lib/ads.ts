export const ADSENSE_CLIENT_ID = "ca-pub-5043922092324792";

const AD_BLOCKED_PREFIXES = [
  "/news",
  "/privacy-policy",
  "/terms",
  "/contact",
  "/about",
  "/admin",
  "/api",
];

export function isAdSenseAllowedPath(pathname?: string | null): boolean {
  if (!pathname) return false;
  const cleanPath = pathname.split("?")[0].split("#")[0].toLowerCase();

  return !AD_BLOCKED_PREFIXES.some(
    (prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`)
  );
}
