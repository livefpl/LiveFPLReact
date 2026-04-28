/**
 * Fetches current squad element IDs for the manager stored in localStorage (same as rank page).
 * Uses a saved cache so the API is only called when the user enters a new ID.
 */

import type { FlaskDCT } from '@/types/flask-dct';

const FPL_MANAGER_ID_KEY = 'fpl_manager_id';
const FPL_MY_TEAM_CACHE_KEY = 'fpl_my_team_element_ids';

export function getStoredManagerId(): number | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(FPL_MANAGER_ID_KEY);
  if (!stored) return null;
  const parsed = parseInt(stored, 10);
  return isNaN(parsed) || parsed <= 0 ? null : parsed;
}

export function setStoredManagerId(managerId: number): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(FPL_MANAGER_ID_KEY, String(managerId));
}

export interface CachedMyTeam {
  managerId: number;
  ids: number[];
  /** FPL gameweek from livefplapi `curgw` when the squad was cached; used to invalidate after GW rollover */
  curgw?: number;
}

export interface MyTeamSnapshot {
  ids: number[];
  curgw: number;
}

export function getCachedMyTeamIds(): CachedMyTeam | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FPL_MY_TEAM_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { managerId: number; ids: number[]; curgw?: number };
    if (typeof parsed?.managerId !== 'number' || !Array.isArray(parsed?.ids)) return null;
    const curgw = typeof parsed.curgw === 'number' && Number.isFinite(parsed.curgw) ? parsed.curgw : undefined;
    return { managerId: parsed.managerId, ids: parsed.ids, curgw };
  } catch {
    return null;
  }
}

export function setCachedMyTeamIds(managerId: number, ids: number[], curgw: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FPL_MY_TEAM_CACHE_KEY, JSON.stringify({ managerId, ids, curgw }));
  } catch {
    /* ignore */
  }
}

/**
 * Returns squad element IDs and current GW from livefplapi (eo + bench).
 * Does not read or write cache; caller should setStoredManagerId and setCachedMyTeamIds after success.
 */
export async function fetchMyTeamSnapshotForManagerId(managerId: number): Promise<MyTeamSnapshot | null> {
  const res = await fetch(`https://www.livefpl.net/livefplapi/${managerId}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;

  const dct = (await res.json()) as FlaskDCT;
  const curgw = typeof dct.curgw === 'number' && Number.isFinite(dct.curgw) ? dct.curgw : 0;
  const eo = Array.isArray(dct.eo) ? dct.eo : [];
  const bench = Array.isArray(dct.benchzz) ? dct.benchzz : [];
  const set = new Set<number>([...eo, ...bench]);
  return { ids: Array.from(set), curgw };
}

export async function fetchMyTeamElementIdsForManagerId(managerId: number): Promise<number[]> {
  const snap = await fetchMyTeamSnapshotForManagerId(managerId);
  return snap?.ids ?? [];
}

/**
 * Returns unique FPL element IDs for the manager stored in localStorage.
 * Always hits the API so the squad stays in sync after each gameweek (cache alone used to skip fetches forever).
 */
export async function fetchMyTeamElementIds(): Promise<number[]> {
  const managerId = getStoredManagerId();
  if (!managerId) return [];

  const snap = await fetchMyTeamSnapshotForManagerId(managerId);
  if (!snap || snap.ids.length === 0) return [];

  setCachedMyTeamIds(managerId, snap.ids, snap.curgw);
  return snap.ids;
}
