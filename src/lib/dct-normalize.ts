/**
 * Coerce Cloud Run placeholder / progressive DCT values so UI never sees "NA"
 * or non-numeric types where numbers are expected.
 */

export function isNA(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') {
    const s = value.trim().toUpperCase();
    return s === '' || s === 'NA' || s === 'N/A' || s === 'NULL' || s === 'NONE';
  }
  return false;
}

/** Finite number or fallback (default 0). Treats "NA" / bad strings as fallback. */
export function toSafeNumber(value: unknown, fallback = 0): number {
  if (isNA(value)) return fallback;
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value === 'string') {
    const n = parseFloat(value.replace(/,/g, '').trim());
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback;
}

/** Average display string; "NA" → "0" so parseAvg / netScore stay numeric-safe. */
export function toSafeAvgString(value: unknown): string {
  if (isNA(value)) return '0';
  return String(value);
}

/** Fixture count strings like "7/12"; "NA" → "0/0". */
export function toSafeFixtureStr(value: unknown): string {
  if (isNA(value)) return '0/0';
  const s = String(value).trim();
  return s || '0/0';
}

/** True when an EO map has at least one positive ownership value. */
export function isOwnershipMapReady(
  map: Record<string, number> | Record<number, number> | null | undefined,
): boolean {
  if (!map || typeof map !== 'object') return false;
  const entries = Object.entries(map);
  if (entries.length === 0) return false;
  return entries.some(([, v]) => Number(v) > 0);
}
