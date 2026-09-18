// FPL Static Data Service
// Fetches and caches static JSON files from LiveFPL

import type { 
  PlayersJSON, 
  TeamsJSON, 
  TypesJSON, 
  Top10kOwnership, 
  LocalOwnership,
  EliteOwnership,
  EventsDistilledJSON,
  LiveFixture 
} from '@/types/flask-dct';

const LIVEFPL_BASE = 'https://livefpl.us';

// Cache for static data
let playersCache: PlayersJSON | null = null;
let teamsCache: TeamsJSON | null = null;
let typesCache: TypesJSON | null = null;
let top10kCache: Top10kOwnership | null = null;
let localCache: LocalOwnership | null = null;
let eliteCache: EliteOwnership | null = null;
let predictionsCache: Record<string, number> | null = null;

// Team name to ID mapping (tz from API)
export const TEAM_ID_TO_NAME: Record<number, string> = {
  1: 'Arsenal', 2: 'Aston Villa', 3: 'Bournemouth', 4: 'Brentford',
  5: 'Brighton', 6: 'Chelsea', 7: 'Coventry City', 8: 'Crystal Palace',
  9: 'Everton', 10: 'Fulham', 11: 'Hull City', 12: 'Ipswich Town',
  13: 'Leeds', 14: 'Liverpool', 15: 'Man City', 16: 'Man Utd',
  17: 'Newcastle', 18: "Nott'm Forest", 19: 'Spurs', 20: 'Sunderland',
};

export const TEAM_CODES: Record<number, string> = {
  1: 'ARS', 2: 'AVL', 3: 'BOU', 4: 'BRE', 5: 'BHA', 6: 'CHE',
  7: 'COV', 8: 'CRY', 9: 'EVE', 10: 'FUL', 11: 'HUL', 12: 'IPS',
  13: 'LEE', 14: 'LIV', 15: 'MCI', 16: 'MUN', 17: 'NEW', 18: 'NFO',
  19: 'TOT', 20: 'SUN',
};

export const TEAM_NAME_TO_ID: Record<string, number> = Object.fromEntries(
  Object.entries(TEAM_ID_TO_NAME).map(([id, name]) => [name, Number(id)])
);

/** Full team name → short code (e.g. "Man City" → "MCI") for compact labels */
export const TEAM_NAME_TO_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(TEAM_ID_TO_NAME).map(([id, name]) => [name, TEAM_CODES[Number(id)] ?? name])
);

// Position type to name
export const POSITION_NAMES: Record<number, string> = {
  1: 'Goalkeeper',
  2: 'Defender',
  3: 'Midfielder',
  4: 'Forward',
  5: 'Manager',
};

async function fetchJSON<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return response.json();
}

export async function fetchPlayers(): Promise<PlayersJSON> {
  if (playersCache) return playersCache;
  try {
    playersCache = await fetchJSON<PlayersJSON>(`${LIVEFPL_BASE}/players.json`);
    return playersCache;
  } catch (error) {
    console.error('Failed to fetch players.json:', error);
    return {};
  }
}

export async function fetchTeams(): Promise<TeamsJSON> {
  if (teamsCache) return teamsCache;
  try {
    teamsCache = await fetchJSON<TeamsJSON>(`${LIVEFPL_BASE}/teams.json`);
    return teamsCache;
  } catch (error) {
    console.error('Failed to fetch teams.json:', error);
    return {};
  }
}

export async function fetchTypes(): Promise<TypesJSON> {
  if (typesCache) return typesCache;
  try {
    typesCache = await fetchJSON<TypesJSON>(`${LIVEFPL_BASE}/types.json`);
    return typesCache;
  } catch (error) {
    console.error('Failed to fetch types.json:', error);
    return {};
  }
}

export async function fetchTop10kOwnership(): Promise<Top10kOwnership> {
  if (top10kCache) return top10kCache;
  try {
    top10kCache = await fetchJSON<Top10kOwnership>(`${LIVEFPL_BASE}/top10k.json`);
    return top10kCache;
  } catch (error) {
    console.error('Failed to fetch top10k.json:', error);
    return {};
  }
}

export async function fetchLocalOwnership(idx: number): Promise<LocalOwnership> {
  // Local ownership is specific to manager's rank tier (idx 0-11)
  // idx comes from dct.idx based on rank bucket
  if (localCache) return localCache;
  try {
    localCache = await fetchJSON<LocalOwnership>(`${LIVEFPL_BASE}/local_${idx}.json`);
    return localCache;
  } catch (error) {
    console.error(`Failed to fetch local_${idx}.json:`, error);
    return {};
  }
}

export async function fetchEliteOwnership(): Promise<EliteOwnership> {
  if (eliteCache) return eliteCache;
  try {
    eliteCache = await fetchJSON<EliteOwnership>(`${LIVEFPL_BASE}/elite.json`);
    return eliteCache;
  } catch (error) {
    console.error('Failed to fetch elite.json:', error);
    return {};
  }
}

export async function fetchPredictions(): Promise<Record<string, number>> {
  if (predictionsCache) return predictionsCache;
  try {
    predictionsCache = await fetchJSON<Record<string, number>>(`${LIVEFPL_BASE}/prediction.json`);
    return predictionsCache;
  } catch (error) {
    console.error('Failed to fetch prediction.json:', error);
    return {};
  }
}

export async function fetchEventsDistilled(gameweek: number): Promise<EventsDistilledJSON> {
  try {
    return await fetchJSON<EventsDistilledJSON>(`${LIVEFPL_BASE}/${gameweek}/events_distilled.json`);
  } catch (error) {
    console.error(`Failed to fetch events_distilled.json for GW${gameweek}:`, error);
    return { groups: [] };
  }
}

export async function fetchLiveFixtures(gameweek: number): Promise<LiveFixture[]> {
  try {
    return await fetchJSON<LiveFixture[]>(`${LIVEFPL_BASE}/${gameweek}/fixtures.json`);
  } catch (error) {
    console.error(`Failed to fetch fixtures.json for GW${gameweek}:`, error);
    return [];
  }
}

// Initialize all static data in parallel
export async function initializeStaticData(): Promise<{
  players: PlayersJSON;
  teams: TeamsJSON;
  types: TypesJSON;
  top10k: Top10kOwnership;
  elite: EliteOwnership;
  predictions: Record<string, number>;
}> {
  const [players, teams, types, top10k, elite, predictions] = await Promise.all([
    fetchPlayers(),
    fetchTeams(),
    fetchTypes(),
    fetchTop10kOwnership(),
    fetchEliteOwnership(),
    fetchPredictions(),
  ]);

  return { players, teams, types, top10k, elite, predictions };
}

// Get player name by ID
export function getPlayerName(playerId: number | string, players: PlayersJSON): string {
  return players[String(playerId)] || `Player #${playerId}`;
}

// Get club ID by player ID
export function getPlayerClubId(playerId: number | string, teams: TeamsJSON): number {
  return teams[String(playerId)] || 0;
}

// Get position type by player ID
export function getPlayerPosition(playerId: number | string, types: TypesJSON): number {
  return types[String(playerId)] || 0;
}

// Get shirt URL
export function getShirtUrl(clubId: number): string {
  return `https://livefpl.us/figures/new_logos2/${clubId}.png`;
}

// Clear all caches (useful for refreshing data)
export function clearStaticDataCache(): void {
  playersCache = null;
  teamsCache = null;
  typesCache = null;
  top10kCache = null;
  localCache = null;
  eliteCache = null;
  predictionsCache = null;
}
