// Only pre-rendered pairs have a dedicated report in the static export.
export function reportLink(reports: ReadonlySet<string>, a: string, b: string) {
  for (const slug of [`${a}-vs-${b}`, `${b}-vs-${a}`]) {
    if (reports.has(slug)) return `/compare/${slug}`;
  }
  return null;
}

export function comparisonLink(reports: ReadonlySet<string>, a: string, b: string) {
  return reportLink(reports, a, b) ?? `/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
}
