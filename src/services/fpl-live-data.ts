// FPL Live Data Fetcher
// Fetches real-time data from LiveFPL JSON endpoints

import type { 
  PlayersJSON, 
  TeamsJSON, 
  TypesJSON, 
  Top10kOwnership, 
  LocalOwnership,
  EliteOwnership,
} from '@/types/flask-dct';
import type { FeedEvent, FeedEventDetail } from '@/types/fpl-data';
import { getPlayerClubId } from './fpl-static-data';
import { TEAM_ID_TO_NAME } from './fpl-static-data';

const LIVEFPL_BASE = 'https://livefpl.us';

// Cache for static data (doesn't change during a GW)
let playersCache: PlayersJSON | null = null;
let teamsCache: TeamsJSON | null = null;
let typesCache: TypesJSON | null = null;
let predictionsCache: Record<string, number> | null = null;

interface FetchOptions {
  cache?: RequestCache;
}

async function fetchJSON<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const response = await fetch(url, { 
    cache: options.cache || 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return response.json();
}

// Fetch player names
export async function fetchPlayers(): Promise<PlayersJSON> {
  if (playersCache) return playersCache;
  try {
    playersCache = await fetchJSON<PlayersJSON>(`${LIVEFPL_BASE}/players.json`);
    return playersCache;
  } catch (error) {
    console.error('[FPL] Failed to fetch players.json:', error);
    return {};
  }
}

// Fetch player teams
export async function fetchTeams(): Promise<TeamsJSON> {
  if (teamsCache) return teamsCache;
  try {
    teamsCache = await fetchJSON<TeamsJSON>(`${LIVEFPL_BASE}/teams.json`);
    return teamsCache;
  } catch (error) {
    console.error('[FPL] Failed to fetch teams.json:', error);
    return {};
  }
}

// Fetch player types/positions
export async function fetchTypes(): Promise<TypesJSON> {
  if (typesCache) return typesCache;
  try {
    typesCache = await fetchJSON<TypesJSON>(`${LIVEFPL_BASE}/types.json`);
    return typesCache;
  } catch (error) {
    console.error('[FPL] Failed to fetch types.json:', error);
    return {};
  }
}

// Fetch top 10k ownership
export async function fetchTop10k(): Promise<Top10kOwnership> {
  try {
    const data = await fetchJSON<Top10kOwnership>(`${LIVEFPL_BASE}/top10k.json`);
    return data;
  } catch (error) {
    console.error('[FPL] Failed to fetch top10k.json:', error);
    return {};
  }
}

// Fetch elite ownership
export async function fetchElite(): Promise<EliteOwnership> {
  try {
    const data = await fetchJSON<EliteOwnership>(`${LIVEFPL_BASE}/elite.json`);
    return data;
  } catch (error) {
    console.error('[FPL] Failed to fetch elite.json:', error);
    return {};
  }
}

// Fetch price predictions
export async function fetchPredictions(): Promise<Record<string, number>> {
  if (predictionsCache) return predictionsCache;
  try {
    predictionsCache = await fetchJSON<Record<string, number>>(`${LIVEFPL_BASE}/prediction.json`);
    return predictionsCache;
  } catch (error) {
    console.error('[FPL] Failed to fetch prediction.json:', error);
    return {};
  }
}

// Events distilled structure
interface DistilledPlayer {
  pid: number;
  name?: string;
  label?: string;
  stat?: string;
  delta: number;
  delta_pts: number;
  count?: number;
}

interface DistilledGroup {
  kind: string;
  title?: string;
  ts: number;
  gen?: number;
  game_id?: number | null;
  game_teams?: string;
  game_score?: string;
  game_minutes?: number;
  players?: DistilledPlayer[];
  ts_str?: string;
}

interface DistilledBatch {
  ts: number;
  gen?: number;
  ts_str?: string;
  groups: DistilledGroup[];
}

interface EventsDistilledData {
  batches?: DistilledBatch[];
  groups?: DistilledGroup[];
}

/** Row-level hint for assist points when `group.kind` is generic (e.g. not "goal_assist"). */
function distilledRowLooksLikeAssist(p: DistilledPlayer): boolean {
  const s = (p.stat || '').toLowerCase();
  if (s === 'assists' || s === 'assist' || s.includes('assist')) return true;
  const lab = (p.label || '').toLowerCase();
  if (lab.includes('assist')) return true;
  if (lab.includes('(a)')) return true;
  return false;
}

/** True when this group is assist-only (not a goal event) — fixes `kind`/`title` that would otherwise map to "other". */
function isPureAssistDistilledGroup(
  kindLower: string,
  groupTitle: string | undefined,
  groupPlayers: DistilledPlayer[],
): boolean {
  if (kindLower.includes('goal')) return false;
  const tl = (groupTitle || '').trim().toLowerCase();
  if (tl.includes('assist') && !tl.includes('goal')) return true;
  if (kindLower.includes('assist')) return true;
  if (!groupPlayers.length) return false;
  return groupPlayers.every(distilledRowLooksLikeAssist);
}

// Games/Fixtures structure
interface GameFixture {
  h: string;
  a: string;
  hs: number;
  as: number;
  st: string;
  kickoff?: string;
  game_id?: number;
  goals?: { h?: [number, number][]; a?: [number, number][] };
  assists?: { h?: [number, number][]; a?: [number, number][] };
  bps?: { h?: [number, number][]; a?: [number, number][] };
  defcon?: { h?: [number, number][]; a?: [number, number][] };
}

// Fetch events distilled
export async function fetchEventsDistilled(gameweek: number): Promise<EventsDistilledData> {
  try {
    const data = await fetchJSON<EventsDistilledData>(`${LIVEFPL_BASE}/${gameweek}/events_distilled.json`);
    return data;
  } catch (error) {
    console.error(`[FPL] Failed to fetch events_distilled.json for GW${gameweek}:`, error);
    return { batches: [], groups: [] };
  }
}

// Fetch games/fixtures
export async function fetchGames(gameweek: number): Promise<GameFixture[]> {
  try {
    const data = await fetchJSON<GameFixture[]>(`${LIVEFPL_BASE}/${gameweek}/fixtures.json`);
    return data;
  } catch (error) {
    console.error(`[FPL] Failed to fetch fixtures.json for GW${gameweek}:`, error);
    return [];
  }
}

// Fetch global calculated live points for ALL players (used for dangers/threats)
// Legacy frontend loads: https://livefpl.us/calc_<gw>.json
export async function fetchCalcPoints(gameweek: number): Promise<Record<string, number>> {
  try {
    const data = await fetchJSON<Record<string, number>>(`${LIVEFPL_BASE}/calc_${gameweek}.json`);
    return data;
  } catch (error) {
    console.error(`[FPL] Failed to fetch calc_${gameweek}.json:`, error);
    return {};
  }
}

// Process events_distilled.json exactly like the original JavaScript
// This matches the logic in initDistilledEventsFeed()
export function processEventsDistilled(
  data: EventsDistilledData,
  players: PlayersJSON,
  muls: Map<number, number>, // Your player multipliers (0=not owned, 1=owned, 2=captain, 3=TC)
  local: LocalOwnership,     // Local EO around your rank
  onePt: number = 11000,     // Ranks per point
  teams?: TeamsJSON,        // Optional: for 60' clean sheet title (player -> club id)
): FeedEvent[] {
  const IMPACT_THRESH = 0.01;
  
  // Flatten batches into groups
  const allGroups: (DistilledGroup & { net?: number })[] = [];
  
  // Handle both old format (groups array) and new format (batches)
  if (data.batches) {
    for (const batch of data.batches) {
      for (const group of (batch.groups || [])) {
        allGroups.push({
          ...group,
          ts: group.ts || batch.ts,
          gen: group.gen || batch.gen,
        });
      }
    }
  }
  
  if (data.groups) {
    for (const group of data.groups) {
      allGroups.push(group);
    }
  }
  
  // Process each group
  const events: FeedEvent[] = [];
  
  for (const group of allGroups) {
    const groupPlayers = group.players || [];
    if (!groupPlayers.length) continue;
    
    // Calculate impact for each player
    const details: FeedEventDetail[] = [];
    let netImpact = 0;
    
    for (const p of groupPlayers) {
      const pid = p.pid;
      const deltaPts = Number(p.delta_pts || 0);
      
      if (!deltaPts) continue;
      
      // Get your multiplier (0 if not owned, 1 if owned, 2 if captain, 3 if TC)
      const you = muls.get(pid) || 0;
      
      // Get EO around your rank
      const eo = Number(local[String(pid)] || 0);
      // EO is normalized to 0-3 scale at source (FPLDataContext)
      
      // Impact = (your_multiplier - eo) * delta_pts
      const impact = (you - eo) * deltaPts;
      netImpact += impact;
      
      const pName = p.name || players[String(pid)] || `#${pid}`;
      
      details.push({
        name: `${pName}${p.label ? ` (${p.label})` : ''}`,
        delta: deltaPts,
        you,
        eo: eo * 100, // Convert to percentage for display
        impact,
        pid,
      });
    }
    
    // Filter by impact threshold
    if (Math.abs(netImpact) < IMPACT_THRESH) continue;
    
    // Sort by absolute impact
    details.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
    
    // Calculate rank impact using damping formula from original
    const rankImpact = calculateRankImpact(netImpact, onePt);
    
    // Build event
    const ts = group.ts;
    const time = formatTime(ts);
    const dateTime = formatDateTime(ts);
    const subtitle = [
      dateTime,
      group.game_teams,
      group.game_score,
      group.game_minutes != null ? `${group.game_minutes}'` : null,
    ].filter(Boolean).join(' · ');
    
    // Build title from players based on kind
    const k = (group.kind || '').trim().toLowerCase();
    const pureAssistGroup = isPureAssistDistilledGroup(k, group.title, groupPlayers);
    let title = group.title || formatKindTitle(group.kind);

    if ((k.includes('defcon') || k.includes('defensive_contribution')) && groupPlayers.length > 0) {
      const names = groupPlayers.map(p => {
        const pName = p.name || players[String(p.pid)] || 'Player';
        const isRemoved = p.delta_pts < 0;
        return `${pName} DEFCON ${isRemoved ? 'Removed' : 'Added'}`;
      });
      title = names.join(', ');
    } else if ((k === 'cards' || k.includes('card')) && groupPlayers.length > 0) {
      const yellow: string[] = [];
      const red: string[] = [];
      for (const p of groupPlayers) {
        const pName = p.name || players[String(p.pid)] || `#${p.pid}`;
        const lab = (p.label || '').toLowerCase();
        if (lab.includes('red')) red.push(pName);
        else yellow.push(pName);
      }
      const parts: string[] = [];
      if (yellow.length) parts.push(`${yellow.join(', ')} yellow card${yellow.length > 1 ? 's' : ''}`);
      if (red.length) parts.push(`${red.join(', ')} red card${red.length > 1 ? 's' : ''}`);
      title = parts.join(', ');
    } else if ((k.includes('sub') || k.includes('appearance')) && groupPlayers.length > 0) {
      const names = groupPlayers.map(p => p.name || players[String(p.pid)] || `#${p.pid}`);
      title = `${names.join(', ')} subbed on`;
    } else if (k.includes('save') && !k.includes('pen') && groupPlayers.length > 0) {
      const names = groupPlayers.map(p => p.name || players[String(p.pid)] || `#${p.pid}`);
      title = names.length === 1 ? `${names[0]} Saves` : `${names.join(', ')} Saves`;
    } else if (pureAssistGroup && groupPlayers.length > 0) {
      const names = groupPlayers.map((p) => p.name || players[String(p.pid)] || `#${p.pid}`);
      title = names.length === 1 ? `Assist - ${names[0]}` : `Assist - ${names.join(', ')}`;
    } else if ((k.includes('minutes') || k === 'min60') && group.game_minutes != null && group.game_minutes >= 60 && group.game_minutes <= 62 && teams) {
      // 60 min reached (kind is "min60" in API or "minutes"; event at 60'-62'): if any player has clean sheet, rename title
      const cleanSheetPlayers = groupPlayers.filter(
        (p) => (p.stat === 'clean_sheets' || ((p.stat || '') + ' ' + (p.label || '')).toLowerCase().includes('clean'))
      );
      if (cleanSheetPlayers.length > 0) {
        const teamIds = [...new Set(cleanSheetPlayers.map((p) => getPlayerClubId(p.pid, teams)).filter(Boolean))];
        const teamNames = teamIds.map((id) => TEAM_ID_TO_NAME[id] || `Team ${id}`).filter(Boolean);
        if (teamNames.length === 1) {
          title = `${teamNames[0]} CS added`;
        } else if (teamNames.length === 2) {
          title = `${teamNames[0]} and ${teamNames[1]} CS added`;
        } else if (teamNames.length > 2) {
          title = `${teamNames.slice(0, -1).join(', ')} and ${teamNames[teamNames.length - 1]} CS added`;
        }
      }
    }

    const baseEventType = kindToType(group.kind);
    const eventType: FeedEvent['type'] =
      pureAssistGroup && baseEventType === 'other' ? 'assist' : baseEventType;

    events.push({
      id: `${group.ts}-${(group.kind || '').trim()}-${group.game_id || 0}`,
      type: eventType,
      title,
      subtitle,
      time,
      ts: typeof ts === 'number' ? ts : undefined,
      dateTime,
      pointsImpact: netImpact,
      rankImpact,
      gameId: String(group.game_id || ''),
      details,
    });
  }
  
  // Sort by timestamp (newest first)
  events.sort((a, b) => {
    const tsA = parseInt(a.id.split('-')[0]) || 0;
    const tsB = parseInt(b.id.split('-')[0]) || 0;
    return tsB - tsA;
  });
  
  return events;
}

// Calculate rank impact using damping formula from original JS
function calculateRankImpact(ptsImpact: number, onePt: number): number {
  const p = Number(ptsImpact) || 0;
  const x = Math.abs(p);
  
  if (!x || !onePt) return 0;
  
  // Damping (sublinear) - from original
  const k = 6;
  const a = 0.45;
  const damp = 1 / (1 + a * (x / k) * (x / k));
  
  // Asymmetry that grows with size
  const maxAsym = 0.18;
  const asymStrength = 1 - Math.exp(-x / 8);
  const asym = 1 + (p < 0 ? +maxAsym : -maxAsym) * asymStrength;
  
  // Calculate places
  const places = x * onePt * damp * asym;
  const out = Math.round(places);
  
  return p < 0 ? -out : out;
}

function formatTime(tsSec: number): string {
  if (!tsSec) return '';
  const d = new Date(tsSec * 1000);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(tsSec: number): string {
  if (!tsSec) return '';
  const d = new Date(tsSec * 1000);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function kindToType(kind: string): FeedEvent['type'] {
  const k = (kind || '').trim().toLowerCase();
  if (k.includes('goal')) return 'goal';
  // Assist tied to a goal often uses combined kinds; pure assists use kinds containing "assist" but not "goal"
  if (k.includes('assist') && !k.includes('goal')) return 'assist';
  if (k.includes('save')) return 'save';
  if (k.includes('card')) return 'card';
  if (k.includes('bonus')) return 'bonus';
  if (k.includes('kickoff')) return 'kickoff';
  if (k.includes('sub') || k.includes('appearance')) return 'sub';
  if (k.includes('defcon') || k.includes('defensive_contribution')) return 'defcon';
  return 'other';
}

function formatKindTitle(kind: string): string {
  const k = (kind || '').trim().toLowerCase();
  if (k === 'kickoff') return 'Match Started';
  if (k === 'minutes') return 'Minutes Update';
  if (k === 'bonus' || k === 'bonus_only') return 'Bonus Update';
  if (k === 'defcon' || k.includes('defensive_contribution')) return 'DEFCON Update';
  if (k === 'cards') return 'Card';
  if (k.includes('assist') && !k.includes('goal')) return 'Assist';
  return kind || 'Event';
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
    fetchTop10k(),
    fetchElite(),
    fetchPredictions(),
  ]);

  return { players, teams, types, top10k, elite, predictions };
}

// Clear caches
export function clearCaches(): void {
  playersCache = null;
  teamsCache = null;
  typesCache = null;
  predictionsCache = null;
}

// Re-export from fpl-static-data for backward compatibility
export { TEAM_NAME_TO_ID, TEAM_ID_TO_NAME } from './fpl-static-data';
