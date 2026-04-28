import { useState, useMemo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { TEAM_NAME_TO_ID, TEAM_CODES } from '@/services/fpl-static-data';

const MAX_VISIBLE = 11;

function getTeamCode(name: string): string {
  const id = TEAM_NAME_TO_ID[name?.trim() || ''];
  return id != null ? (TEAM_CODES[id] || name) : name;
}

function extractGameTeams(subtitle: string): string[] {
  if (!subtitle) return [];
  const keys: string[] = [];
  const parts = subtitle.split(/\s*·\s*/);
  for (const part of parts) {
    const vsMatch = part.match(/^([A-Za-z0-9'.]+)\s+vs\s+([A-Za-z0-9'.]+)$/i);
    if (vsMatch) {
      keys.push(`${vsMatch[1].trim()} vs ${vsMatch[2].trim()}`.toLowerCase());
      break;
    }
    const hyphenMatch = part.match(/^([A-Za-z0-9'.]+)\s*[-–]\s*([A-Za-z0-9'.]+)(?:\s+\d+-\d+)?$/i);
    if (hyphenMatch) {
      keys.push(`${hyphenMatch[1].trim()} vs ${hyphenMatch[2].trim()}`.toLowerCase());
      break;
    }
  }
  if (keys.length === 0) {
    const vsFallback = subtitle.match(/\b([A-Z]{2,4})\s+vs\s+([A-Z]{2,4})\b/i);
    if (vsFallback) keys.push(`${vsFallback[1]} vs ${vsFallback[2]}`.toLowerCase());
    else {
      const scoreFallback = subtitle.match(/\b([A-Z]{2,4})\s+\d+[-–]\d+\s+([A-Z]{2,4})\b/i);
      if (scoreFallback) keys.push(`${scoreFallback[1]} vs ${scoreFallback[2]}`.toLowerCase());
    }
  }
  return keys;
}

function normName(s: string): string {
  return (s || '').trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

function getPlayerName(detailName: string): string {
  const idx = detailName.indexOf(' (');
  return idx >= 0 ? detailName.slice(0, idx).trim() : detailName.trim();
}

function flattenPlayers(players: LiveBattleProps['players']): { id: string; name: string; status?: string; points?: number }[] {
  if (!players) return [];
  if (Array.isArray(players)) return players;
  const list: { id: string; name: string; status?: string; points?: number }[] = [];
  if (players.goalkeeper) list.push(players.goalkeeper as { id: string; name: string; status?: string; points?: number });
  (players.defenders || []).forEach((d) => list.push(d as { id: string; name: string; status?: string; points?: number }));
  (players.midfielders || []).forEach((m) => list.push(m as { id: string; name: string; status?: string; points?: number }));
  (players.forwards || []).forEach((f) => list.push(f as { id: string; name: string; status?: string; points?: number }));
  (players.bench || []).forEach((b) => list.push(b as { id: string; name: string; status?: string; points?: number }));
  return list;
}

function isEventFromLiveGame(
  event: FeedEvent,
  liveGameIds: Set<string>,
  liveGameKeys: Set<string>,
  playingNamesNorm: Set<string>,
  getDetailNames: (e: FeedEvent) => string[]
): boolean {
  if (event.gameId) {
    const eid = event.gameId.trim();
    if (liveGameIds.has(eid)) return true;
    const n = parseInt(eid, 10);
    if (!isNaN(n)) {
      if (liveGameIds.has(String(n + 1))) return true;
      if (n > 0 && liveGameIds.has(String(n - 1))) return true;
    }
  }
  const eventTeamKeys = extractGameTeams(event.subtitle || '');
  if (eventTeamKeys.some(k => liveGameKeys.has(k))) return true;
  for (const name of getDetailNames(event)) {
    if (playingNamesNorm.has(normName(name))) return true;
  }
  return false;
}

function useLiveBattleData(props: LiveBattleProps) {
  const { events, matches, players: playersProp, games = [], calcPoints, calcPointsPreGame, dctCalcPoints } = props;
  const data = useMemo(() => {
    const allPlayers = flattenPlayers(playersProp);
    const playingNamesNorm = new Set(
      allPlayers.filter((p) => p.status === 'playing').map((p) => normName(p.name))
    );

    const liveMatches = matches.filter((m) => m.status === 'live');
    const liveGameIds = new Set(liveMatches.map((m) => String(m.id).trim()));
    const liveGameKeys = new Set<string>();
    for (const m of liveMatches) {
      if (m.homeTeam?.name && m.awayTeam?.name) {
        const home = m.homeTeam.name;
        const away = m.awayTeam.name;
        liveGameKeys.add(`${home} vs ${away}`.toLowerCase());
        liveGameKeys.add(`${away} vs ${home}`.toLowerCase());
        const codeHome = getTeamCode(home);
        const codeAway = getTeamCode(away);
        liveGameKeys.add(`${codeHome} vs ${codeAway}`.toLowerCase());
        liveGameKeys.add(`${codeAway} vs ${codeHome}`.toLowerCase());
      }
      const g = games.find((gr) => gr.id === m.id);
      if (g?.name) liveGameKeys.add(g.name.toLowerCase());
    }

    const getDetailNames = (e: FeedEvent) =>
      (e.details || []).map((d) => getPlayerName(d.name)).filter(Boolean);

    // liveDeltaPts = calcplayerptsd - calc_gw (pre-game); use calcPointsPreGame when available
    const getLiveDeltaPts = (pid: number | undefined): number => {
      if (pid == null) return 0;
      const k = String(pid);
      const live = dctCalcPoints?.[k] ?? 0;
      const pre = (calcPointsPreGame ?? calcPoints)?.[k] ?? 0;
      return live - pre;
    };

    const gainsMap = new Map<string, { you: number; eo: number; pid?: number }>();
    const lossesMap = new Map<string, { you: number; eo: number; pid?: number }>();

    const hasLiveContext = liveGameIds.size > 0 || liveGameKeys.size > 0 || playingNamesNorm.size > 0;
    if (!hasLiveContext) {
      return { gains: [] as { name: string; pts: number; impact: number; pid?: number }[], losses: [] as { name: string; pts: number; impact: number; pid?: number }[] };
    }

    for (const event of events) {
      if (!isEventFromLiveGame(event, liveGameIds, liveGameKeys, playingNamesNorm, getDetailNames))
        continue;
      if (!event.details?.length) continue;

      for (const d of event.details) {
        const name = getPlayerName(d.name);
        if (!name) continue;

        const you = d.you ?? 0;
        const eo = (d.eo ?? 0) / 100;
        const mulMinusEo = you - eo;
        if (Math.abs(mulMinusEo) < 0.001) continue;

        const pid = d.pid;
        if (mulMinusEo > 0 && you > 0) {
          // Gains: only players we own who are currently playing (avoids finished-match players)
          if (!playingNamesNorm.has(normName(name))) continue;
          if (!gainsMap.has(name)) gainsMap.set(name, { you, eo, pid });
        } else if (mulMinusEo < 0) {
          // Losses: any player in the event (often not in our squad)
          if (!lossesMap.has(name)) lossesMap.set(name, { you, eo, pid });
        }
      }
    }

    const toList = (map: Map<string, { you: number; eo: number; pid?: number }>, isGains: boolean): { name: string; pts: number; impact: number; pid?: number }[] =>
      Array.from(map.entries())
        .map(([name, { you, eo, pid }]) => {
          const liveDeltaPts = getLiveDeltaPts(pid);
          const impact = liveDeltaPts * (you - eo);
          return { name, pts: liveDeltaPts, impact, pid };
        })
        .sort((a, b) => (isGains ? b.impact - a.impact : a.impact - b.impact));

    return {
      gains: toList(gainsMap, true),
      losses: toList(lossesMap, false),
    };
  }, [events, matches, playersProp, games, calcPoints, calcPointsPreGame, dctCalcPoints]);

  const gains = data.gains;
  const losses = data.losses;
  const totalGain = gains.reduce((s, p) => s + p.impact, 0);
  const totalLoss = losses.reduce((s, p) => s + p.impact, 0);
  const hasData = gains.length > 0 || losses.length > 0;

  return { gains, losses, totalGain, totalLoss, hasData };
}

export interface FeedEvent {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  time: string;
  pointsImpact: number;
  rankImpact: number;
  gameId?: string;
  details?: { name: string; delta: number; you: number; eo: number; impact: number; pid?: number }[];
}

export interface Match {
  id: string;
  status: 'live' | 'done' | 'upcoming';
  homeTeam?: { name: string };
  awayTeam?: { name: string };
}

export interface LiveBattlePlayer {
  id: string;
  name: string;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
}

// Accepts FPLData players object { goalkeeper, defenders, ... } or flat array
export type LiveBattlePlayersInput =
  | LiveBattlePlayer[]
  | {
      goalkeeper?: LiveBattlePlayer | { id: string; name: string; status?: string };
      defenders?: (LiveBattlePlayer | { id: string; name: string; status?: string })[];
      midfielders?: (LiveBattlePlayer | { id: string; name: string; status?: string })[];
      forwards?: (LiveBattlePlayer | { id: string; name: string; status?: string })[];
      bench?: (LiveBattlePlayer | { id: string; name: string; status?: string })[];
    };

/** Player with points - same source as threats (calcplayerptsd) */
export interface PlayerWithPoints {
  name: string;
  points: number;
}

export interface LiveBattleProps {
  events: FeedEvent[];
  matches: Match[];
  players?: LiveBattlePlayersInput;
  games?: { id: string; name: string }[];
  /** Threat players (name + points) - same source as threats table */
  threatsTeam?: {
    goalkeeper?: PlayerWithPoints;
    defenders?: PlayerWithPoints[];
    midfielders?: PlayerWithPoints[];
    forwards?: PlayerWithPoints[];
    goalkeepers?: PlayerWithPoints[];
  };
  /** Unified threats - full list with name + points */
  unifiedThreats?: PlayerWithPoints[];
  /** Player ID -> live points (calcplayerptsd) - used for display when pid available */
  calcPoints?: Record<string, number>;
  /** Pre-game points (e.g. calc_<gw>.json) so live delta = calcplayerptsd - calcPointsPreGame */
  calcPointsPreGame?: Record<string, number>;
  /** Raw calcplayerptsd from DCT - live points for delta */
  dctCalcPoints?: Record<string, number>;
}

export function LiveBattle(props: LiveBattleProps) {
  const { gains, losses, totalGain, totalLoss, hasData } = useLiveBattleData(props);

  const [gainsExpanded, setGainsExpanded] = useState(false);
  const [lossesExpanded, setLossesExpanded] = useState(false);

  const gainsVisible = gainsExpanded ? gains : gains.slice(0, MAX_VISIBLE);
  const lossesVisible = lossesExpanded ? losses : losses.slice(0, MAX_VISIBLE);
  const gainsExtra = Math.max(0, gains.length - MAX_VISIBLE);
  const lossesExtra = Math.max(0, losses.length - MAX_VISIBLE);

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="px-4 py-3 bg-muted/50 border-b border-border">
        <h3 className="font-display font-bold text-sm md:text-base">Live Battle</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Players in live matches affecting your rank right now
        </p>
      </div>
      {!hasData ? (
        <div className="px-4 py-8 text-center text-sm text-muted-foreground">
          No live events affecting your rank yet. Events will appear as goals, assists, and more occur in live matches.
        </div>
      ) : (
      <div className="grid grid-cols-2 gap-0">
        {/* Gains column */}
        <div className="border-r border-border">
          <div className="px-3 py-2 bg-primary/10">
            <span className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Gains</span>
          </div>
          <div className="px-3 py-1.5 grid grid-cols-[1fr_auto_auto] gap-2 text-[10px] font-medium text-muted-foreground uppercase border-b border-border">
            <span>Player</span>
            <span className="text-center w-8">Pts</span>
            <span className="text-right w-14">Gain</span>
          </div>
          <div className="divide-y divide-border/50 max-h-[280px] overflow-y-auto">
            {gainsVisible.map((p, i) => (
              <div
                key={`g-${i}`}
                className="px-3 py-1.5 grid grid-cols-[1fr_auto_auto] gap-2 text-xs items-center"
              >
                <span className="truncate font-medium">{p.name}</span>
                <span className="text-center w-8 tabular-nums">{p.pts}</span>
                <span className="text-right w-14 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{p.impact.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          {gains.length > 0 && (
            <>
              <div className="px-3 py-2 grid grid-cols-[1fr_auto_auto] gap-2 text-xs font-bold border-t border-border bg-muted/20">
                <span>Total</span>
                <span className="text-center w-8"></span>
                <span className="text-right w-14 tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{totalGain.toFixed(2)}
                </span>
              </div>
              {gainsExtra > 0 && (
                <button
                  type="button"
                  onClick={() => setGainsExpanded((e) => !e)}
                  className="w-full px-3 py-1.5 text-xs text-primary hover:bg-muted/30 flex items-center justify-center gap-1"
                >
                  {gainsExpanded ? (
                    <>
                      <ChevronUp className="size-3" /> Show less
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-3" /> +{gainsExtra} more
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>

        {/* Losses column */}
        <div>
          <div className="px-3 py-2 bg-red-500/10">
            <span className="text-xs font-semibold uppercase text-red-700 dark:text-red-400">Losses</span>
          </div>
          <div className="px-3 py-1.5 grid grid-cols-[1fr_auto_auto] gap-2 text-[10px] font-medium text-muted-foreground uppercase border-b border-border">
            <span>Player</span>
            <span className="text-center w-8">Pts</span>
            <span className="text-right w-14">Loss</span>
          </div>
          <div className="divide-y divide-border/50 max-h-[280px] overflow-y-auto">
            {lossesVisible.map((p, i) => (
              <div
                key={`l-${i}`}
                className="px-3 py-1.5 grid grid-cols-[1fr_auto_auto] gap-2 text-xs items-center"
              >
                <span className="truncate font-medium">{p.name}</span>
                <span className="text-center w-8 tabular-nums">{p.pts}</span>
                <span className="text-right w-14 font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {p.impact.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
          {losses.length > 0 && (
            <>
              <div className="px-3 py-2 grid grid-cols-[1fr_auto_auto] gap-2 text-xs font-bold border-t border-border bg-muted/20">
                <span>Total</span>
                <span className="text-center w-8"></span>
                <span className="text-right w-14 tabular-nums text-red-600 dark:text-red-400">
                  {totalLoss.toFixed(2)}
                </span>
              </div>
              {lossesExtra > 0 && (
                <button
                  type="button"
                  onClick={() => setLossesExpanded((e) => !e)}
                  className="w-full px-3 py-1.5 text-xs text-primary hover:bg-muted/30 flex items-center justify-center gap-1"
                >
                  {lossesExpanded ? (
                    <>
                      <ChevronUp className="size-3" /> Show less
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-3" /> +{lossesExtra} more
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

const HINT_MAX_PLAYERS = 8;

/** Compact Live Battle hint for the In Play section - shows all gain players + totals, scrolls to full section on click */
export function LiveBattleHint(props: LiveBattleProps) {
  const { gains, losses, totalGain, totalLoss, hasData } = useLiveBattleData(props);

  if (!hasData) return null;

  const total = totalGain + totalLoss;
  const gainsToShow = gains.slice(0, HINT_MAX_PLAYERS);

  const handleClick = () => {
    document.getElementById('live-action')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="mt-2 w-full max-w-xl flex gap-2 text-left rounded-lg border border-border bg-card overflow-hidden hover:bg-muted/30 transition-colors cursor-pointer"
    >
      {/* Left: all gain players */}
      <div className="flex-1 min-w-0">
        <div className="grid grid-cols-[1fr_auto_auto] gap-2 px-2 py-1.5 text-[10px] font-semibold uppercase text-foreground bg-amber-200/80 dark:bg-amber-700/50">
          <span>Player</span>
          <span className="text-center w-8">Pts</span>
          <span className="text-right w-12">Gain</span>
        </div>
        <div className="max-h-[120px] overflow-y-auto">
          {gainsToShow.length > 0 ? (
            gainsToShow.map((p, i) => (
              <div
                key={`g-${i}`}
                className="grid grid-cols-[1fr_auto_auto] gap-2 px-2 py-1 text-xs bg-background border-t border-border/50 items-center"
              >
                <span className="truncate font-medium">{p.name}</span>
                <span className="text-center w-8 tabular-nums">{p.pts}</span>
                <span className="text-right w-12 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{p.impact.toFixed(2)}
                </span>
              </div>
            ))
          ) : losses.length > 0 ? (
            losses.slice(0, HINT_MAX_PLAYERS).map((p, i) => (
              <div
                key={`l-${i}`}
                className="grid grid-cols-[1fr_auto_auto] gap-2 px-2 py-1 text-xs bg-background border-t border-border/50 items-center"
              >
                <span className="truncate font-medium">{p.name}</span>
                <span className="text-center w-8 tabular-nums">{p.pts}</span>
                <span className="text-right w-12 font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {p.impact.toFixed(2)}
                </span>
              </div>
            ))
          ) : (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">—</div>
          )}
        </div>
      </div>
      {/* Right: Live Gain / Live Loss / Total */}
      <div className="flex-1 min-w-0 border-l border-border">
        <div className="grid grid-cols-3 gap-1 px-2 py-1.5 text-[10px] font-semibold uppercase text-foreground bg-amber-200/80 dark:bg-amber-700/50">
          <span>Live Gain</span>
          <span className="text-center">Live Loss</span>
          <span className="text-right">Total</span>
        </div>
        <div className="grid grid-cols-3 gap-1 px-2 py-1.5 text-xs bg-background border-t border-border/50">
          <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
            +{totalGain.toFixed(2)}
          </span>
          <span className="text-center tabular-nums text-red-600 dark:text-red-400">
            {totalLoss.toFixed(2)}
          </span>
          <span
            className={`text-right font-semibold tabular-nums ${
              total >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {total >= 0 ? '+' : ''}{total.toFixed(2)}
          </span>
        </div>
      </div>
    </button>
  );
}
