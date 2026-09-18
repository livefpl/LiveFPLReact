/**
 * Planner localStorage wrappers — same key names as mobile AsyncStorage.
 */

import type { PlanMeta, WeeksMap } from './planner-engine';
import { DEFAULT_PLAN_ID } from './planner-engine';

export const STATE_KEY = (id: string | number, planId = 'main') =>
  `planner_state_${id}__${planId}`;
export const PLANS_KEY = (id: string | number) => `planner_plans_${id}`;
export const ACTIVE_PLAN_KEY = (id: string | number) => `planner_active_plan_${id}`;
export const SNAP_CACHE_KEY = (id: string | number) => `planner_snap_${id}`;
export const SNAP_FORCE_GW1_KEY = (id: string | number) => `planner_snap_force_gw1_${id}`;

export const PREF_MINIS_KEY = 'planner_pref_showMinis';
export const PREF_PRED_EO_KEY = 'planner_pref_showPredictedEo';
/** One-shot: default both minis + xEO on (overrides old exclusive prefs). */
export const PREF_BOTH_VISIBLE_MIGRATED = 'planner_pref_both_visible_v1';
export const ZOOM_KEY = 'planner_zoom_v1';
export const FDR_OVERRIDES_KEY = 'planner_fdr_overrides_v1';
export const FDR_CUSTOM_ENABLED_KEY = 'planner_fdr_useCustom_v1';
export const USE_PROJECTED_FIXTURES_KEY = 'planner_use_projected_fixtures_v1';
export const MARKET_AFFORDABLE_KEY = 'planner_market_affordable_only_v1';
export const ALLSTATS_COLS_KEY = 'planner_allstats_columns_v1';

function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function lsSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore quota */
  }
}

function lsRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export interface SavedPlannerState {
  weeks: WeeksMap;
  gw: number | null;
  bankOverrides: Record<string | number, number>;
}

export function loadPlannerState(id: string | number, planId: string): SavedPlannerState | null {
  try {
    const raw = lsGet(STATE_KEY(id, planId));
    if (!raw) return null;
    const saved = JSON.parse(raw);
    return {
      weeks: saved?.weeks || {},
      gw: saved?.gw != null ? Number(saved.gw) : null,
      bankOverrides: saved?.bankOverrides || {},
    };
  } catch {
    return null;
  }
}

export function savePlannerState(
  id: string | number,
  planId: string,
  weeks: WeeksMap,
  gw: number | null,
  bankOverrides: Record<string | number, number>
): void {
  const payload: SavedPlannerState = {
    weeks,
    gw,
    bankOverrides: bankOverrides || {},
  };
  lsSet(STATE_KEY(id, planId), JSON.stringify(payload));
}

export function deletePlannerState(id: string | number, planId: string): void {
  lsRemove(STATE_KEY(id, planId));
}

export function loadPlans(id: string | number): PlanMeta[] {
  try {
    const raw = lsGet(PLANS_KEY(id));
    if (!raw) {
      return [{ id: DEFAULT_PLAN_ID, name: 'Main', createdAt: Date.now() }];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) {
      return [{ id: DEFAULT_PLAN_ID, name: 'Main', createdAt: Date.now() }];
    }
    return parsed;
  } catch {
    return [{ id: DEFAULT_PLAN_ID, name: 'Main', createdAt: Date.now() }];
  }
}

export function savePlans(id: string | number, plans: PlanMeta[]): void {
  lsSet(PLANS_KEY(id), JSON.stringify(plans));
}

export function loadActivePlanId(id: string | number): string {
  return lsGet(ACTIVE_PLAN_KEY(id)) || DEFAULT_PLAN_ID;
}

export function saveActivePlanId(id: string | number, planId: string): void {
  lsSet(ACTIVE_PLAN_KEY(id), String(planId));
}

export function loadJsonPref<T>(key: string, fallback: T): T {
  try {
    const raw = lsGet(key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJsonPref(key: string, value: unknown): void {
  lsSet(key, JSON.stringify(value));
}

export function loadBoolPref(key: string, defaultOn: boolean): boolean {
  const raw = lsGet(key);
  if (raw == null) return defaultOn;
  return raw === '1' || raw === 'true';
}

export function saveBoolPref(key: string, on: boolean): void {
  lsSet(key, on ? '1' : '0');
}

export function loadZoom(): number {
  const raw = lsGet(ZOOM_KEY);
  if (raw == null) return 1;
  const z = parseFloat(raw);
  return Math.max(0.75, Math.min(1.75, Number.isFinite(z) ? z : 1));
}

export function saveZoom(z: number): void {
  lsSet(ZOOM_KEY, String(z));
}

export { lsGet, lsSet, lsRemove };
