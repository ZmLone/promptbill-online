export function roundTokenPrice(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

/**
 * Formats USD token prices consistently across the entire site without truncating
 * sub-cent precision (e.g. $0.042 stays $0.042; $0.0315 stays $0.0315; $0.04 stays $0.04; $8 stays $8.00).
 */
export function formatTokenPrice(
  val: number | null | undefined,
  opts?: { suffix?: string; compactLarge?: boolean }
): string {
  const suffix = opts?.suffix ?? '';
  if (val === null || val === undefined || !Number.isFinite(val)) {
    return 'N/A';
  }
  if (val === 0) {
    return `$0.00${suffix}`;
  }

  const rounded = roundTokenPrice(val);
  if (opts?.compactLarge && Math.abs(rounded) >= 100) {
    // Pinned 'en-US' so SSR and hydration render identical text (React #418).
    return `$${Math.round(rounded).toLocaleString('en-US')}${suffix}`;
  }

  const twoDec = Number(rounded.toFixed(2));
  const hasSubCentPrecision = Math.abs(rounded - twoDec) > 1e-9;

  if (!hasSubCentPrecision) {
    return `$${rounded.toFixed(2)}${suffix}`;
  }

  const fourDecTrimmed = rounded.toFixed(4).replace(/(\.\d{2,}?)0+$/, '$1');
  return `$${fourDecTrimmed}${suffix}`;
}
