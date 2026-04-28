/**
 * Planner snapshot API: bought prices for "My Team" to compute sell-price impact.
 * Fetched once per manager per GW (cached in sessionStorage, TTL 2 days).
 * Used to show whether a predicted price drop affects selling value (FPL rule).
 */

const PLANNER_SNAPSHOT_URL = (id: number) =>
  `https://livefpl-api-489391001748.europe-west4.run.app/LH_api2/planner/snapshot?id=${id}`;
const CACHE_PREFIX = 'prices.planner_snapshot.';
const TTL_MS = 2 * 24 * 60 * 60 * 1000; // 2 days

export type BoughtValuesMap = Record<string, number>; // elementId -> buy price in tenths (e.g. 75 = £7.5)

interface CachedSnapshot {
  t: number;
  gw: number | null;
  bought_values: BoughtValuesMap;
}

function getCacheKey(managerId: number, gw: number | string | null): string {
  const gwKey = gw != null ? String(gw) : 'x';
  return `${CACHE_PREFIX}${managerId}.${gwKey}`;
}

export function getCachedBoughtValues(managerId: number, gw: number | null): BoughtValuesMap | null {
  if (typeof window === 'undefined') return null;
  const key = getCacheKey(managerId, gw);
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const cached: CachedSnapshot = JSON.parse(raw);
    if (!cached?.t || Date.now() - cached.t >= TTL_MS || typeof cached.bought_values !== 'object')
      return null;
    return cached.bought_values;
  } catch {
    return null;
  }
}

/** Try cache with "x" (no gw) for initial load when we don't have gw yet */
function getCachedBoughtValuesAnyGw(managerId: number): { bought_values: BoughtValuesMap; gw: number | null } | null {
  if (typeof window === 'undefined') return null;
  const prefix = `${CACHE_PREFIX}${managerId}.`;
  for (let i = 0; i < sessionStorage.length; i++) {
    const key = sessionStorage.key(i);
    if (!key?.startsWith(prefix)) continue;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) continue;
      const cached: CachedSnapshot = JSON.parse(raw);
      if (!cached?.t || Date.now() - cached.t >= TTL_MS || typeof cached.bought_values !== 'object')
        continue;
      return { bought_values: cached.bought_values, gw: cached.gw ?? null };
    } catch {
      continue;
    }
  }
  return null;
}

export async function fetchPlannerSnapshot(managerId: number): Promise<BoughtValuesMap> {
  const cached = getCachedBoughtValuesAnyGw(managerId);
  if (cached) return cached.bought_values;

  const res = await fetch(PLANNER_SNAPSHOT_URL(managerId), { cache: 'no-store' });
  if (!res.ok) throw new Error('Snapshot failed');
  const snap: { data?: { bought_values?: BoughtValuesMap }; bought_values?: BoughtValuesMap; gw?: number; base_gw?: number } = await res.json();
  const bought = snap?.data?.bought_values ?? snap?.bought_values ?? {};
  const gw = typeof snap?.gw === 'number' ? snap.gw : typeof snap?.base_gw === 'number' ? snap.base_gw : null;
  const map = typeof bought === 'object' && bought !== null ? bought : {};

  if (typeof window !== 'undefined') {
    try {
      const key = getCacheKey(managerId, gw);
      sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), gw, bought_values: map }));
    } catch {
      /* ignore */
    }
  }
  return map;
}

// --- FPL sell price rules (from mobile Prices.js) ---

/** FPL rule: cost <= buy → drop affects. cost > buy and (cost−buy) even in tenths → affects. Odd → won't affect. */
export function dropAffectsSellPrice(cost: number, buyPriceTenths: number): boolean {
  const buyT = Number(buyPriceTenths);
  if (!buyT) return false;
  const costT = Math.round(Number(cost) * 10);
  const diffT = costT - buyT;
  if (diffT <= 0) return true;
  return diffT % 2 === 0;
}

/** Selling price now: FPL = buy + half of profit (in 0.1 steps) when current > buy; else current. */
export function getSellingPriceNow(cost: number, buyPriceTenths: number): number {
  const buyT = Number(buyPriceTenths);
  if (!Number.isFinite(buyT)) return cost;
  const costT = Math.round(Number(cost) * 10);
  const sellT = costT > buyT ? buyT + Math.floor((costT - buyT) / 2) : costT;
  return sellT / 10;
}

export interface SellHintData {
  affects: boolean;
  buyPrice: number;
  sellPriceNow: number;
}

/** Returns { affects, buyPrice, sellPriceNow } for a faller (current price = oldPrice). */
export function getSellNoteForFaller(
  oldPrice: number,
  _newPrice: number,
  buyPriceTenths: number | null | undefined
): SellHintData | null {
  if (buyPriceTenths == null) return null;
  const buyPrice = Number(buyPriceTenths) / 10;
  const affects = dropAffectsSellPrice(oldPrice, buyPriceTenths);
  const sellPriceNow = getSellingPriceNow(oldPrice, buyPriceTenths);
  return { affects, buyPrice, sellPriceNow };
}
