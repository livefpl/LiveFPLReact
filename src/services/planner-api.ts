/**
 * Planner API — snapshot + static JSON fetches.
 * Snapshot unwraps `.data` like mobile / prices-snapshot.ts.
 */

import {
  CACHE_TTL_MS,
  fdrFixturesEqual,
  normalizePredictedEos,
  type PlayersInfo,
  type PlannerSnapshot,
} from './planner-engine';
import { SNAP_CACHE_KEY, lsGet, lsSet } from './planner-storage';

export const SNAPSHOT_URL = (id: string | number) =>
  `https://livefpl-api-489391001748.europe-west4.run.app/LH_api2/planner/snapshot?id=${id}`;

export const FDR_URL = 'https://livefpl.us/planner/fdr.json';
export const FDR2_URL = 'https://livefpl.us/fdr2.json';
export const FDR_RATINGS_URL = 'https://livefpl.us/planner/fdr_ratings.json';
export const FIX_NAMES_URL = 'https://livefpl.us/planner/fixtures_names.json';
export const API_ALL_INFO = 'https://livefpl.us/planner/all_player_info.json';
export const TEAMS_JSON = 'https://livefpl.us/teams.json';
export const EXT_API_URL = 'https://livefpl.us/planner/extended_api.json';
export const PREDICTED_EO_URL = (gwNum: number) => `https://livefpl.us/predictedEOs/${gwNum}.json`;

export interface PlannerStaticData {
  playersInfo: PlayersInfo;
  fdr: unknown;
  fdrConfirmed: unknown;
  fdrProjected: unknown;
  fdrRatings: Record<string, unknown>;
  fixturesNames: unknown;
  teamNums: Record<string | number, number>;
  extendedInfo: Record<string, unknown>;
  projectedFixturesDiffer: boolean;
}

async function fetchJson<T = unknown>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json() as Promise<T>;
}

export async function loadPlannerStatic(useProjectedPreferred = true): Promise<PlannerStaticData> {
  const [ai, fdrConfirmed, fdrProjected, f2, fx, tm, ext] = await Promise.all([
    fetchJson<PlayersInfo>(API_ALL_INFO),
    fetchJson(FDR_URL),
    fetchJson(FDR2_URL),
    fetchJson<Record<string, unknown>>(FDR_RATINGS_URL),
    fetchJson(FIX_NAMES_URL),
    fetchJson<Record<string | number, number>>(TEAMS_JSON),
    fetchJson<Record<string, unknown>>(EXT_API_URL),
  ]);

  const differs = !fdrFixturesEqual(fdrConfirmed, fdrProjected);
  const useProj = differs && useProjectedPreferred;

  return {
    playersInfo: ai,
    fdr: useProj ? fdrProjected : fdrConfirmed,
    fdrConfirmed,
    fdrProjected,
    fdrRatings: f2,
    fixturesNames: fx,
    teamNums: tm,
    extendedInfo: ext,
    projectedFixturesDiffer: differs,
  };
}

export async function fetchFdrGrid(useProjected: boolean): Promise<unknown> {
  return fetchJson(useProjected ? FDR2_URL : FDR_URL);
}

interface CachedSnapEnvelope {
  t: number;
  data: { data?: PlannerSnapshot } | PlannerSnapshot;
}

function unwrapSnap(envelope: CachedSnapEnvelope | PlannerSnapshot | null | undefined): PlannerSnapshot | null {
  if (!envelope) return null;
  const outer = envelope as CachedSnapEnvelope;
  if (outer.data && typeof outer.data === 'object') {
    const inner = outer.data as { data?: PlannerSnapshot };
    if (inner.data && typeof inner.data === 'object' && (inner.data.picks || inner.data.base_gw != null || inner.data.gw != null)) {
      return inner.data;
    }
    // cached as { t, data: fresh } where fresh = { data: {...} } OR fresh is the snapshot itself
    if ((outer.data as PlannerSnapshot).picks || (outer.data as PlannerSnapshot).base_gw != null) {
      return outer.data as PlannerSnapshot;
    }
  }
  const direct = envelope as PlannerSnapshot;
  if (direct.picks || direct.base_gw != null || direct.gw != null) return direct;
  return null;
}

/**
 * Load planner snapshot with localStorage TTL cache (9600000ms), matching mobile.
 */
export async function loadPlannerSnapshot(
  id: string | number,
  opts: { force?: boolean; revalidateIfGwAdvanced?: boolean } = {}
): Promise<PlannerSnapshot> {
  const { force = false } = opts;
  const cacheKey = SNAP_CACHE_KEY(id);
  const now = Date.now();

  let cachedJson: CachedSnapEnvelope | null = null;
  try {
    const cached = lsGet(cacheKey);
    if (cached) cachedJson = JSON.parse(cached);
  } catch {
    /* ignore */
  }

  const cachedHasFreshTTL = !!(cachedJson && now - cachedJson.t < CACHE_TTL_MS);
  const cachedData = unwrapSnap(cachedJson);
  const cachedGw = Number(cachedData?.base_gw || cachedData?.gw || cachedData?.start_gw || 0);
  const lateSeasonGw = (g: number) => g === 38 || g === 39;
  const bypassCache = force || lateSeasonGw(cachedGw);

  if (cachedHasFreshTTL && !opts.revalidateIfGwAdvanced && !bypassCache && cachedData) {
    return cachedData;
  }

  try {
    const resp = await fetch(`${SNAPSHOT_URL(id)}&_=${now}`, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`Snapshot HTTP ${resp.status}`);
    const fresh = await resp.json();
    const freshData: PlannerSnapshot = fresh?.data ?? fresh;
    try {
      lsSet(cacheKey, JSON.stringify({ t: now, data: fresh }));
    } catch {
      /* ignore */
    }
    return freshData;
  } catch (e) {
    if (cachedData) return cachedData;
    throw e;
  }
}

export async function loadPredictedEos(gwNum: number): Promise<Record<string, number> | null> {
  try {
    const res = await fetch(PREDICTED_EO_URL(gwNum), { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return normalizePredictedEos(data);
  } catch {
    return null;
  }
}
