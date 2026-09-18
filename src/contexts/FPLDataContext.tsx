import { createContext, useContext, ReactNode, useState, useEffect, useMemo, useCallback } from 'react';
import type { FPLData } from '@/types/fpl-data';
import type { FlaskDCT, PlayersJSON, TeamsJSON, TypesJSON, Top10kOwnership, LocalOwnership, EliteOwnership } from '@/types/flask-dct';
import { transformFlaskDCTToFPLData } from '@/services/fpl-data-transformer';
import { initializeStaticData, fetchLocalOwnership } from '@/services/fpl-static-data';
import { normalizeOwnershipRecord } from '@/lib/eo-utils';
import {
  fetchEventsDistilled as fetchEventsDistilledLive,
  fetchCalcPoints,
} from '@/services/fpl-live-data';
import { fetchGamesFromAPI, convertApiGamesToLegacyFormat } from '@/services/games-api';
import {
  decideDCTSource,
  saveCachedDCT,
  fetchVersion,
  consumeDctLoadForceNetwork,
  isIncompleteDCT,
} from '@/services/dct-cache';
import {
  confirmGw1IdEntry,
  isAwaitingGw1Id as readAwaitingGw1Id,
  recordSeenCurgw,
  setAwaitingGw1Id,
  shouldForceIdOnGw1Flip,
} from '@/lib/gw1-id-gate';

// Constants
const FPL_MANAGER_ID_KEY = 'fpl_manager_id';
/** Poll interval while livedata is rebuilding post-deadline */
const UPDATING_POLL_MS = 15_000;

interface FPLDataContextValue {
  data: FPLData | null;
  isLoading: boolean;
  error: string | null;
  /** True while version.json updating=1 or DCT is empty/incomplete */
  isUpdating: boolean;
  /**
   * True when GW flipped to 1 in this browser (last seen ≠ 1) and user must
   * re-enter FPL ID before rank data is shown. Preseason alone does not set this.
   */
  awaitingGw1Id: boolean;
  managerId: number | null;
  needsOnboarding: boolean;
  rawDCT: object | null;
  refreshData: () => void;
  loadManager: (id: number, options?: { persist?: boolean }) => Promise<void>;
  restoreStoredManager: () => Promise<void>;
  clearManagerId: () => void;
  /** Stored ID for prefilling the GW1 re-entry form (may exist while managerId is null) */
  storedManagerIdHint: number | null;
  staticData: {
    players: PlayersJSON;
    teams: TeamsJSON;
    types: TypesJSON;
    top10k: Top10kOwnership;
    local: LocalOwnership;
    elite: EliteOwnership;
  } | null;
  flaskDCT: FlaskDCT | null;
  /** Raw games array from api/games.json for What-If simulator (game[12]/[13] = stats rows) */
  rawGames: unknown[];
}

const defaultContextValue: FPLDataContextValue = {
  data: null,
  isLoading: false,
  error: null,
  isUpdating: false,
  awaitingGw1Id: false,
  managerId: null,
  needsOnboarding: true,
  rawDCT: null,
  refreshData: () => {
    // no-op when provider isn't mounted
  },
  loadManager: async () => {
    // no-op when provider isn't mounted
  },
  restoreStoredManager: async () => {
    // no-op when provider isn't mounted
  },
  clearManagerId: () => {
    // no-op when provider isn't mounted
  },
  storedManagerIdHint: null,
  staticData: null,
  flaskDCT: null,
  rawGames: [],
};

const FPLDataContext = createContext<FPLDataContextValue>(defaultContextValue);

interface FPLDataProviderProps {
  children: ReactNode;
}

// Read manager ID from localStorage
function getStoredManagerId(): number | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(FPL_MANAGER_ID_KEY);
  if (!stored) return null;
  const parsed = parseInt(stored, 10);
  return isNaN(parsed) || parsed <= 0 ? null : parsed;
}

// Save manager ID to localStorage
function saveManagerId(id: number): void {
  localStorage.setItem(FPL_MANAGER_ID_KEY, String(id));
}

// Clear manager ID from localStorage
function removeManagerId(): void {
  localStorage.removeItem(FPL_MANAGER_ID_KEY);
}

export function FPLDataProvider({ children }: FPLDataProviderProps) {
  const [awaitingGw1Id, setAwaitingGw1IdState] = useState(() => readAwaitingGw1Id());
  const [currentManagerId, setCurrentManagerId] = useState<number | null>(() =>
    readAwaitingGw1Id() ? null : getStoredManagerId()
  );
  const [data, setData] = useState<FPLData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [staticData, setStaticData] = useState<FPLDataContextValue['staticData']>(null);
  const [flaskDCT, setFlaskDCT] = useState<FlaskDCT | null>(null);
  const [rawDCT, setRawDCT] = useState<object | null>(null);
  const [rawGames, setRawGames] = useState<unknown[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  /** Prefill EnterIdScreen after a failed load (corrupt/invalid ID) */
  const [failedManagerIdHint, setFailedManagerIdHint] = useState<number | null>(null);

  // Determine if onboarding is needed (no stored ID)
  const needsOnboarding = currentManagerId === null && !hasLoadedOnce;

  // Fetch DCT directly from API (no CORS proxy needed per user confirmation)
  const fetchDCTFromAPI = async (id: number): Promise<FlaskDCT> => {
    const apiUrl = `https://www.livefpl.net/livefplapi/${id}`;
    
    const response = await fetch(apiUrl, {
      headers: { 'Accept': 'application/json' }
    });
    
    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(`Manager ID ${id} not found. Please check and try again.`);
      }
      throw new Error(`Failed to load data (${response.status}). Please try again.`);
    }
    
    return response.json();
  };

  const loadData = useCallback(async (forManagerId?: number, options?: { persist?: boolean }) => {
    const targetId = forManagerId ?? currentManagerId;
    const persist = options?.persist !== false;
    
    if (!targetId) {
      // No manager ID, don't try to load
      setHasLoadedOnce(true);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      let dct: FlaskDCT;
      let versionGen = 0;

      try {
        const forceNetwork = consumeDctLoadForceNetwork();
        const decision = await decideDCTSource(targetId, { forceNetwork });
        versionGen = decision.versionGen;

        // Post-deadline rebuild: API returns {} — show Updating UI, do not transform
        if (decision.updating) {
          setIsUpdating(true);
          setData(null);
          setRawDCT(null);
          setFlaskDCT(null);
          setError(null);
          return;
        }

        if (decision.useCache && decision.cachedDct) {
          dct = decision.cachedDct;
        } else {
          dct = await fetchDCTFromAPI(targetId);
          if (isIncompleteDCT(dct)) {
            setIsUpdating(true);
            setData(null);
            setRawDCT(dct && typeof dct === 'object' ? dct : null);
            setFlaskDCT(null);
            setError(null);
            return;
          }
          saveCachedDCT(targetId, dct, versionGen);
        }
      } catch (versionErr) {
        console.warn('[FPL] Version check failed, fetching from API:', versionErr);
        dct = await fetchDCTFromAPI(targetId);
        if (isIncompleteDCT(dct)) {
          setIsUpdating(true);
          setData(null);
          setRawDCT(dct && typeof dct === 'object' ? dct : null);
          setFlaskDCT(null);
          setError(null);
          return;
        }
        try {
          const v = await fetchVersion();
          if (Number(v.updating) === 1) {
            setIsUpdating(true);
            setData(null);
            setError(null);
            return;
          }
          saveCachedDCT(targetId, dct, v.gen);
        } catch {
          // Skip cache save if version still fails
        }
      }

      if (isIncompleteDCT(dct)) {
        setIsUpdating(true);
        setData(null);
        setRawDCT(dct && typeof dct === 'object' ? dct : null);
        setFlaskDCT(null);
        setError(null);
        return;
      }

      // Season rollover: browser last saw GW≠1, now DCT is GW1 → ask for ID, do not show rank yet.
      // Preseason alone does not trigger this (only curgw === 1 after a prior non-1 GW).
      const curgw = typeof dct.curgw === 'number' ? dct.curgw : 0;
      if (shouldForceIdOnGw1Flip(curgw)) {
        setAwaitingGw1Id(true);
        setAwaitingGw1IdState(true);
        setCurrentManagerId(null);
        setData(null);
        setRawDCT(null);
        setFlaskDCT(null);
        setError(null);
        setIsUpdating(false);
        return;
      }

      setIsUpdating(false);
      
      // Store raw DCT for debug display
      setRawDCT(dct);
      setFlaskDCT(dct);
      
      // Save to localStorage only when persist is true (e.g. from button, not from URL)
      if (persist) {
        saveManagerId(targetId);
      }
      
      const [staticResult, localOwnership, calcPoints, eventsDistilled, apiGamesRaw] = await Promise.all([
        initializeStaticData(),
        dct.local
          ? Promise.resolve(dct.local as unknown as LocalOwnership)
          : fetchLocalOwnership(typeof dct.idx === 'number' ? dct.idx : 0),
        fetchCalcPoints(dct.curgw),
        fetchEventsDistilledLive(dct.curgw),
        dct.cache ? fetchGamesFromAPI(dct.cache) : Promise.resolve([]),
      ]);

      // Build combined static data with DCT overrides for ownership.
      // Normalize all EO values (API may send decimal or percentage) for consistent use.
      const combinedStaticData = {
        ...staticResult,
        local: normalizeOwnershipRecord(localOwnership || {}) as LocalOwnership,
        top10k: normalizeOwnershipRecord(
          dct.top10k
            ? Object.fromEntries(Object.entries(dct.top10k).map(([k, v]) => [String(k), Number(v) || 0]))
            : staticResult.top10k
        ) as Top10kOwnership,
        elite: normalizeOwnershipRecord(
          dct.elite
            ? Object.fromEntries(Object.entries(dct.elite).map(([k, v]) => [String(k), Number(v) || 0]))
            : staticResult.elite
        ) as EliteOwnership,
      };

      setStaticData(combinedStaticData);

      // Games: prefer api/games.json (with cache) over dct.games
      let gamesForTransformer: Array<{ h: string; a: string; hs: number; as: number; st: string; [key: string]: unknown }> = [];
      if (apiGamesRaw.length > 0) {
        setRawGames(apiGamesRaw);
        gamesForTransformer = convertApiGamesToLegacyFormat(apiGamesRaw, combinedStaticData.players, combinedStaticData.types);
      } else if (dct.games) {
        try {
          gamesForTransformer = typeof dct.games === 'string' ? JSON.parse(dct.games) : dct.games;
          setRawGames([]); // dct.games is legacy format, no raw for WhatIf
        } catch (e) {
          console.warn('[FPL] Failed to parse dct.games:', e);
        }
      } else {
        setRawGames([]);
      }

      // Transform DCT to FPLData - predictions from https://livefpl.us/prediction.json (keys = player id strings)
      const transformedData = transformFlaskDCTToFPLData(dct, {
        ...combinedStaticData,
        predictions: combinedStaticData.predictions ?? {},
      }, {
        calcPoints,
        games: gamesForTransformer as any,
        eventsDistilled,
      });
      setData(transformedData);
      recordSeenCurgw(curgw);
      setFailedManagerIdHint(null);
      setError(null);

    } catch (e) {
      console.error('[FPL] Error loading data:', e);
      const message = e instanceof Error ? e.message : 'Failed to load FPL data';
      setIsUpdating(false);
      setError(message);
      setData(null);
      setRawDCT(null);
      setFlaskDCT(null);
      // Keep stored ID so user can retry or change it — do not force re-onboarding on transient errors
      setFailedManagerIdHint(targetId);
      throw (e instanceof Error ? e : new Error(message));
    } finally {
      setIsLoading(false);
      setHasLoadedOnce(true);
    }
  }, [currentManagerId]);

  // Load a new manager by ID. Pass { persist: false } when loading from URL so it doesn't overwrite stored ID.
  const loadManager = useCallback(async (id: number, options?: { persist?: boolean }): Promise<void> => {
    // Explicit ID entry after GW1 flip (or normal onboarding) clears the gate
    if (readAwaitingGw1Id()) {
      confirmGw1IdEntry();
      setAwaitingGw1IdState(false);
    }
    setCurrentManagerId(id);
    setError(null);
    await loadData(id, options);
  }, [loadData]);

  // Restore manager from localStorage (used when visiting / without URL id)
  const restoreStoredManager = useCallback(async (): Promise<void> => {
    // Already waiting for GW1 ID re-entry — do not auto-load stored ID
    if (readAwaitingGw1Id()) {
      setAwaitingGw1IdState(true);
      setCurrentManagerId(null);
      setHasLoadedOnce(true);
      return;
    }
    const stored = getStoredManagerId();
    if (stored) {
      setCurrentManagerId(stored);
      try {
        await loadData(stored, { persist: true });
      } catch {
        // Keep stored ID; Index shows error + Change ID
      }
    } else {
      setCurrentManagerId(null);
      setHasLoadedOnce(true);
    }
  }, [loadData]);

  // Clear manager ID and reset to onboarding
  const clearManagerId = useCallback(() => {
    removeManagerId();
    setCurrentManagerId(null);
    setFailedManagerIdHint(null);
    setRawDCT(null);
    setFlaskDCT(null);
    setData(null);
    setHasLoadedOnce(false);
    setError(null);
    setIsUpdating(false);
  }, []);

  // Mark as loaded when no stored ID (Index handles all loading based on URL)
  useEffect(() => {
    if (!hasLoadedOnce && currentManagerId === null) {
      setHasLoadedOnce(true);
    }
  }, [hasLoadedOnce, currentManagerId]);

  // While livedata rebuilds, poll version/DCT until placeholder or full data arrives
  useEffect(() => {
    if (!isUpdating || !currentManagerId) return;
    const id = window.setInterval(() => {
      void loadData(currentManagerId).catch(() => {});
    }, UPDATING_POLL_MS);
    return () => window.clearInterval(id);
  }, [isUpdating, currentManagerId, loadData]);

  const contextValue = useMemo<FPLDataContextValue>(() => ({
    data,
    isLoading,
    error,
    isUpdating,
    awaitingGw1Id,
    managerId: currentManagerId,
    needsOnboarding: currentManagerId === null,
    rawDCT,
    refreshData: () => { void loadData().catch(() => {}); },
    loadManager,
    restoreStoredManager,
    clearManagerId,
    storedManagerIdHint: failedManagerIdHint ?? getStoredManagerId(),
    staticData,
    flaskDCT,
    rawGames,
  }), [data, isLoading, error, isUpdating, awaitingGw1Id, currentManagerId, rawDCT, loadData, loadManager, restoreStoredManager, clearManagerId, staticData, flaskDCT, rawGames, failedManagerIdHint]);

  return (
    <FPLDataContext.Provider value={contextValue}>
      {children}
    </FPLDataContext.Provider>
  );
}

export function useFPLData(): FPLData | null {
  const context = useContext(FPLDataContext);
  return context.data;
}

export function useFPLContext(): FPLDataContextValue {
  const context = useContext(FPLDataContext);
  return context;
}

// Export individual hooks for convenience
export function usePlayerData() {
  const data = useFPLData();
  return data.players;
}

export function useRankDetails() {
  const data = useFPLData();
  return data.rankDetails;
}

export function useMatchData() {
  const data = useFPLData();
  return { matches: data.matches, events: data.events, games: data.games };
}

export function useDifferentialsData() {
  const data = useFPLData();
  return { differentials: data.differentials, threats: data.threats };
}

export function useFlaskDCT() {
  const context = useContext(FPLDataContext);
  return context?.flaskDCT || null;
}

export function useStaticData() {
  const context = useContext(FPLDataContext);
  return context?.staticData || null;
}
