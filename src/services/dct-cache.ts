/**
 * DCT cache service.
 * Saves DCT by manager ID, checks version.json gen. If gen unchanged, use local DCT.
 * Exception: during live games, max 5 min without server contact.
 * Every 4th load in a tab session forces a live API fetch regardless of gen (see consumeDctLoadForceNetwork).
 */

import type { FlaskDCT } from '@/types/flask-dct';

const VERSION_URL = 'https://livefpl.us/version.json';
const DCT_CACHE_PREFIX = 'livefpl_dct_';
const LIVE_STALE_MS = 5 * 60 * 1000; // 5 minutes

/** sessionStorage: incremented each DCT load in this tab */
const SESSION_DCT_LOAD_COUNT_KEY = 'livefpl_dct_session_load_count';
const FORCE_NETWORK_EVERY_NTH_LOAD = 4;

/**
 * Call once per successful DCT load path (when a manager id is loaded).
 * Every Nth load in this browser tab forces a live API fetch even if gen matches.
 */
export function consumeDctLoadForceNetwork(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const prev = parseInt(sessionStorage.getItem(SESSION_DCT_LOAD_COUNT_KEY) || '0', 10);
    const next = (Number.isFinite(prev) ? prev : 0) + 1;
    sessionStorage.setItem(SESSION_DCT_LOAD_COUNT_KEY, String(next));
    return next % FORCE_NETWORK_EVERY_NTH_LOAD === 0;
  } catch {
    return false;
  }
}

export interface VersionJson {
  gen: number;
  version?: number;
  meter?: { N: number; timer: number; cooldown: number; dedupeTtl: number };
  store?: { ios: string; android: string };
  league?: number;
}

interface CachedDCT {
  gen: number;
  dct: FlaskDCT;
  savedAt: number;
}

export async function fetchVersion(): Promise<VersionJson> {
  const res = await fetch(VERSION_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Version fetch failed: ${res.status}`);
  return res.json();
}

function getCacheKey(managerId: number): string {
  return `${DCT_CACHE_PREFIX}${managerId}`;
}

export function getCachedDCT(managerId: number): CachedDCT | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getCacheKey(managerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDCT;
    if (!parsed.dct || typeof parsed.gen !== 'number' || typeof parsed.savedAt !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedDCT(managerId: number, dct: FlaskDCT, gen: number): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: CachedDCT = { gen, dct, savedAt: Date.now() };
    localStorage.setItem(getCacheKey(managerId), JSON.stringify(entry));
  } catch (e) {
    console.warn('[DCT cache] Failed to save:', e);
  }
}

/** True if any player has status 'l' (live) */
export function hasLiveGames(dct: FlaskDCT): boolean {
  const status = dct.status;
  if (!status || typeof status !== 'object') return false;
  return Object.values(status).some((s) => s === 'l');
}

export interface CacheDecision {
  useCache: boolean;
  cachedDct: FlaskDCT | null;
  versionGen: number;
}

/**
 * Decide whether to use cached DCT or fetch from server.
 * - Same gen + no live games: use cache
 * - Same gen + live games + saved < 5 min ago: use cache
 * - Same gen + live games + saved >= 5 min ago: fetch (stale)
 * - Different gen or no cache: fetch
 * - forceNetwork (e.g. every 4th session load): fetch even when cache would be valid
 */
export async function decideDCTSource(
  managerId: number,
  options?: { forceNetwork?: boolean },
): Promise<CacheDecision> {
  const version = await fetchVersion();

  if (options?.forceNetwork) {
    return { useCache: false, cachedDct: null, versionGen: version.gen };
  }

  const cached = getCachedDCT(managerId);

  if (!cached) {
    return { useCache: false, cachedDct: null, versionGen: version.gen };
  }

  if (cached.gen !== version.gen) {
    return { useCache: false, cachedDct: null, versionGen: version.gen };
  }

  const live = hasLiveGames(cached.dct);
  const ageMs = Date.now() - cached.savedAt;
  if (live && ageMs >= LIVE_STALE_MS) {
    return { useCache: false, cachedDct: null, versionGen: version.gen };
  }

  return { useCache: true, cachedDct: cached.dct, versionGen: version.gen };
}
