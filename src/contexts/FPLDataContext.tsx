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
import { decideDCTSource, saveCachedDCT, fetchVersion, consumeDctLoadForceNetwork } from '@/services/dct-cache';

// Constants
const FPL_MANAGER_ID_KEY = 'fpl_manager_id';

interface FPLDataContextValue {
  data: FPLData | null;
  isLoading: boolean;
  error: string | null;
  managerId: number | null;
  needsOnboarding: boolean;
  rawDCT: object | null;
  refreshData: () => void;
  loadManager: (id: number, options?: { persist?: boolean }) => Promise<void>;
  restoreStoredManager: () => Promise<void>;
  clearManagerId: () => void;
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
  const [currentManagerId, setCurrentManagerId] = useState<number | null>(() => getStoredManagerId());
  const [data, setData] = useState<FPLData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staticData, setStaticData] = useState<FPLDataContextValue['staticData']>(null);
  const [flaskDCT, setFlaskDCT] = useState<FlaskDCT | null>(null);
  const [rawDCT, setRawDCT] = useState<object | null>(null);
  const [rawGames, setRawGames] = useState<unknown[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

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
        if (decision.useCache && decision.cachedDct) {
          dct = decision.cachedDct;
        } else {
          dct = await fetchDCTFromAPI(targetId);
          saveCachedDCT(targetId, dct, versionGen);
        }
      } catch (versionErr) {
        console.warn('[FPL] Version check failed, fetching from API:', versionErr);
        dct = await fetchDCTFromAPI(targetId);
        try {
          const v = await fetchVersion();
          saveCachedDCT(targetId, dct, v.gen);
        } catch {
          // Skip cache save if version still fails
        }
      }
      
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

    } catch (e) {
      console.error('[FPL] Error loading data:', e);
      setError(e instanceof Error ? e.message : 'Failed to load FPL data');
      setData(null);
    } finally {
      setIsLoading(false);
      setHasLoadedOnce(true);
    }
  }, [currentManagerId]);

  // Load a new manager by ID. Pass { persist: false } when loading from URL so it doesn't overwrite stored ID.
  const loadManager = useCallback(async (id: number, options?: { persist?: boolean }): Promise<void> => {
    setCurrentManagerId(id);
    await loadData(id, options);
  }, [loadData]);

  // Restore manager from localStorage (used when visiting / without URL id)
  const restoreStoredManager = useCallback(async (): Promise<void> => {
    const stored = getStoredManagerId();
    if (stored) {
      setCurrentManagerId(stored);
      await loadData(stored, { persist: true });
    } else {
      setCurrentManagerId(null);
      setHasLoadedOnce(true);
    }
  }, [loadData]);

  // Clear manager ID and reset to onboarding
  const clearManagerId = useCallback(() => {
    removeManagerId();
    setCurrentManagerId(null);
    setRawDCT(null);
    setFlaskDCT(null);
    setData(null);
    setHasLoadedOnce(false);
    setError(null);
  }, []);

  // Mark as loaded when no stored ID (Index handles all loading based on URL)
  useEffect(() => {
    if (!hasLoadedOnce && currentManagerId === null) {
      setHasLoadedOnce(true);
    }
  }, [hasLoadedOnce, currentManagerId]);

  const contextValue = useMemo<FPLDataContextValue>(() => ({
    data,
    isLoading,
    error,
    managerId: currentManagerId,
    needsOnboarding: currentManagerId === null,
    rawDCT,
    refreshData: () => loadData(),
    loadManager,
    restoreStoredManager,
    clearManagerId,
    staticData,
    flaskDCT,
    rawGames,
  }), [data, isLoading, error, currentManagerId, rawDCT, loadData, loadManager, restoreStoredManager, clearManagerId, staticData, flaskDCT, rawGames]);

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
