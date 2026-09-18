/**
 * Planner state machine — hydrate, recompute, autosave, multi-plan, mutators.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_PLAN_ID,
  FREE_MAX_PLANS,
  PRO_MAX_PLANS,
  GW1_RESET_FORCE_TTL_MS,
  STATIC_REFRESH_MS,
  applyTransfersToUserOrder,
  collapseTransfers,
  ensureCapViceValid,
  estimateMaxXDanger,
  estimateMinXDanger,
  exposureMulFor,
  isValidXI,
  keysNum,
  makePlanId,
  recomputeAll,
  rootOutFor,
  rowsForDisplay,
  seedFromSnapshot,
  sellPrice,
  sumXDanger,
  type ChipCode,
  type PlanMeta,
  type PlayersInfo,
  type PlannerSnapshot,
  type TransferPair,
  type WeekState,
  type WeeksMap,
} from '@/services/planner-engine';
import {
  fetchFdrGrid,
  loadPlannerSnapshot,
  loadPlannerStatic,
  loadPredictedEos,
} from '@/services/planner-api';
import {
  FDR_CUSTOM_ENABLED_KEY,
  FDR_OVERRIDES_KEY,
  MARKET_AFFORDABLE_KEY,
  PREF_MINIS_KEY,
  PREF_PRED_EO_KEY,
  PREF_BOTH_VISIBLE_MIGRATED,
  SNAP_FORCE_GW1_KEY,
  USE_PROJECTED_FIXTURES_KEY,
  ZOOM_KEY,
  deletePlannerState,
  loadActivePlanId,
  loadBoolPref,
  loadJsonPref,
  loadPlannerState,
  loadPlans,
  loadZoom,
  saveActivePlanId,
  saveBoolPref,
  saveJsonPref,
  savePlannerState,
  savePlans,
  saveZoom,
  lsGet,
  lsSet,
} from '@/services/planner-storage';

export interface TransferMode {
  outId: number;
  rootOut: number;
  outIdx: number;
}

function planKey(id: string | number, planId: string) {
  return `${id}::${planId}`;
}

export function usePlanner(managerId: number | null, isPremium: boolean) {
  const maxPlans = isPremium ? PRO_MAX_PLANS : FREE_MAX_PLANS;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<PlannerSnapshot | null>(null);
  const [playersInfo, setPlayersInfo] = useState<PlayersInfo | null>(null);
  const [extendedInfo, setExtendedInfo] = useState<Record<string, unknown> | null>(null);
  const [fdr, setFdr] = useState<unknown>(null);
  const [fdrRatingsBase, setFdrRatingsBase] = useState<Record<string, unknown> | null>(null);
  const [fixturesNames, setFixturesNames] = useState<unknown>(null);
  const [teamNums, setTeamNums] = useState<Record<string | number, number> | null>(null);
  const [projectedFixturesDiffer, setProjectedFixturesDiffer] = useState(false);
  const [useProjectedFixtures, setUseProjectedFixtures] = useState(true);

  const [weeks, setWeeks] = useState<WeeksMap>({});
  const [gw, setGw] = useState<number | null>(null);
  const [bankOverrides, setBankOverrides] = useState<Record<number | string, number>>({});

  const [plans, setPlans] = useState<PlanMeta[]>([]);
  const [activePlanId, setActivePlanId] = useState(DEFAULT_PLAN_ID);

  const [fdrOverrides, setFdrOverrides] = useState<Record<string, number>>({});
  const [useCustomFdr, setUseCustomFdr] = useState(false);
  const [fdrLiveDraft, setFdrLiveDraft] = useState<Record<string, number> | null>(null);

  const [showMinis, setShowMinis] = useState(true);
  const [showPredictedEo, setShowPredictedEo] = useState(true);
  const [predictedEos, setPredictedEos] = useState<Record<string, number> | null>(null);
  const [zoom, setZoomState] = useState(1);
  const [affordableOnly, setAffordableOnly] = useState(true);

  const [transferMode, setTransferMode] = useState<TransferMode | null>(null);
  const [marketOpen, setMarketOpen] = useState(false);
  const [benchFrom, setBenchFrom] = useState<number | null>(null);

  const hydrateGenRef = useRef(0);
  const hydratedKeyRef = useRef<string | null>(null);
  const historyRef = useRef<{ gw: number; action: unknown; snapshot: WeeksMap }[]>([]);
  const [historyLen, setHistoryLen] = useState(0);
  const predEoPrefReady = useRef(false);
  const initialFocusDone = useRef(false);

  const weeksRef = useRef(weeks);
  const gwRef = useRef(gw);
  const bankOverridesRef = useRef(bankOverrides);
  useEffect(() => {
    weeksRef.current = weeks;
  }, [weeks]);
  useEffect(() => {
    gwRef.current = gw;
  }, [gw]);
  useEffect(() => {
    if (gw != null && gw > 38) setGw(38);
  }, [gw]);
  useEffect(() => {
    bankOverridesRef.current = bankOverrides;
  }, [bankOverrides]);

  const types = playersInfo?.types || {};
  const costs = playersInfo?.costs || {};
  const players = playersInfo?.players || {};
  const teamNameByPid = playersInfo?.teams || {};

  const baseGwNum = useMemo(
    () => Number(snapshot?.base_gw || snapshot?.gw || snapshot?.start_gw || 1),
    [snapshot]
  );
  const minGw = baseGwNum || 1;
  const allGwCount = useMemo(() => {
    const ks = keysNum(weeks);
    return ks.length ? Math.max(...ks) : minGw;
  }, [weeks, minGw]);
  const maxGw = Math.max(allGwCount, minGw);

  const current: WeekState | null = gw != null ? weeks[gw] || null : null;

  const setZoom = useCallback((z: number | ((prev: number) => number)) => {
    setZoomState((prev) => {
      const next = typeof z === 'function' ? z(prev) : z;
      const clamped = Math.max(0.75, Math.min(1.75, Number(next) || 1));
      saveZoom(clamped);
      return clamped;
    });
  }, []);

  // Prefs hydrate
  useEffect(() => {
    setZoomState(loadZoom());
    setFdrOverrides(loadJsonPref(FDR_OVERRIDES_KEY, {}));
    setUseCustomFdr(loadBoolPref(FDR_CUSTOM_ENABLED_KEY, false));
    setAffordableOnly(loadBoolPref(MARKET_AFFORDABLE_KEY, true));
    // One-shot: turn both minis + xEO on for everyone (old prefs were exclusive)
    if (!loadBoolPref(PREF_BOTH_VISIBLE_MIGRATED, false)) {
      setShowMinis(true);
      setShowPredictedEo(true);
      saveBoolPref(PREF_MINIS_KEY, true);
      saveBoolPref(PREF_PRED_EO_KEY, true);
      saveBoolPref(PREF_BOTH_VISIBLE_MIGRATED, true);
    } else {
      setShowMinis(loadBoolPref(PREF_MINIS_KEY, true));
      setShowPredictedEo(loadBoolPref(PREF_PRED_EO_KEY, true));
    }
    predEoPrefReady.current = true;
    const useProj = loadBoolPref(USE_PROJECTED_FIXTURES_KEY, true);
    setUseProjectedFixtures(useProj);
  }, []);

  useEffect(() => {
    if (!predEoPrefReady.current) return;
    saveBoolPref(PREF_MINIS_KEY, showMinis);
  }, [showMinis]);
  useEffect(() => {
    if (!predEoPrefReady.current) return;
    saveBoolPref(PREF_PRED_EO_KEY, showPredictedEo);
  }, [showPredictedEo]);
  useEffect(() => {
    saveBoolPref(MARKET_AFFORDABLE_KEY, affordableOnly);
  }, [affordableOnly]);

  const persistFdrOverrides = useCallback((ov: Record<string, number>) => {
    setFdrOverrides(ov);
    saveJsonPref(FDR_OVERRIDES_KEY, ov);
  }, []);

  const persistUseCustomFdr = useCallback((on: boolean) => {
    setUseCustomFdr(on);
    saveBoolPref(FDR_CUSTOM_ENABLED_KEY, on);
  }, []);

  const setProjectedFixturesAndRefetch = useCallback(
    async (useProjected: boolean) => {
      if (!projectedFixturesDiffer) {
        setUseProjectedFixtures(false);
        return;
      }
      setUseProjectedFixtures(useProjected);
      saveBoolPref(USE_PROJECTED_FIXTURES_KEY, useProjected);
      try {
        const data = await fetchFdrGrid(useProjected);
        setFdr(data);
      } catch {
        /* keep previous */
      }
    },
    [projectedFixturesDiffer]
  );

  // Predicted EO for current GW — if none, auto-enable mini fixtures so kits still show fixtures
  useEffect(() => {
    let cancelled = false;
    const gwNum = Number(gw);
    if (!Number.isFinite(gwNum) || gwNum < 1) {
      setPredictedEos(null);
      return;
    }
    (async () => {
      const eos = await loadPredictedEos(gwNum);
      if (cancelled) return;
      setPredictedEos(eos);
      if (eos == null) setShowMinis(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [gw]);

  const pushHistory = useCallback(
    (action: unknown) => {
      if (gw == null) return;
      historyRef.current.push({
        gw,
        action,
        snapshot: JSON.parse(JSON.stringify(weeks)),
      });
      setHistoryLen(historyRef.current.length);
    },
    [gw, weeks]
  );

  const undoLast = useCallback(() => {
    const last = historyRef.current.pop();
    if (!last) return;
    setHistoryLen(historyRef.current.length);
    setWeeks(last.snapshot);
    setGw(last.gw);
  }, []);

  const patchWeekAndPropagate = useCallback(
    (
      gwNum: number,
      patch: Partial<WeekState>,
      opts: {
        propagateCapPid?: number;
        propagateBenchOrder?: boolean;
        propagateRosterSwap?: { from: number; to: number };
      } = {}
    ) => {
      setWeeks((prev) => {
        const baseWeek = prev?.[gwNum] || ({} as WeekState);
        const merged = ensureCapViceValid({ ...baseWeek, ...patch } as WeekState) as WeekState;
        const candidate: WeeksMap = { ...(prev || {}), [gwNum]: merged };

        const prevChip = baseWeek?.chip || null;
        const nextChip = merged?.chip || null;
        const fhJustActivated = prevChip !== 'freehit' && nextChip === 'freehit';
        if (fhJustActivated) {
          for (const k of keysNum(candidate).filter((k) => k > gwNum)) {
            delete candidate[k];
          }
        }

        const isFH = (merged?.chip ?? baseWeek?.chip) === 'freehit';

        if (!isFH && opts.propagateCapPid != null) {
          const pid = opts.propagateCapPid;
          for (const k of keysNum(candidate)
            .filter((x) => x > gwNum)
            .sort((a, b) => a - b)) {
            const w = candidate[k];
            if (!w) continue;
            const xi = (w.picks || []).slice(0, 11);
            if (!xi.includes(pid)) continue;
            const nextVice = w.vice === pid ? (xi.find((p) => p !== pid) ?? w.vice) : w.vice;
            candidate[k] = { ...w, cap: pid, vice: nextVice };
          }
        }

        if (!isFH && opts.propagateBenchOrder) {
          const srcPicks = (merged?.picks || []).slice();
          const srcBench = srcPicks.slice(11);
          const pref = new Map(srcBench.map((p, i) => [p, i]));
          for (const k of keysNum(candidate)
            .filter((x) => x > gwNum)
            .sort((a, b) => a - b)) {
            const w = candidate[k];
            if (!w) continue;
            const picks = (w.picks || []).slice();
            const xi = picks.slice(0, 11);
            let bench = picks.slice(11);
            const gk = bench.find((p) => types?.[p] === 1);
            const nonGk = bench
              .filter((p) => types?.[p] !== 1)
              .sort((a, b) => (pref.get(a) ?? 1e9) - (pref.get(b) ?? 1e9));
            bench = gk ? [gk, ...nonGk] : nonGk;
            candidate[k] = { ...w, picks: xi.concat(bench) };
          }
        }

        if (opts.propagateRosterSwap?.from != null && opts.propagateRosterSwap?.to != null) {
          const { from, to } = opts.propagateRosterSwap;
          for (const k of keysNum(candidate)
            .filter((x) => x > gwNum)
            .sort((a, b) => a - b)) {
            const w = candidate[k];
            if (!w) continue;
            let changed = false;
            if (Array.isArray(w.picks) && w.picks.length) {
              const nextPicks = w.picks.slice();
              const idx = nextPicks.indexOf(from);
              if (idx >= 0) {
                nextPicks[idx] = to;
                candidate[k] = { ...w, picks: nextPicks };
                changed = true;
              }
            }
            if (Array.isArray(w.transfers) && w.transfers.length) {
              const remapped = w.transfers.map(([outId, inId]) => [
                String(outId) === String(from) ? to : outId,
                inId,
              ]) as TransferPair[];
              const changedTransfers = remapped.some(
                (p, i) => p[0] !== w.transfers[i][0] || p[1] !== w.transfers[i][1]
              );
              if (changedTransfers) {
                candidate[k] = { ...(candidate[k] || w), transfers: remapped };
                changed = true;
              }
            }
            if (changed) {
              candidate[k] = ensureCapViceValid(candidate[k]) as WeekState;
            }
          }
        }

        return recomputeAll(candidate, snapshot, playersInfo, bankOverridesRef.current);
      });
    },
    [snapshot, playersInfo, types]
  );

  // Main hydrate
  useEffect(() => {
    if (!managerId) {
      setLoading(false);
      return;
    }
    const id = String(managerId);
    const gen = ++hydrateGenRef.current;
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError(null);
      hydratedKeyRef.current = null;
      initialFocusDone.current = false;
      try {
        const useProj = loadBoolPref(USE_PROJECTED_FIXTURES_KEY, true);
        const staticData = await loadPlannerStatic(useProj);
        if (cancelled || gen !== hydrateGenRef.current) return;

        setPlayersInfo(staticData.playersInfo);
        setExtendedInfo(staticData.extendedInfo);
        setFdr(staticData.fdr);
        setFdrRatingsBase(staticData.fdrRatings);
        setFixturesNames(staticData.fixturesNames);
        setTeamNums(staticData.teamNums);
        setProjectedFixturesDiffer(staticData.projectedFixturesDiffer);
        setUseProjectedFixtures(staticData.projectedFixturesDiffer && useProj);

        const snap = await loadPlannerSnapshot(id);
        if (cancelled || gen !== hydrateGenRef.current) return;
        setSnapshot(snap);

        let planList = loadPlans(id);
        // Trim to maxPlans for free users
        if (planList.length > maxPlans) {
          planList = planList.slice(0, maxPlans);
          savePlans(id, planList);
        }
        setPlans(planList);

        let active = loadActivePlanId(id);
        if (!planList.some((p) => p.id === active)) {
          active = planList[0]?.id || DEFAULT_PLAN_ID;
        }
        setActivePlanId(active);
        saveActivePlanId(id, active);

        const saved = loadPlannerState(id, active);
        if (saved?.weeks && Object.keys(saved.weeks).length) {
          const recomputed = recomputeAll(
            saved.weeks,
            snap,
            staticData.playersInfo,
            saved.bankOverrides
          );
          setWeeks(recomputed);
          const keys = keysNum(recomputed);
          const mn = keys.length ? Math.min(...keys) : Number(snap.base_gw || snap.gw || 1);
          const mx = keys.length ? Math.max(...keys) : mn;
          // On load, reset display GW to base_gw (mobile focus quirk)
          setGw(mn);
          setBankOverrides(saved.bankOverrides || {});
        } else {
          const seeded = seedFromSnapshot(snap);
          const recomputed = recomputeAll(seeded.weeks, snap, staticData.playersInfo);
          setWeeks(recomputed);
          setGw(seeded.gw);
          setBankOverrides({});
        }

        hydratedKeyRef.current = planKey(id, active);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load planner');
      } finally {
        if (!cancelled && gen === hydrateGenRef.current) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [managerId, maxPlans]);

  // Autosave
  useEffect(() => {
    if (!managerId || loading) return;
    if (hydratedKeyRef.current !== planKey(managerId, activePlanId)) return;
    if (!weeks || !Object.keys(weeks).length) return;
    savePlannerState(managerId, activePlanId, weeks, gw, bankOverrides);
  }, [managerId, activePlanId, weeks, gw, bankOverrides, loading]);

  // Flush on unmount / page hide
  useEffect(() => {
    const flush = () => {
      if (!managerId) return;
      if (hydratedKeyRef.current !== planKey(managerId, activePlanId)) return;
      if (!weeksRef.current || !Object.keys(weeksRef.current).length) return;
      savePlannerState(
        managerId,
        activePlanId,
        weeksRef.current,
        gwRef.current,
        bankOverridesRef.current
      );
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      flush();
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [managerId, activePlanId]);

  // Ensure week exists when navigating to a GW without saved state
  useEffect(() => {
    if (!weeks || gw == null || !snapshot) return;
    if (weeks[gw]) return;
    setWeeks((prev) =>
      recomputeAll({ ...prev, [gw]: prev[gw] || ({} as WeekState) }, snapshot, playersInfo, bankOverrides)
    );
  }, [weeks, gw, snapshot, playersInfo, bankOverrides]);

  // Hourly static refresh
  useEffect(() => {
    if (!managerId) return;
    const timer = setInterval(() => {
      (async () => {
        try {
          const staticData = await loadPlannerStatic(useProjectedFixtures);
          setPlayersInfo(staticData.playersInfo);
          setExtendedInfo(staticData.extendedInfo);
          setFdr(staticData.fdr);
          setFdrRatingsBase(staticData.fdrRatings);
          if (!snapshot) return;
          setWeeks((prev) => recomputeAll(prev, snapshot, staticData.playersInfo, bankOverridesRef.current));
        } catch {
          /* ignore */
        }
      })();
    }, STATIC_REFRESH_MS);
    return () => clearInterval(timer);
  }, [managerId, snapshot, useProjectedFixtures]);

  const switchToPlan = useCallback(
    async (planId: string) => {
      if (!managerId || !snapshot || !playersInfo) return;
      const id = String(managerId);
      if (
        hydratedKeyRef.current === planKey(id, activePlanId) &&
        weeks &&
        Object.keys(weeks).length
      ) {
        savePlannerState(id, activePlanId, weeks, gw, bankOverrides);
      }
      setLoading(true);
      hydratedKeyRef.current = null;
      const gen = ++hydrateGenRef.current;
      saveActivePlanId(id, planId);

      try {
        const saved = loadPlannerState(id, planId);
        if (gen !== hydrateGenRef.current) return;
        if (saved?.weeks && Object.keys(saved.weeks).length) {
          const recomputed = recomputeAll(
            saved.weeks,
            snapshot,
            playersInfo,
            saved.bankOverrides
          );
          setWeeks(recomputed);
          const keys = keysNum(recomputed);
          const mn = keys.length ? Math.min(...keys) : baseGwNum;
          setGw(mn);
          setBankOverrides(saved.bankOverrides || {});
        } else {
          const seeded = seedFromSnapshot(snapshot);
          const recomputed = recomputeAll(seeded.weeks, snapshot, playersInfo);
          setWeeks(recomputed);
          setGw(seeded.gw);
          setBankOverrides({});
        }
        setActivePlanId(planId);
        hydratedKeyRef.current = planKey(id, planId);
      } finally {
        if (gen === hydrateGenRef.current) setLoading(false);
      }
    },
    [managerId, activePlanId, weeks, gw, bankOverrides, snapshot, playersInfo, baseGwNum]
  );

  const createPlan = useCallback(
    (name: string) => {
      if (!managerId) return null;
      if (plans.length >= maxPlans) return null;
      const id = String(managerId);
      const newPlan: PlanMeta = { id: makePlanId(), name: name || `Plan ${plans.length + 1}`, createdAt: Date.now() };
      // Copy current state into new plan
      if (weeks && Object.keys(weeks).length) {
        savePlannerState(id, newPlan.id, weeks, gw, bankOverrides);
      }
      const next = [...plans, newPlan];
      setPlans(next);
      savePlans(id, next);
      return newPlan;
    },
    [managerId, plans, maxPlans, weeks, gw, bankOverrides]
  );

  const renamePlan = useCallback(
    (planId: string, name: string) => {
      if (!managerId) return;
      const next = plans.map((p) => (p.id === planId ? { ...p, name } : p));
      setPlans(next);
      savePlans(managerId, next);
    },
    [managerId, plans]
  );

  const deletePlan = useCallback(
    async (planId: string) => {
      if (!managerId || planId === DEFAULT_PLAN_ID) return;
      const id = String(managerId);
      deletePlannerState(id, planId);
      const next = plans.filter((p) => p.id !== planId);
      const ensured = next.length
        ? next
        : [{ id: DEFAULT_PLAN_ID, name: 'Main', createdAt: Date.now() }];
      setPlans(ensured);
      savePlans(id, ensured);
      if (activePlanId === planId) {
        await switchToPlan(ensured[0].id);
      }
    },
    [managerId, plans, activePlanId, switchToPlan]
  );

  // Chip helpers
  const chipsUsageHalf = useMemo(() => {
    const h1 = new Map<string, number[]>();
    const h2 = new Map<string, number[]>();
    for (const [gk, wk] of Object.entries(weeks || {})) {
      const gi = Number(gk);
      if (!wk?.chip) continue;
      const map = gi >= 20 ? h2 : h1;
      const arr = map.get(wk.chip) || [];
      arr.push(gi);
      map.set(wk.chip, arr);
    }
    return { h1, h2 };
  }, [weeks]);

  const baseChipAvail = useMemo(() => {
    const raw = snapshot?.chips_available || {};
    return {
      freehit: !!raw.freehit,
      wildcard: !!raw.wildcard,
      bboost: !!raw.bboost,
      '3xc': !!raw['3xc'],
    };
  }, [snapshot]);

  const chipBaseAvailForGW = useCallback(
    (code: string, gwNum: number) => {
      if (Number(gwNum) === 1 && code !== 'bboost' && code !== '3xc') return false;
      return !!baseChipAvail[code as keyof typeof baseChipAvail];
    },
    [baseChipAvail]
  );

  const chipIsSelectable = useCallback(
    (code: string, gwNum: number) => {
      if (!chipBaseAvailForGW(code, gwNum)) return false;
      const half = gwNum >= 20 ? 'h2' : 'h1';
      const used = (chipsUsageHalf[half].get(code) || []).some((g) => g !== gwNum);
      return !used;
    },
    [chipBaseAvailForGW, chipsUsageHalf]
  );

  const chipStatusLabel = useCallback(
    (code: string, gwNum: number, onHere: boolean) => {
      if (Number(gwNum) === 1 && code !== 'bboost' && code !== '3xc') return 'N/A';
      if (!chipBaseAvailForGW(code, gwNum)) return 'USED';
      const half = gwNum >= 20 ? 'h2' : 'h1';
      const used = (chipsUsageHalf[half].get(code) || []).some((g) => g !== gwNum);
      if (used) return 'USED';
      return onHere ? 'ON' : '—';
    },
    [chipBaseAvailForGW, chipsUsageHalf]
  );

  const toggleChip = useCallback(
    (code: ChipCode) => {
      if (!code || gw == null) return;
      const w = weeks[gw];
      if (!w) return;
      const turningOn = w.chip !== code;
      if (turningOn && !chipIsSelectable(code, gw)) return;
      const on = w.chip === code;
      pushHistory({ type: 'toggle-chip', code });
      patchWeekAndPropagate(gw, { chip: on ? null : code });
    },
    [gw, weeks, chipIsSelectable, pushHistory, patchWeekAndPropagate]
  );

  const beginTransferFor = useCallback(
    (pid: number) => {
      if (gw == null) return;
      const w = weeks?.[gw] || ({} as WeekState);
      const rootOut = rootOutFor(pid, w.transfers || []);
      setTransferMode({
        outId: pid,
        rootOut,
        outIdx: (w.picks || []).indexOf(pid),
      });
      setMarketOpen(true);
    },
    [gw, weeks]
  );

  const closeMarket = useCallback(() => {
    setMarketOpen(false);
    setTransferMode(null);
  }, []);

  const doTransfer = useCallback(
    (inPid: number) => {
      if (gw == null || !transferMode) return;
      const w = weeks[gw];
      if (!w) return;
      const outPidRoot = transferMode.rootOut ?? transferMode.outId;
      const outPidShown = transferMode.outId;
      const outIdx = transferMode.outIdx ?? (w.picks || []).indexOf(outPidShown);

      const appended: TransferPair[] = [...(w.transfers || []), [outPidRoot, inPid]];
      const collapsed = collapseTransfers(appended);
      const nextPicks = (w.picks || []).slice();
      if (outIdx >= 0) nextPicks[outIdx] = inPid;

      pushHistory({ type: 'transfer', outPid: outPidShown, inPid });
      const isFH = w.chip === 'freehit';
      patchWeekAndPropagate(
        gw,
        { picks: nextPicks, transfers: collapsed },
        isFH ? {} : { propagateRosterSwap: { from: outPidShown, to: inPid } }
      );
      closeMarket();
    },
    [gw, weeks, transferMode, pushHistory, patchWeekAndPropagate, closeMarket]
  );

  const setCaptain = useCallback(
    (pid: number) => {
      if (gw == null) return;
      const w = weeks[gw];
      if (!w) return;
      if (!w.picks.slice(0, 11).includes(pid)) return;
      pushHistory({ type: 'set-captain', pid });
      const next = { ...w, cap: pid };
      if (next.vice === pid) {
        next.vice = w.picks.slice(0, 11).find((p) => p !== pid) ?? next.vice;
      }
      const isFH = w.chip === 'freehit';
      patchWeekAndPropagate(gw, ensureCapViceValid(next) as WeekState, isFH ? {} : { propagateCapPid: pid });
    },
    [gw, weeks, pushHistory, patchWeekAndPropagate]
  );

  const setVice = useCallback(
    (pid: number) => {
      if (gw == null) return;
      const w = weeks[gw];
      if (!w) return;
      if (!w.picks.slice(0, 11).includes(pid)) return;
      pushHistory({ type: 'set-vice', pid });
      const next = { ...w, vice: pid };
      if (next.cap === pid) {
        next.cap = w.picks.slice(0, 11).find((p) => p !== pid) ?? next.cap;
      }
      const isFH = w.chip === 'freehit';
      patchWeekAndPropagate(gw, ensureCapViceValid(next) as WeekState, isFH ? {} : undefined);
    },
    [gw, weeks, pushHistory, patchWeekAndPropagate]
  );

  const startBenchSwap = useCallback(
    (pid: number) => {
      setBenchFrom((prev) => (prev === pid ? null : pid));
    },
    []
  );

  const completeBenchSwap = useCallback(
    (targetPid: number) => {
      if (gw == null || benchFrom == null) return;
      const w = weeks[gw];
      if (!w) return;
      const picks = w.picks.slice();
      const xi = picks.slice(0, 11);
      const bn = picks.slice(11);
      const fromXi = xi.indexOf(benchFrom);
      const fromBn = bn.indexOf(benchFrom);
      const toXi = xi.indexOf(targetPid);
      const toBn = bn.indexOf(targetPid);

      if (fromXi >= 0 && toBn >= 0) {
        const nextXI = xi.slice();
        nextXI[fromXi] = targetPid;
        if (!isValidXI(nextXI, types)) {
          setBenchFrom(null);
          return;
        }
        const nextBn = bn.slice();
        nextBn[toBn] = benchFrom;
        pushHistory({ type: 'bench-swap', from: benchFrom, to: targetPid });
        patchWeekAndPropagate(gw, { picks: nextXI.concat(nextBn) }, { propagateBenchOrder: true });
        setBenchFrom(null);
        return;
      }
      if (fromBn >= 0 && toXi >= 0) {
        const nextXI = xi.slice();
        nextXI[toXi] = benchFrom;
        if (!isValidXI(nextXI, types)) {
          setBenchFrom(null);
          return;
        }
        const nextBn = bn.slice();
        nextBn[fromBn] = targetPid;
        pushHistory({ type: 'bench-swap', from: benchFrom, to: targetPid });
        patchWeekAndPropagate(gw, { picks: nextXI.concat(nextBn) }, { propagateBenchOrder: true });
        setBenchFrom(null);
        return;
      }
      if (fromBn >= 0 && toBn >= 0) {
        if (types?.[benchFrom] === 1 || types?.[targetPid] === 1) {
          setBenchFrom(null);
          return;
        }
        if (fromBn === 0 || toBn === 0) {
          setBenchFrom(null);
          return;
        }
        const nextBn = bn.slice();
        nextBn[fromBn] = targetPid;
        nextBn[toBn] = benchFrom;
        pushHistory({ type: 'bench-swap', from: benchFrom, to: targetPid });
        patchWeekAndPropagate(gw, { picks: xi.concat(nextBn) }, { propagateBenchOrder: true });
        setBenchFrom(null);
      }
    },
    [gw, weeks, benchFrom, types, pushHistory, patchWeekAndPropagate]
  );

  const isValidSwapTarget = useCallback(
    (targetPid: number) => {
      if (gw == null || benchFrom == null) return false;
      const w = weeks[gw];
      if (!w) return false;
      const picks = w.picks || [];
      const xi = picks.slice(0, 11);
      const bn = picks.slice(11);
      const fromXi = xi.indexOf(benchFrom);
      const fromBn = bn.indexOf(benchFrom);
      const toXi = xi.indexOf(targetPid);
      const toBn = bn.indexOf(targetPid);
      if (fromXi >= 0 && toBn >= 0) {
        const nextXI = xi.slice();
        nextXI[fromXi] = targetPid;
        return isValidXI(nextXI, types);
      }
      if (fromBn >= 0 && toXi >= 0) {
        const nextXI = xi.slice();
        nextXI[toXi] = benchFrom;
        return isValidXI(nextXI, types);
      }
      if (fromBn >= 0 && toBn >= 0) {
        if (types?.[benchFrom] === 1 || types?.[targetPid] === 1) return false;
        return fromBn > 0 && toBn > 0;
      }
      return false;
    },
    [gw, weeks, benchFrom, types]
  );

  const applyResetFromGW = useCallback(
    (targetGw: number, snap: PlannerSnapshot | null) => {
      if (!snap) return;
      pushHistory({ type: 'reset-from-gw', gw: targetGw });
      setWeeks((prev) => {
        const candidate = { ...prev };
        for (const k of Object.keys(candidate)) {
          if (Number(k) >= targetGw) delete candidate[Number(k)];
        }
        const prunedOverrides = Object.fromEntries(
          Object.entries(bankOverridesRef.current || {}).filter(([g]) => Number(g) < targetGw)
        );
        setBankOverrides(prunedOverrides);
        const remainingKeys = keysNum(candidate);
        if (remainingKeys.length === 0) {
          const seeded = seedFromSnapshot(snap);
          return recomputeAll(seeded.weeks, snap, playersInfo, prunedOverrides);
        }
        return recomputeAll(candidate, snap, playersInfo, prunedOverrides);
      });
      setGw(targetGw);
    },
    [pushHistory, playersInfo]
  );

  const resetFromGW = useCallback(
    async (targetGw: number) => {
      if (!managerId || !snapshot) return;
      const snapGw = Number(snapshot?.base_gw || snapshot?.gw || snapshot?.start_gw || 0);
      const isLateSeason =
        targetGw === 38 || targetGw === 39 || snapGw === 38 || snapGw === 39;
      const isGw1Reset = targetGw === 1 || snapGw === 1;
      if (!isLateSeason && !isGw1Reset) {
        applyResetFromGW(targetGw, snapshot);
        return;
      }
      try {
        setLoading(true);
        if (isGw1Reset && !isLateSeason) {
          const lastForce = Number(lsGet(SNAP_FORCE_GW1_KEY(managerId)) || 0);
          if (Date.now() - lastForce < GW1_RESET_FORCE_TTL_MS) {
            applyResetFromGW(targetGw, snapshot);
            return;
          }
        }
        const snap = await loadPlannerSnapshot(managerId, { force: true });
        setSnapshot(snap);
        if (isGw1Reset) lsSet(SNAP_FORCE_GW1_KEY(managerId), String(Date.now()));
        applyResetFromGW(targetGw, snap);
      } catch {
        applyResetFromGW(targetGw, snapshot);
      } finally {
        setLoading(false);
      }
    },
    [managerId, snapshot, applyResetFromGW]
  );

  const setSellOverride = useCallback(
    (pid: number, tenths: number | null) => {
      if (gw == null) return;
      const w = weeks[gw];
      if (!w) return;
      const next = { ...(w.sellOverrides || {}) };
      if (tenths == null) delete next[pid];
      else next[pid] = tenths;
      pushHistory({ type: 'sell-override', pid, tenths });
      patchWeekAndPropagate(gw, { sellOverrides: next });
    },
    [gw, weeks, pushHistory, patchWeekAndPropagate]
  );

  const setBankOverride = useCallback(
    (gwNum: number, tenths: number | null) => {
      setBankOverrides((prev) => {
        const next = { ...prev };
        if (tenths == null) delete next[gwNum];
        else next[gwNum] = tenths;
        setWeeks((w) => recomputeAll(w, snapshot, playersInfo, next));
        return next;
      });
    },
    [snapshot, playersInfo]
  );

  const goPrevGw = useCallback(() => {
    setGw((g) => (g != null && g > minGw ? g - 1 : g));
  }, [minGw]);

  const goNextGw = useCallback(() => {
    setGw((g) => {
      if (g == null) return g;
      const next = g + 1;
      if (next > 38) return g;
      // Ensure week exists by extending
      setWeeks((prev) => {
        if (prev[next]) return prev;
        return recomputeAll({ ...prev, [next]: {} as WeekState }, snapshot, playersInfo, bankOverridesRef.current);
      });
      return next;
    });
  }, [snapshot, playersInfo]);

  const getSellPriceTenths = useCallback(
    (pid: number) => {
      const o = current?.sellOverrides?.[pid];
      if (typeof o === 'number') return o;
      const now = Number(costs?.[pid] || 0);
      const bv = Number((current?.bought || {})[pid] || 0);
      return sellPrice(now, bv);
    },
    [current, costs]
  );

  const displayRows = useMemo(
    () => rowsForDisplay(current?.picks || [], current?.chip || null, types),
    [current, types]
  );

  const newInsSet = useMemo(() => new Set(current?.newIns || []), [current?.newIns]);

  const teamOf = useCallback(
    (pid: number) => teamNameByPid?.[pid] || teamNameByPid?.[String(pid)] || null,
    [teamNameByPid]
  );

  const templateRating = useMemo(() => {
    if (!predictedEos || !playersInfo || !current) return null;
    const picks = (current.picks || []).map(Number);
    const xiSet = new Set(picks.slice(0, 11));
    const tcOn = current.chip === '3xc';
    const capId = current.cap != null ? Number(current.cap) : null;
    const yourDanger = sumXDanger(predictedEos, (pid) =>
      exposureMulFor(pid, xiSet, capId, tcOn)
    );
    let budgetTenths = Number(current.bank || 0);
    for (const pid of picks) {
      budgetTenths += Number(getSellPriceTenths(pid) || costs?.[pid] || 0);
    }
    if (!(budgetTenths >= 800)) budgetTenths = 1000;
    const optMin = estimateMinXDanger({
      predictedEos,
      types,
      costs,
      teams: teamNameByPid,
      extendedInfo,
      budgetTenths,
      allowTc: tcOn,
    });
    const optMax = estimateMaxXDanger({
      predictedEos,
      types,
      costs,
      teams: teamNameByPid,
      extendedInfo,
      budgetTenths,
      allowTc: tcOn,
    });
    if (!optMin || !optMax) return null;
    const minDanger = Math.max(0, optMin.minDanger);
    const maxDanger = Math.max(minDanger, optMax.maxDanger);
    const yours = Math.max(0, yourDanger);
    const span = maxDanger - minDanger;
    let pct = span <= 1e-9 ? 100 : ((maxDanger - yours) / span) * 100;
    pct = Math.max(0, Math.min(100, pct));
    let emoji = '🎲';
    if (pct >= 85) emoji = '😴';
    else if (pct >= 70) emoji = '⚖️';
    return { pct, dangerPct: yours * 100, emoji, budget: budgetTenths / 10 };
  }, [
    predictedEos,
    playersInfo,
    current,
    types,
    costs,
    teamNameByPid,
    extendedInfo,
    getSellPriceTenths,
  ]);

  const refresh = useCallback(async () => {
    if (!managerId) return;
    setLoading(true);
    try {
      const snap = await loadPlannerSnapshot(managerId, { force: true });
      setSnapshot(snap);
      setWeeks((prev) => recomputeAll(prev, snap, playersInfo, bankOverrides));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Refresh failed');
    } finally {
      setLoading(false);
    }
  }, [managerId, playersInfo, bankOverrides]);

  const toggleShowMinis = useCallback((on: boolean) => {
    setShowMinis(on);
  }, []);
  const toggleShowPredictedEo = useCallback((on: boolean) => {
    setShowPredictedEo(on);
  }, []);

  return {
    loading,
    error,
    snapshot,
    playersInfo,
    extendedInfo,
    fdr,
    fdrRatingsBase,
    fixturesNames,
    teamNums,
    projectedFixturesDiffer,
    useProjectedFixtures,
    setProjectedFixturesAndRefetch,
    weeks,
    gw,
    setGw,
    minGw,
    maxGw,
    bankOverrides,
    setBankOverride,
    plans,
    activePlanId,
    maxPlans,
    switchToPlan,
    createPlan,
    renamePlan,
    deletePlan,
    current,
    displayRows,
    newInsSet,
    types,
    costs,
    players,
    teamOf,
    teamNumsMap: teamNums,
    fdrOverrides,
    persistFdrOverrides,
    useCustomFdr,
    persistUseCustomFdr,
    fdrLiveDraft,
    setFdrLiveDraft,
    showMinis,
    showPredictedEo,
    toggleShowMinis,
    toggleShowPredictedEo,
    predictedEos,
    zoom,
    setZoom,
    affordableOnly,
    setAffordableOnly,
    transferMode,
    marketOpen,
    beginTransferFor,
    closeMarket,
    doTransfer,
    benchFrom,
    startBenchSwap,
    completeBenchSwap,
    isValidSwapTarget,
    setCaptain,
    setVice,
    toggleChip,
    chipIsSelectable,
    chipStatusLabel,
    resetFromGW,
    resetFromCurrentGW: () => gw != null && resetFromGW(gw),
    setSellOverride,
    getSellPriceTenths,
    goPrevGw,
    goNextGw,
    undoLast,
    canUndo: historyLen > 0,
    templateRating,
    refresh,
    patchWeekAndPropagate,
    applyTransfersToUserOrder,
  };
}

export type UsePlannerReturn = ReturnType<typeof usePlanner>;
