/**
 * Locals API - fetches captains/chips by rank tier from
 * https://livefpl.us/locals_{gw}.json
 * Cached for 10 minutes per gameweek.
 */

const CACHE_MS = 10 * 60 * 1000; // 10 minutes

interface ChipPercent {
  wildcard: number;
  freehit: number;
  bboost: number;
  '3xc': number;
  none: number;
}

export interface LocalTier {
  index: number | string;
  name: string;
  cohort: string;
  size: number;
  this_gw: { chip_percent: ChipPercent };
  overall: { chip_percent: ChipPercent };
  hits_mean: number;
  captains: Array<[number, number]>; // [playerId, fraction]
  triple_captains: Array<[number, number]>;
  autosubs_increase_interp: number;
}

export interface LocalsData {
  curgw: number;
  locals: LocalTier[];
}

let cache: { gw: number; data: LocalsData; ts: number } | null = null;

export async function fetchLocals(gw: number): Promise<LocalsData | null> {
  const now = Date.now();
  if (cache && cache.gw === gw && now - cache.ts < CACHE_MS) {
    return cache.data;
  }

  try {
    const res = await fetch(`https://livefpl.us/locals_${gw}.json`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = await res.json();
    const data: LocalsData = {
      curgw: Number(json.curgw) || gw,
      locals: Array.isArray(json.locals) ? json.locals : [],
    };
    cache = { gw, data, ts: now };
    return data;
  } catch (err) {
    console.error('[FPL] Failed to fetch locals:', err);
    return null;
  }
}
