// Games API - fetches from https://livefpl.us/api/games.json?_=CACHE
// Converts the API array format to the legacy format expected by the transformer

import type { PlayersJSON, TypesJSON } from '@/types/flask-dct';

// API game format: array with [h, a, hs, as, status, statusDetail, goalsH, goalsA, assistsH, assistsA, bonusH, bonusA, statsH, statsA, ...events?, date]
type ApiGame = unknown[];

// Legacy format expected by transformer
// bps: [pid, points] or [pid, points, bonus]
// defcon: [pid, "current/max"] or [pid, "current/max", bonusGained]
export interface LegacyGame {
  h: string;
  a: string;
  hs: number;
  as: number;
  st: string;
  game_id?: number;
  goals?: { h?: [number, number][]; a?: [number, number][] };
  assists?: { h?: [number, number][]; a?: [number, number][] };
  own_goals?: { h?: [number, number][]; a?: [number, number][] }; // [pid, count] per occurrence
  saves?: { h?: [number, number][]; a?: [number, number][] }; // [pid, count]
  bps?: { h?: Array<[number, number] | [number, number, number]>; a?: Array<[number, number] | [number, number, number]> };
  defcon?: { h?: Array<[number, number | string] | [number, number | string, number]>; a?: Array<[number, number | string] | [number, number | string, number]> };
}

export async function fetchGamesFromAPI(cache: string): Promise<ApiGame[]> {
  if (!cache) return [];
  try {
    const data = await fetch(
      `https://livefpl.us/api/games.json?_=${encodeURIComponent(cache)}`,
      { cache: 'no-store' }
    );
    if (!data.ok) return [];
    const arr = await data.json();
    if (!Array.isArray(arr)) return [];
    return arr as ApiGame[];
  } catch (error) {
    console.error('[FPL] Failed to fetch api/games.json:', error);
    return [];
  }
}

// DGW: explain can have "BPS", "BPS Game 2", "defensive_contribution", "defensive_contribution Game 2", etc.
// Use useGame2 to take the value for the current fixture only (Game 2 = second fixture for that team).
function getBpsFromExplain(explain: unknown[], useGame2?: boolean): number | null {
  if (!Array.isArray(explain)) return null;
  const key = useGame2 ? 'BPS Game 2' : 'BPS';
  for (const item of explain) {
    if (Array.isArray(item) && String(item[0]).trim() === key && typeof item[1] === 'number') {
      return item[1];
    }
  }
  if (!useGame2) return null;
  // Fallback: no "BPS Game 2" (single fixture), use "BPS"
  for (const item of explain) {
    if (Array.isArray(item) && item[0] === 'BPS' && typeof item[1] === 'number') {
      return item[1];
    }
  }
  return null;
}

// Extract defcon (defensive_contribution) from explain: [current, bonusPts]
function getDefconFromExplain(explain: unknown[], position?: number, useGame2?: boolean): { current: number; max: number; bonus: number } | null {
  if (!Array.isArray(explain)) return null;
  const key = useGame2 ? 'defensive_contribution Game 2' : 'defensive_contribution';
  for (const item of explain) {
    if (Array.isArray(item) && String(item[0]).trim() === key) {
      const current = Number(item[1]) || 0;
      const bonus = Number(item[2]) || 0;
      const max = position != null ? getDefconMax(position) : 12;
      return { current, max, bonus };
    }
  }
  if (!useGame2) return null;
  for (const item of explain) {
    if (Array.isArray(item) && item[0] === 'defensive_contribution') {
      const current = Number(item[1]) || 0;
      const bonus = Number(item[2]) || 0;
      const max = position != null ? getDefconMax(position) : 12;
      return { current, max, bonus };
    }
  }
  return null;
}

// Extract bonus from explain (per-fixture for DGW)
function getBonusFromExplain(explain: unknown[], useGame2?: boolean): number {
  if (!Array.isArray(explain)) return 0;
  const key = useGame2 ? 'bonus Game 2' : 'bonus';
  for (const item of explain) {
    if (Array.isArray(item) && String(item[0]).trim() === key && typeof item[1] === 'number') {
      return item[1];
    }
  }
  if (!useGame2) return 0;
  for (const item of explain) {
    if (Array.isArray(item) && item[0] === 'bonus' && typeof item[1] === 'number') {
      return item[1];
    }
  }
  return 0;
}

// Max defcon by position: DEF=10, GK/MID/FW=12
function getDefconMax(position: number): number {
  return position === 2 ? 10 : 12; // 2 = Defender
}

// Get kickoff time for sorting (DGW: detect first vs second fixture per team)
function getKickoffFromGame(g: ApiGame): number {
  if (!Array.isArray(g)) return 0;
  const parse = (v: unknown): number => {
    if (v == null) return 0;
    if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
    if (typeof v === 'string') {
      const d = new Date(v.trim()).getTime();
      return isNaN(d) ? 0 : d;
    }
    return 0;
  };
  for (const i of [15, 14, 19, 20, g.length - 1]) {
    if (i >= 0 && i < g.length) {
      const t = parse(g[i]);
      if (t > 0) return t;
    }
  }
  return 0;
}

// Build per-game "is second fixture" for home and away (DGW: each game shows only that fixture's BPS/DEFCON)
function buildSecondFixtureMap(apiGames: ApiGame[]): { home: boolean; away: boolean }[] {
  const map: { home: boolean; away: boolean }[] = [];

  for (let i = 0; i < apiGames.length; i++) {
    const g = apiGames[i];
    if (!Array.isArray(g) || g.length < 14) {
      map.push({ home: false, away: false });
      continue;
    }
    const homeName = String(g[0] ?? '').trim();
    const awayName = String(g[1] ?? '').trim();

    const gamesForTeam = (teamName: string) =>
      apiGames.filter(
        (x): x is ApiGame =>
          Array.isArray(x) &&
          x.length >= 14 &&
          (String(x[0] ?? '').trim() === teamName || String(x[1] ?? '').trim() === teamName)
      );
    const homeGames = gamesForTeam(homeName).sort((a, b) => getKickoffFromGame(a) - getKickoffFromGame(b));
    const awayGames = gamesForTeam(awayName).sort((a, b) => getKickoffFromGame(a) - getKickoffFromGame(b));

    const idxHome = homeGames.indexOf(g);
    const idxAway = awayGames.indexOf(g);
    map.push({
      home: idxHome === 1,
      away: idxAway === 1,
    });
  }
  return map;
}

export function convertApiGamesToLegacyFormat(
  apiGames: ApiGame[],
  _playerNames: PlayersJSON,
  types?: TypesJSON
): LegacyGame[] {
  const result: LegacyGame[] = [];
  const secondFixtureMap = buildSecondFixtureMap(apiGames);

  for (let idx = 0; idx < apiGames.length; idx++) {
    const g = apiGames[idx];
    if (!Array.isArray(g) || g.length < 14) continue;

    const h = String(g[0] ?? '');
    const a = String(g[1] ?? '');
    const hs = Number(g[2]) || 0;
    const as = Number(g[3]) || 0;
    const st = String(g[4] ?? '');
    const statsH = Array.isArray(g[12]) ? g[12] : [];
    const statsA = Array.isArray(g[13]) ? g[13] : [];
    const useGame2Home = secondFixtureMap[idx]?.home ?? false;
    const useGame2Away = secondFixtureMap[idx]?.away ?? false;

    const legacy: LegacyGame = {
      h,
      a,
      hs,
      as,
      st,
      game_id: idx + 1,
    };

    // Find events array (object with identifier) - for goals/assists/defcon with player IDs
    let events: Array<{ identifier: string; h?: Array<{ value: number; element: number }>; a?: Array<{ value: number; element: number }> }> = [];
    for (let i = 14; i < g.length - 1; i++) {
      const candidate = g[i];
      if (Array.isArray(candidate) && candidate.length > 0) {
        const first = candidate[0];
        if (typeof first === 'object' && first !== null && 'identifier' in first) {
          events = candidate;
          break;
        }
      }
    }

    // Goals from events
    const goalsEv = events.find((e: { identifier: string }) => (e.identifier || '').trim() === 'goals_scored');
    if (goalsEv) {
      legacy.goals = {
        h: (goalsEv.h || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
        a: (goalsEv.a || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
      };
    }

    // Assists from events
    const assistsEv = events.find((e: { identifier: string }) => (e.identifier || '').trim() === 'assists');
    if (assistsEv) {
      legacy.assists = {
        h: (assistsEv.h || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
        a: (assistsEv.a || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
      };
    }

    // Own goals from events (identifier may be 'own_goals' or 'goal_own' depending on API)
    const ownGoalsEv = events.find((e: { identifier: string }) => {
      const id = (e.identifier || '').trim().toLowerCase();
      return id === 'own_goals' || id === 'goal_own';
    });
    if (ownGoalsEv) {
      legacy.own_goals = {
        h: (ownGoalsEv.h || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
        a: (ownGoalsEv.a || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
      };
    }

    // GK saves from events
    const savesEv = events.find((e: { identifier: string }) => (e.identifier || '').trim() === 'saves');
    if (savesEv) {
      legacy.saves = {
        h: (savesEv.h || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
        a: (savesEv.a || []).map((x: { value: number; element: number }) => [x.element, x.value] as [number, number]),
      };
    }

    // BPS from events — per-game (each fixture has its own bps event; use this so live/DGW show only this game's BPS)
    const bpsEv = events.find((e: { identifier: string }) => (e.identifier || '').trim() === 'bps');
    const bonusEv = events.find((e: { identifier: string }) => (e.identifier || '').trim() === 'bonus');
    if (bpsEv) {
      const bonusByPid = new Map<number, number>();
      if (bonusEv) {
        for (const x of (bonusEv.h || []).concat(bonusEv.a || [])) {
          bonusByPid.set(x.element, (bonusByPid.get(x.element) || 0) + (Number(x.value) || 0));
        }
      }
      const buildBpsFromEvents = (items: Array<{ value: number; element: number }>) => {
        const list: Array<[number, number] | [number, number, number]> = [];
        for (const x of items) {
          const pid = x.element;
          const bps = Number(x.value) || 0;
          const bonus = bonusByPid.get(pid) || 0;
          list.push(bonus > 0 ? [pid, bps, bonus] : [pid, bps]);
        }
        list.sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
        return list;
      };
      legacy.bps = {
        h: buildBpsFromEvents(bpsEv.h || []),
        a: buildBpsFromEvents(bpsEv.a || []),
      };
    }

    // Defcon from events — per-game (each fixture has its own defensive_contribution; use for all games including DGW/live)
    const defconEv = events.find((e: { identifier: string }) => (e.identifier || '').trim() === 'defensive_contribution');
    if (defconEv) {
      const buildDefconFromEvents = (items: Array<{ value: number; element: number }>) => {
        const list: Array<[number, string] | [number, string, number]> = [];
        for (const x of items) {
          const pid = x.element;
          const current = Number(x.value) || 0;
          const pos = types ? Number(types[String(pid)]) : 2;
          const max = getDefconMax(pos);
          const rating = `${current}/${max}`;
          const bonus = current >= max ? 2 : 0;
          list.push(bonus > 0 ? [pid, rating, bonus] : [pid, rating]);
        }
        // Sort by distance to threshold (ascending): closest to or over threshold first
        list.sort((a, b) => {
          const [ca, ma] = String(a[1]).split('/').map(Number);
          const [cb, mb] = String(b[1]).split('/').map(Number);
          const distA = (ma || 10) - (ca || 0);
          const distB = (mb || 10) - (cb || 0);
          return distA - distB;
        });
        return list;
      };
      legacy.defcon = {
        h: buildDefconFromEvents(defconEv.h || []),
        a: buildDefconFromEvents(defconEv.a || []),
      };
    }

    // BPS and defcon from stats arrays — per fixture for DGW (useGame2 = use "Game 2" explain keys for this game)
    const mapStats = (stats: unknown[], useGame2: boolean) => {
      const bpsList: Array<[number, number] | [number, number, number]> = [];
      const defconList: Array<[number, number] | [number, number, number]> = [];

      for (const p of stats) {
        if (!Array.isArray(p) || p.length < 6) continue;
        const playerId = Number(p[5]);
        if (!playerId) continue;
        const explain = Array.isArray(p[4]) ? p[4] : [];
        const pos = types ? Number(types[String(playerId)]) : undefined;

        const bps = getBpsFromExplain(explain, useGame2);
        if (bps != null) {
          const bonus = getBonusFromExplain(explain, useGame2);
          bpsList.push(bonus > 0 ? [playerId, bps, bonus] : [playerId, bps]);
        }

        const defcon = getDefconFromExplain(explain, pos, useGame2);
        if (defcon) {
          const rating = `${defcon.current}/${defcon.max}`;
          defconList.push(defcon.bonus > 0 ? [playerId, rating, defcon.bonus] : [playerId, rating]);
        }
      }

      // Sort BPS by points descending, defcon by distance to threshold (ascending)
      bpsList.sort((a, b) => (Number(b[1]) || 0) - (Number(a[1]) || 0));
      defconList.sort((a, b) => {
        const [ca, ma] = (typeof a[1] === 'string' ? a[1] : String(a[1])).split('/').map(Number);
        const [cb, mb] = (typeof b[1] === 'string' ? b[1] : String(b[1])).split('/').map(Number);
        const distA = (ma || 10) - (ca || 0);
        const distB = (mb || 10) - (cb || 0);
        return distA - distB;
      });
      return { bpsList, defconList };
    };

    const { bpsList: bpsH, defconList: defconH } = mapStats(statsH, useGame2Home);
    const { bpsList: bpsA, defconList: defconA } = mapStats(statsA, useGame2Away);

    // BPS from stats only when events didn't provide it (events are per-game)
    if (!legacy.bps && (bpsH.length || bpsA.length)) {
      legacy.bps = { h: bpsH, a: bpsA };
    }
    // Defcon from stats only when events didn't provide it (events are per-game)
    if (!legacy.defcon && (defconH.length || defconA.length)) {
      legacy.defcon = { h: defconH, a: defconA };
    }

    result.push(legacy);
  }

  return result;
}
