/**
 * Normalize EO (effective ownership) values from API/JSON.
 * API may send decimal (0-3) or percentage (0-300). Values > 3.5 are treated as percentage.
 * Returns values in 0-3 scale (fraction) for consistent use across the app.
 */
export function normalizeEO(value: number): number {
  const v = Number(value) || 0;
  return v > 3.5 ? v / 100 : v;
}

/** Normalize an entire ownership record (local, top10k, elite) from API. */
export function normalizeOwnershipRecord(
  record: Record<string, number> | Record<number, number> | null | undefined
): Record<string, number> {
  if (!record) return {};
  return Object.fromEntries(
    Object.entries(record).map(([k, v]) => [String(k), normalizeEO(Number(v) || 0)])
  );
}
