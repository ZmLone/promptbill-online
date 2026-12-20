// The raw license remains available separately. Weight access says nothing
// about permission for commercial use or redistribution.
/** @param {string} label @param {unknown} [explicit] */
export function weightAccess(label, explicit) {
  if (typeof explicit === 'boolean') return explicit;
  const license = label.trim();
  if (/^(proprietary|closed)\b/i.test(license)) return false;
  if (/\bopen[- ]?weights?\b|^open$|^apache[- ]2(?:\.0)?$|^(?:modified )?mit(?: license)?$/i.test(license)) return true;
  return null;
}
