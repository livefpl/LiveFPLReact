import { useState, useEffect, useMemo } from 'react';
import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { ChevronDown, ChevronUp, Eye, EyeOff, Info, Users } from 'lucide-react';
import type { Top10kOwnership, LocalOwnership, EliteOwnership } from '@/types/flask-dct';
import type { FlaskDCT } from '@/types/flask-dct';
import type { TeamsJSON, TypesJSON, PlayersJSON } from '@/types/flask-dct';
import { parseEventsFromExplaind, getExplainBreakdown } from '@/lib/parse-player-events';
import type { PlayerEvents, PlayerImpact } from '@/types/fpl-data';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface Match {
  id: string;
  homeTeam: { name: string; clubId: number; score: number };
  awayTeam: { name: string; clubId: number; score: number };
  status: 'live' | 'done' | 'upcoming';
  minute?: number;
  scorers?: { home: string[]; away: string[] };
  assists?: { home: string[]; away: string[] };
  saves?: { home: Array<{ name: string; count: number }>; away: Array<{ name: string; count: number }> };
  /** Own goals (scorer name per occurrence) — shown in summary when present */
  ownGoals?: { home: string[]; away: string[] };
  bpsHome?: { name: string; points: number; bonus: number; pid?: number }[];
  bpsAway?: { name: string; points: number; bonus: number; pid?: number }[];
  defconHome?: { name: string; rating: string; bonusGained?: number; pid?: number }[];
  defconAway?: { name: string; rating: string; bonusGained?: number; pid?: number }[];
}

export type GamesEOSample = 'local' | 'top10k' | 'elite';

const POSITION_ORDER = [1, 2, 3, 4]; // GK, DEF, MID, FWD (5=Manager unused)

export type GamesSectionVariant = 'rank' | 'full';

interface GamesSectionProps {
  matches: Match[];
  calcPoints?: Record<string, number>;
  dctCalcPoints?: Record<string, number>;
  top10k?: Top10kOwnership;
  local?: LocalOwnership;
  elite?: EliteOwnership;
  types?: TypesJSON;
  teams?: TeamsJSON;
  players?: PlayersJSON;
  flaskDCT?: FlaskDCT | null;
  /** Ranks-per-point scaled to actual rank change (from rank chart interpolation); use instead of flaskDCT.one_pt when set */
  scaledOnePt?: number;
  /** rank = one dropdown + single game (e.g. on rank page); full = grid of all games (e.g. /games page) */
  variant?: GamesSectionVariant;
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

/**
 * Calculate bonus points from BPS: top 3 get +3, +2, +1.
 * Ties: players with same BPS get same bonus; next tier gets next available.
 * Examples: +3 +3 +1, +3 +2 +2 +2, +3 +3 +1 +1 +1
 */
function calculateBonus(allPlayers: { name: string; points: number }[]): Map<string, number> {
  const bonusMap = new Map<string, number>();
  if (!allPlayers?.length) return bonusMap;
  const bonusValues = [3, 2, 1];
  const sorted = [...allPlayers].sort((a, b) => b.points - a.points);
  let slotIndex = 0;
  let i = 0;
  while (i < sorted.length && slotIndex < 3) {
    const currentPoints = sorted[i].points;
    const group = sorted.filter(p => p.points === currentPoints);
    const bonus = bonusValues[Math.min(slotIndex, 2)];
    group.forEach(p => bonusMap.set(p.name, bonus));
    slotIndex += group.length;
    i += group.length;
  }
  return bonusMap;
}

function BPSRow({ name, points, bonus, pid, events, impact, subtitle }: { name: string; points: number; bonus: number; pid?: number; events?: PlayerEvents; impact?: PlayerImpact; subtitle?: string }) {
  const maxPoints = 40;
  const percentage = Math.min((points / maxPoints) * 100, 100);
  const nameEl = <span className="flex-1 min-w-0 truncate font-medium">{name}</span>;

  return (
    <div className="flex items-center gap-1.5 text-xs min-w-0">
      {(events || impact || subtitle) ? (
        <PlayerDetailsPopover name={name} events={events} impact={impact} subtitle={subtitle}>
          <span className="flex-1 min-w-0 truncate font-medium cursor-pointer hover:underline">{name}</span>
        </PlayerDetailsPopover>
      ) : (
        nameEl
      )}
      {bonus > 0 && (
        <span className="flex-shrink-0 px-1 py-0.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 rounded text-[9px] font-bold">
          +{bonus}
        </span>
      )}
      <div className="flex-shrink-0 w-8 md:w-10 h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            bonus > 0 ? "bg-emerald-500" : "bg-primary/60"
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="flex-shrink-0 w-5 text-right font-bold tabular-nums text-[10px]">{points}</span>
    </div>
  );
}

/** Row for upcoming games. In BPS/DEFCON sections use showMetric=false (no BPS/DEFCON yet). In EO modal use showMetric=true to show EO %. */
function UpcomingPlayerRow({ name, eoPct, showMetric = false }: { name: string; eoPct: number; showMetric?: boolean }) {
  return (
    <div className="flex items-center gap-1.5 text-xs min-w-0">
      <span className="flex-1 min-w-0 truncate font-medium">{name}</span>
      <span className="flex-shrink-0 text-[10px] text-muted-foreground tabular-nums">
        {showMetric ? `${eoPct.toFixed(1)}%` : '—'}
      </span>
    </div>
  );
}

function DefconRow({ name, rating, bonusGained, pid, events, impact, subtitle }: { name: string; rating: string; bonusGained?: number; pid?: number; events?: PlayerEvents; impact?: PlayerImpact; subtitle?: string }) {
  const [current, max] = rating.split('/').map(Number);
  const percentage = max > 0 ? Math.min((current / max) * 100, 100) : 0;
  const isPositive = current >= (max * 0.6);

  return (
    <div className="flex items-center gap-1.5 text-xs min-w-0">
      {(events || impact || subtitle) ? (
        <PlayerDetailsPopover name={name} events={events} impact={impact} subtitle={subtitle}>
          <span className="flex-1 min-w-0 truncate font-medium cursor-pointer hover:underline">{name}</span>
        </PlayerDetailsPopover>
      ) : (
        <span className="flex-1 min-w-0 truncate font-medium">{name}</span>
      )}
      {bonusGained && bonusGained > 0 && (
        <span className="flex-shrink-0 px-1 py-0.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 rounded text-[9px] font-bold">
          +{bonusGained}
        </span>
      )}
      <div className="flex-shrink-0 w-8 md:w-10 h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            isPositive ? "bg-emerald-500" : "bg-amber-500"
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="flex-shrink-0 w-8 text-right font-bold tabular-nums text-muted-foreground text-[10px]">{rating}</span>
    </div>
  );
}

const INITIAL_VISIBLE = 4;

const EOSAMPLE_OPTIONS: { value: GamesEOSample; labelKey: string }[] = [
  { value: 'local', labelKey: 'eo.near' },
  { value: 'top10k', labelKey: 'eo.top10k' },
  { value: 'elite', labelKey: 'eo.elite' },
];

interface GameCardProps extends Omit<GamesSectionProps, 'matches' | 'variant'> {
  match: Match;
  eoRecord: Record<string, number> | undefined;
  eoSample: GamesEOSample;
  hideGains?: boolean;
}

/** Returns true if defcon rating string indicates achieved (current >= target). Rating is "current/max" e.g. "12/12". */
function defconAchieved(rating: string): boolean {
  const [current, max] = rating.split('/').map(Number);
  if (!Number.isFinite(max) || max <= 0) return false;
  return Number.isFinite(current) && current >= max;
}

function GameCard({ match: selectedMatch, calcPoints, dctCalcPoints, top10k, local, elite, types, teams, players, flaskDCT, scaledOnePt, eoRecord, eoSample, hideGains }: GameCardProps) {
  const { t } = useLanguage();
  const [bpsExpanded, setBpsExpanded] = useState(false);
  const [defconExpanded, setDefconExpanded] = useState(false);
  const [allPointsModalOpen, setAllPointsModalOpen] = useState(false);
  const [upcomingPlayersModalOpen, setUpcomingPlayersModalOpen] = useState(false);

  const bpsBonusMap = useMemo(() => {
    const allBps = [...(selectedMatch?.bpsHome ?? []), ...(selectedMatch?.bpsAway ?? [])];
    return calculateBonus(allBps);
  }, [selectedMatch?.bpsHome, selectedMatch?.bpsAway]);

  // Own goals benefit the opponent: show in opposite team's goals summary (like mobile)
  const goalsHomeDisplay = useMemo(() => {
    const home = selectedMatch?.scorers?.home ?? [];
    const awayOG = (selectedMatch?.ownGoals?.away ?? []).map((name) => `${name} (OG)`);
    return [...home, ...awayOG];
  }, [selectedMatch?.scorers?.home, selectedMatch?.ownGoals?.away]);
  const goalsAwayDisplay = useMemo(() => {
    const away = selectedMatch?.scorers?.away ?? [];
    const homeOG = (selectedMatch?.ownGoals?.home ?? []).map((name) => `${name} (OG)`);
    return [...away, ...homeOG];
  }, [selectedMatch?.scorers?.away, selectedMatch?.ownGoals?.home]);

  const { teamEOHome, teamEOAway } = useMemo(() => {
    if (!eoRecord || !selectedMatch) return { teamEOHome: 0, teamEOAway: 0 };
    const home = (selectedMatch.bpsHome ?? []).reduce((s, p) => s + (eoRecord[String(p.pid ?? '')] ?? 0) * 100, 0);
    const away = (selectedMatch.bpsAway ?? []).reduce((s, p) => s + (eoRecord[String(p.pid ?? '')] ?? 0) * 100, 0);
    return { teamEOHome: home, teamEOAway: away };
  }, [selectedMatch, eoRecord]);

  const netPointsFromGame = useMemo(() => {
    if (!dctCalcPoints || !flaskDCT?.eo || !selectedMatch) return null;
    const eo = flaskDCT.eo;
    const captainId = eo.length > 0 ? eo[eo.length - 1] : null;
    const isTC = flaskDCT.chip === '3xc';
    const ourSquad = new Set(eo.map(String));
    let total = 0;
    const allPlayers = [...(selectedMatch.bpsHome ?? []), ...(selectedMatch.bpsAway ?? [])];
    for (const p of allPlayers) {
      const pid = p.pid;
      if (pid == null || !ourSquad.has(String(pid))) continue;
      const pts = dctCalcPoints[String(pid)] ?? 0;
      const mult = pid === captainId ? (isTC ? 3 : 2) : 1;
      total += pts * mult;
    }
    return total;
  }, [selectedMatch, dctCalcPoints, flaskDCT?.eo, flaskDCT?.chip]);

  const { sampleNetFromGame, diffVsSample } = useMemo(() => {
    if (!dctCalcPoints || !eoRecord || !selectedMatch) return { sampleNetFromGame: null, diffVsSample: null };
    const allPlayers = [...(selectedMatch.bpsHome ?? []), ...(selectedMatch.bpsAway ?? [])];
    let sampleNet = 0;
    for (const p of allPlayers) {
      const pid = p.pid;
      if (pid == null) continue;
      const pts = dctCalcPoints[String(pid)] ?? 0;
      const eo = eoRecord[String(pid)] ?? 0;
      sampleNet += pts * eo;
    }
    const myNet = netPointsFromGame ?? 0;
    return {
      sampleNetFromGame: sampleNet,
      diffVsSample: netPointsFromGame != null ? myNet - sampleNet : null,
    };
  }, [selectedMatch, dctCalcPoints, eoRecord, netPointsFromGame]);

  const isUpcoming = selectedMatch?.status !== 'live' && selectedMatch?.status !== 'done';

  const { upcomingHome, upcomingAway } = useMemo(() => {
    if (!selectedMatch || !isUpcoming || !teams || !players || !types) return { upcomingHome: [], upcomingAway: [] };
    const homeClubId = selectedMatch?.homeTeam?.clubId;
    const awayClubId = selectedMatch?.awayTeam?.clubId;
    if (homeClubId == null || awayClubId == null) return { upcomingHome: [], upcomingAway: [] };
    const home: { name: string; eoPct: number; pos: number }[] = [];
    const away: { name: string; eoPct: number; pos: number }[] = [];
    const getPos = (pidStr: string) => (types[pidStr] != null ? POSITION_ORDER.indexOf(Number(types[pidStr])) : 4);
    for (const [pidStr, clubId] of Object.entries(teams)) {
      const name = players[pidStr] ?? `#${pidStr}`;
      const eo = eoRecord ? (eoRecord[pidStr] ?? 0) * 100 : 0;
      const pos = getPos(pidStr);
      if (Number(clubId) === homeClubId) home.push({ name, eoPct: eo, pos });
      else if (Number(clubId) === awayClubId) away.push({ name, eoPct: eo, pos });
    }
    home.sort((a, b) => a.pos - b.pos || b.eoPct - a.eoPct);
    away.sort((a, b) => a.pos - b.pos || b.eoPct - a.eoPct);
    return { upcomingHome: home, upcomingAway: away };
  }, [selectedMatch, isUpcoming, eoRecord, teams, players, types]);

  const homeScore = isUpcoming ? 0 : (selectedMatch.homeTeam.score ?? 0);
  const awayScore = isUpcoming ? 0 : (selectedMatch.awayTeam.score ?? 0);

  const statusBadge = {
    live: { text: t('status.live'), class: 'status-playing animate-pulse-soft' },
    done: { text: t('status.done'), class: 'bg-muted text-muted-foreground' },
    upcoming: { text: t('status.upcoming'), class: 'bg-primary/20 text-primary' },
  };

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Status bar */}
      <div className={cn(
        "flex items-center justify-center py-2",
        isUpcoming ? "bg-primary/20" : "bg-muted/30"
      )}>
        <span className={cn(
          "px-2.5 py-0.5 rounded-full text-xs font-semibold",
          isUpcoming ? "bg-primary/30 text-primary" : statusBadge[selectedMatch.status].class
        )}>
          {selectedMatch.status === 'live' && selectedMatch.minute ? `${selectedMatch.minute}'` : isUpcoming ? t('status.yetToStart') : statusBadge[selectedMatch.status].text}
        </span>
      </div>

      {/* Teams and score */}
      <div className="flex flex-nowrap items-center justify-between gap-2 px-4 py-4 overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col items-center text-center">
          <img
            src={getShirtUrl(selectedMatch.homeTeam.clubId)}
            alt={selectedMatch.homeTeam.name}
            className="h-12 md:h-16 w-auto object-contain drop-shadow-lg"
          />
          <span className="mt-1.5 text-xs font-medium">{selectedMatch.homeTeam.name}</span>
          {!isUpcoming && <span className="mt-0.5 text-lg font-bold tabular-nums">{homeScore}</span>}
          {!isUpcoming && eoRecord && teamEOHome > 0 && (
            <span className="mt-0.5 text-[10px] text-muted-foreground flex items-center gap-0.5" title={t('games.teamEO')}>
              <Users className="h-2.5 w-2.5" />
              EO {(teamEOHome).toFixed(1)}%
            </span>
          )}
        </div>
        <div className="flex-shrink-0 px-2 flex flex-col items-center justify-center gap-0.5">
          <span className="text-2xl md:text-3xl font-display font-bold whitespace-nowrap tabular-nums">
            {isUpcoming ? '0 – 0' : `${homeScore} - ${awayScore}`}
          </span>
          {!hideGains && !isUpcoming && (netPointsFromGame != null || diffVsSample != null) && (
            <div className="flex flex-col items-center gap-0.5 text-xs">
              {netPointsFromGame != null && (
                <span className={cn(
                  "font-semibold tabular-nums",
                  netPointsFromGame > 0 ? "text-emerald-600 dark:text-emerald-400" : netPointsFromGame < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"
                )} title={t('games.netPointsFromGame')}>
                  {t('games.you')} {netPointsFromGame > 0 ? '+' : ''}{netPointsFromGame}
                </span>
              )}
              {eoRecord && sampleNetFromGame != null && (
                <span className="text-muted-foreground tabular-nums" title={t('games.sampleExpected')}>
                  {t('games.sample')} {sampleNetFromGame > 0 ? '+' : ''}{sampleNetFromGame.toFixed(1)}
                </span>
              )}
              {diffVsSample != null && diffVsSample !== 0 && (
                <span className={cn(
                  "font-semibold tabular-nums",
                  diffVsSample > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                )} title={t('games.diffVsSample')}>
                  {t('games.diff')} {diffVsSample > 0 ? '+' : ''}{diffVsSample.toFixed(1)}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0 flex flex-col items-center text-center">
          <img
            src={getShirtUrl(selectedMatch.awayTeam.clubId)}
            alt={selectedMatch.awayTeam.name}
            className="h-12 md:h-16 w-auto object-contain drop-shadow-lg"
          />
          <span className="mt-1.5 text-xs font-medium">{selectedMatch.awayTeam.name}</span>
          {!isUpcoming && <span className="mt-0.5 text-lg font-bold tabular-nums">{awayScore}</span>}
          {!isUpcoming && eoRecord && teamEOAway > 0 && (
            <span className="mt-0.5 text-[10px] text-muted-foreground flex items-center gap-0.5" title={t('games.teamEO')}>
              <Users className="h-2.5 w-2.5" />
              EO {(teamEOAway).toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      {/* Scorers (includes own goals in opposite team column) */}
      {(goalsHomeDisplay.length > 0 || goalsAwayDisplay.length > 0) && (
        <div className="flex gap-2 px-4 pb-2 text-xs text-muted-foreground">
          <div className="flex-1 text-center">
            {goalsHomeDisplay.map((s, i) => (
              <span key={i} className="block">⚽ {s}</span>
            ))}
          </div>
          <div className="flex-1 text-center">
            {goalsAwayDisplay.map((s, i) => (
              <span key={i} className="block">⚽ {s}</span>
            ))}
          </div>
        </div>
      )}

      {/* Assists */}
      {((selectedMatch.assists?.home.length ?? 0) > 0 || (selectedMatch.assists?.away.length ?? 0) > 0) && (
        <div className="flex gap-2 px-4 pb-2 text-xs text-muted-foreground">
          <div className="flex-1 text-center">
            {selectedMatch.assists?.home.map((s, i) => (
              <span key={i} className="block">
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400 text-[10px] font-bold align-middle">A</span>
                {' '}{s}
              </span>
            ))}
          </div>
          <div className="flex-1 text-center">
            {selectedMatch.assists?.away.map((s, i) => (
              <span key={i} className="block">
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400 text-[10px] font-bold align-middle">A</span>
                {' '}{s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* GK Saves */}
      {((selectedMatch.saves?.home.length ?? 0) > 0 || (selectedMatch.saves?.away.length ?? 0) > 0) && (
        <div className="flex gap-2 px-4 pb-2 text-xs text-muted-foreground">
          <div className="flex-1 text-center">
            {selectedMatch.saves?.home.map((s, i) => {
              const bonus = Math.floor(s.count / 3);
              return (
                <span key={i} className="block">
                  🧤 {s.name}: {s.count} {s.count === 1 ? 'save' : 'saves'}
                  {bonus > 0 && (
                    <span className="ml-1 inline-flex flex-shrink-0 px-1 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                      +{bonus}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
          <div className="flex-1 text-center">
            {selectedMatch.saves?.away.map((s, i) => {
              const bonus = Math.floor(s.count / 3);
              return (
                <span key={i} className="block">
                  🧤 {s.name}: {s.count} {s.count === 1 ? 'save' : 'saves'}
                  {bonus > 0 && (
                    <span className="ml-1 inline-flex flex-shrink-0 px-1 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                      +{bonus}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Defcon (summary): only players who achieved defcon, with wall icon (like mobile) */}
      {!isUpcoming && (() => {
        const homeAchieved = (selectedMatch.defconHome ?? []).filter((d) => defconAchieved(d.rating));
        const awayAchieved = (selectedMatch.defconAway ?? []).filter((d) => defconAchieved(d.rating));
        if (homeAchieved.length === 0 && awayAchieved.length === 0) return null;
        return (
          <div className="flex gap-2 px-4 pb-2 text-xs text-muted-foreground">
            <div className="flex-1 text-center">
              {homeAchieved.map((d, i) => (
                <span key={i} className="block flex items-center justify-center gap-1">
                  <Icon path={mdiWall} size={14/24} className="flex-shrink-0 text-muted-foreground" style={{ width: 14, height: 14 }} />
                  {d.name} ({d.rating})
                </span>
              ))}
            </div>
            <div className="flex-1 text-center">
              {awayAchieved.map((d, i) => (
                <span key={i} className="block flex items-center justify-center gap-1">
                  <Icon path={mdiWall} size={14/24} className="flex-shrink-0 text-muted-foreground" style={{ width: 14, height: 14 }} />
                  {d.name} ({d.rating})
                </span>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Show all player points - opens modal */}
      {!isUpcoming && (dctCalcPoints || calcPoints) && ((selectedMatch.bpsHome?.length ?? 0) > 0 || (selectedMatch.bpsAway?.length ?? 0) > 0) && (
        <div className="border-t border-border px-3 py-2">
          <Dialog open={allPointsModalOpen} onOpenChange={setAllPointsModalOpen}>
            <DialogTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                {t('action.showAllPlayerPoints')}
              </button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
              <DialogHeader>
                <DialogTitle className="text-base">
                  {selectedMatch.homeTeam.name} vs {selectedMatch.awayTeam.name} – {t('action.showAllPlayerPoints')}
                </DialogTitle>
              </DialogHeader>
              <div className="overflow-auto flex-1 min-h-0 -mx-1 px-1">
          {(() => {
            const getPos = (pid: number | undefined) => (pid != null && types ? (POSITION_ORDER.indexOf(Number(types[String(pid)])) >= 0 ? Number(types[String(pid)]) : 4) : 4);
            // List every player from BPS data — do not filter by pts/EO (0 pts + 0% EO would hide a squad player and show 10 instead of 11).
            const withData = (list: typeof selectedMatch.bpsHome, side: 'home' | 'away') =>
              (list ?? [])
                .map((p) => {
                  const pid = p.pid;
                  const pts = pid != null ? (dctCalcPoints?.[String(pid)] ?? calcPoints?.[String(pid)] ?? 0) : 0;
                  const eoPct = pid != null && eoRecord ? (eoRecord[String(pid)] ?? 0) * 100 : 0;
                  return { ...p, pts, eoPct, pos: getPos(pid), side };
                })
                .sort((a, b) => a.pos - b.pos);
            const sortedHome = withData(selectedMatch.bpsHome, 'home');
            const sortedAway = withData(selectedMatch.bpsAway, 'away');
            const maxRows = Math.max(sortedHome.length, sortedAway.length);
            const onePt = scaledOnePt ?? flaskDCT?.one_pt ?? 11000;
            const ourEo = new Set((flaskDCT?.eo ?? []).map(String));
            const captainId = (flaskDCT?.eo?.length ?? 0) > 0 ? flaskDCT!.eo![flaskDCT!.eo!.length - 1] : null;
            const isTC = flaskDCT?.chip === '3xc';
            const getImpact = (pid: number | undefined, pts: number, eoPct: number): PlayerImpact | undefined => {
              if (pid == null || !eoRecord) return undefined;
              const localEO = (eoRecord[String(pid)] ?? 0);
              const myMul = ourEo.has(String(pid))
                ? (pid === captainId ? (isTC ? 3 : 2) : 1)
                : 0;
              const relativeEO = (myMul - localEO) * 100;
              const effectivePoints = (myMul - localEO) * pts;
              const ranksGained = effectivePoints * onePt;
              return { myMul, localEO, relativeEO, effectivePoints, ranksGained };
            };
            return (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left py-1.5 px-2 font-medium">{t('misc.home')}</th>
                      <th className="text-right py-1.5 px-2 font-medium">{t('misc.points')}</th>
                      <th className="text-right py-1.5 px-2 font-medium">EO</th>
                      <th className="w-4" />
                      <th className="text-left py-1.5 px-2 font-medium">{t('misc.away')}</th>
                      <th className="text-right py-1.5 px-2 font-medium">{t('misc.points')}</th>
                      <th className="text-right py-1.5 px-2 font-medium">EO</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: maxRows }, (_, i) => {
                      const home = sortedHome[i];
                      const away = sortedAway[i];
                      const homeExplaind = home?.pid != null ? flaskDCT?.explaind?.[String(home.pid)] : undefined;
                      const awayExplaind = away?.pid != null ? flaskDCT?.explaind?.[String(away.pid)] : undefined;
                      const homeEvents = homeExplaind ? parseEventsFromExplaind(homeExplaind) : undefined;
                      const awayEvents = awayExplaind ? parseEventsFromExplaind(awayExplaind) : undefined;
                      const homeBreakdown = homeExplaind ? getExplainBreakdown(homeExplaind) : undefined;
                      const awayBreakdown = awayExplaind ? getExplainBreakdown(awayExplaind) : undefined;
                      const homeImpact = home ? getImpact(home.pid, home.pts, home.eoPct) : undefined;
                      const awayImpact = away ? getImpact(away.pid, away.pts, away.eoPct) : undefined;
                      const HomeCell = home ? (
                        <td className="py-1 px-2 max-w-[80px]">
                          <PlayerDetailsPopover
                            name={home.name}
                            events={homeEvents}
                            eventsBreakdown={homeBreakdown}
                            impact={homeImpact}
                            subtitle={`${home.pts} pts · EO ${home.eoPct.toFixed(1)}%`}
                            eoSample={eoRecord ? eoSample : undefined}
                            showRanksGained={eoSample === 'local'}
                          >
                            <span className="block w-full truncate cursor-pointer hover:underline text-left">
                              {home.name}
                            </span>
                          </PlayerDetailsPopover>
                        </td>
                      ) : <td className="py-1 px-2" />;
                      const AwayCell = away ? (
                        <td className="py-1 px-2 max-w-[80px]">
                          <PlayerDetailsPopover
                            name={away.name}
                            events={awayEvents}
                            eventsBreakdown={awayBreakdown}
                            impact={awayImpact}
                            subtitle={`${away.pts} pts · EO ${away.eoPct.toFixed(1)}%`}
                            eoSample={eoRecord ? eoSample : undefined}
                            showRanksGained={eoSample === 'local'}
                          >
                            <span className="block w-full truncate cursor-pointer hover:underline text-left">
                              {away.name}
                            </span>
                          </PlayerDetailsPopover>
                        </td>
                      ) : <td className="py-1 px-2" />;
                      return (
                        <tr key={i} className="border-b border-border/50">
                          {HomeCell}
                          <td className="py-1 px-2 text-right tabular-nums font-medium">{home ? home.pts : ''}</td>
                          <td className="py-1 px-2 text-right tabular-nums text-muted-foreground">{home ? `${home.eoPct.toFixed(1)}%` : ''}</td>
                          <td />
                          {AwayCell}
                          <td className="py-1 px-2 text-right tabular-nums font-medium">{away ? away.pts : ''}</td>
                          <td className="py-1 px-2 text-right tabular-nums text-muted-foreground">{away ? `${away.eoPct.toFixed(1)}%` : ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })()}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {/* BPS Race */}
      <div className="border-t border-border">
        <div className="px-3 py-1.5 bg-muted/30">
          <span className="text-[10px] md:text-xs font-semibold text-muted-foreground uppercase">{t('section.bpsRace')}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 p-3">
          <div className="space-y-1">
            <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.home')}</span>
            {isUpcoming ? (
              upcomingHome.length > 0 ? (
                upcomingHome.slice(0, bpsExpanded ? undefined : INITIAL_VISIBLE).map((p, i) => (
                  <UpcomingPlayerRow key={i} name={p.name} eoPct={p.eoPct} showMetric={false} />
                ))
              ) : (
                <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>
              )
            ) : (
              (selectedMatch.bpsHome ?? [])
                .slice(0, bpsExpanded ? undefined : INITIAL_VISIBLE)
                .map((p, i) => (
                  <BPSRow key={i} name={p.name} points={p.points} bonus={bpsBonusMap.get(p.name) ?? 0} />
                ))
            )}
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.away')}</span>
            {isUpcoming ? (
              upcomingAway.length > 0 ? (
                upcomingAway.slice(0, bpsExpanded ? undefined : INITIAL_VISIBLE).map((p, i) => (
                  <UpcomingPlayerRow key={i} name={p.name} eoPct={p.eoPct} showMetric={false} />
                ))
              ) : (
                <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>
              )
            ) : (
              (selectedMatch.bpsAway ?? [])
                .slice(0, bpsExpanded ? undefined : INITIAL_VISIBLE)
                .map((p, i) => (
                  <BPSRow key={i} name={p.name} points={p.points} bonus={bpsBonusMap.get(p.name) ?? 0} />
                ))
            )}
          </div>
        </div>
        {isUpcoming && (upcomingHome.length > 0 || upcomingAway.length > 0) ? (
          <div className="px-3 pb-3">
            <Dialog open={upcomingPlayersModalOpen} onOpenChange={setUpcomingPlayersModalOpen}>
              <DialogTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  {t('action.showAllPlayerPoints')}
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
                <DialogHeader>
                  <DialogTitle className="text-base">
                    {selectedMatch.homeTeam.name} vs {selectedMatch.awayTeam.name} – {t('action.showAllPlayerPoints')}
                  </DialogTitle>
                </DialogHeader>
                <div className="overflow-auto flex-1 min-h-0 -mx-1 px-1">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="text-left py-1.5 px-2 font-medium">{t('misc.home')}</th>
                        <th className="text-right py-1.5 px-2 font-medium">EO</th>
                        <th className="w-4" />
                        <th className="text-left py-1.5 px-2 font-medium">{t('misc.away')}</th>
                        <th className="text-right py-1.5 px-2 font-medium">EO</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: Math.max(upcomingHome.length, upcomingAway.length) }, (_, i) => (
                        <tr key={i} className="border-b border-border/50">
                          <td className="py-1 px-2 truncate max-w-[120px]">{upcomingHome[i]?.name ?? '-'}</td>
                          <td className="py-1 px-2 text-right tabular-nums text-muted-foreground">{upcomingHome[i] ? `${upcomingHome[i].eoPct.toFixed(1)}%` : ''}</td>
                          <td />
                          <td className="py-1 px-2 truncate max-w-[120px]">{upcomingAway[i]?.name ?? '-'}</td>
                          <td className="py-1 px-2 text-right tabular-nums text-muted-foreground">{upcomingAway[i] ? `${upcomingAway[i].eoPct.toFixed(1)}%` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        ) : !isUpcoming && ((selectedMatch.bpsHome?.length ?? 0) > INITIAL_VISIBLE || (selectedMatch.bpsAway?.length ?? 0) > INITIAL_VISIBLE) ? (
          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={() => setBpsExpanded(!bpsExpanded)}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {bpsExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  {t('action.showLess')}
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  {t('action.showAllN').replace('{n}', String(Math.max(selectedMatch.bpsHome?.length ?? 0, selectedMatch.bpsAway?.length ?? 0)))}
                </>
              )}
            </button>
          </div>
        ) : null}
      </div>

      {/* DEFCON */}
      {(isUpcoming || (selectedMatch.defconHome?.length ?? 0) > 0 || (selectedMatch.defconAway?.length ?? 0) > 0) && (
      <div className="border-t border-border">
        <div className="px-3 py-1.5 bg-muted/30">
          <span className="text-[10px] md:text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
          <Icon path={mdiWall} size={14/24} className="flex-shrink-0" style={{ width: 14, height: 14 }} />
          {t('section.defcon')}
        </span>
        </div>
        <div className="grid grid-cols-2 gap-3 p-3">
          <div className="space-y-1">
            <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.home')}</span>
            {isUpcoming ? (
              upcomingHome.length > 0 ? (
                upcomingHome.slice(0, defconExpanded ? undefined : INITIAL_VISIBLE).map((p, i) => (
                  <UpcomingPlayerRow key={i} name={p.name} eoPct={p.eoPct} showMetric={false} />
                ))
              ) : (
                <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>
              )
            ) : (selectedMatch.defconHome ?? []).length > 0 ? (
              (selectedMatch.defconHome ?? [])
                .slice(0, defconExpanded ? undefined : INITIAL_VISIBLE)
                .map((p, i) => (
                  <DefconRow key={i} {...p} />
                ))
            ) : (
              <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>
            )}
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.away')}</span>
            {isUpcoming ? (
              upcomingAway.length > 0 ? (
                upcomingAway.slice(0, defconExpanded ? undefined : INITIAL_VISIBLE).map((p, i) => (
                  <UpcomingPlayerRow key={i} name={p.name} eoPct={p.eoPct} showMetric={false} />
                ))
              ) : (
                <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>
              )
            ) : (selectedMatch.defconAway ?? []).length > 0 ? (
              (selectedMatch.defconAway ?? [])
                .slice(0, defconExpanded ? undefined : INITIAL_VISIBLE)
                .map((p, i) => (
                  <DefconRow key={i} {...p} />
                ))
            ) : (
              <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>
            )}
          </div>
        </div>
        {!isUpcoming && ((selectedMatch.defconHome?.length ?? 0) > INITIAL_VISIBLE || (selectedMatch.defconAway?.length ?? 0) > INITIAL_VISIBLE) ? (
          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={() => setDefconExpanded(!defconExpanded)}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {defconExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  {t('action.showLess')}
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  {t('action.showAllN').replace('{n}', String(Math.max(selectedMatch.defconHome?.length ?? 0, selectedMatch.defconAway?.length ?? 0)))}
                </>
              )}
            </button>
          </div>
        ) : null}
      </div>
      )}
    </div>
  );
}

export function GamesSection({ matches, calcPoints, dctCalcPoints, top10k, local, elite, types, teams, players, flaskDCT, scaledOnePt, variant = 'full' }: GamesSectionProps) {
  const { t } = useLanguage();
  const [infoOpen, setInfoOpen] = useState(false);
  const [eoSample, setEoSample] = useState<GamesEOSample>('local');
  const [hideGains, setHideGains] = useState(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(matches[0]?.id ?? null);

  const eoRecord = useMemo((): Record<string, number> | undefined => {
    if (eoSample === 'local' && local) return local;
    if (eoSample === 'top10k' && top10k) return top10k;
    if (eoSample === 'elite' && elite) return elite;
    return top10k ?? local ?? elite;
  }, [eoSample, top10k, local, elite]);

  useEffect(() => {
    const available = (eoSample === 'local' && local) || (eoSample === 'top10k' && top10k) || (eoSample === 'elite' && elite);
    if (!available) {
      if (local) setEoSample('local');
      else if (top10k) setEoSample('top10k');
      else if (elite) setEoSample('elite');
    }
  }, [eoSample, top10k, local, elite]);

  useEffect(() => {
    if (variant !== 'rank' || matches.length === 0) return;
    if (!selectedMatchId || !matches.some((m) => m.id === selectedMatchId)) {
      setSelectedMatchId(matches[0].id);
    }
  }, [variant, matches, selectedMatchId]);

  const selectedMatch = useMemo(() => {
    if (variant !== 'rank' || !selectedMatchId) return matches[0] ?? null;
    return matches.find((m) => m.id === selectedMatchId) ?? matches[0] ?? null;
  }, [variant, selectedMatchId, matches]);

  const isRankVariant = variant === 'rank';

  return (
    <div className="space-y-4">
      {/* Single header: title + EO sample + (rank: game dropdown) + (full: hide gains) + info */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 bg-muted/50 rounded-xl border border-border">
        <div className="flex items-center gap-2">
          <span className="text-lg">🏟️</span>
          <h3 className="font-display font-bold text-sm md:text-base">{t('section.gamesBonusDefcon')}</h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {isRankVariant && matches.length > 0 && (
            <Select value={selectedMatchId ?? matches[0].id} onValueChange={setSelectedMatchId}>
              <SelectTrigger className="w-[140px] md:w-[180px] h-8 text-xs bg-background" title={t('games.selectGame')}>
                <SelectValue placeholder={t('games.selectGame')} />
              </SelectTrigger>
              <SelectContent className="bg-card border border-border z-50">
                {matches.map((m) => {
                  const statusLabel = m.status === 'live'
                    ? (m.minute != null ? `${t('status.live')} ${m.minute}'` : t('status.live'))
                    : m.status === 'done'
                    ? t('status.done')
                    : t('status.upcoming');
                  return (
                    <SelectItem key={m.id} value={m.id} className="text-xs">
                      {m.homeTeam.name} vs {m.awayTeam.name}. {statusLabel}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
          {!isRankVariant && (
            <button
              type="button"
              onClick={() => setHideGains((v) => !v)}
              className={cn(
                "flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors",
                hideGains ? "bg-muted border-border text-foreground" : "bg-background border-border text-muted-foreground hover:text-foreground"
              )}
              title={t('games.hideGains')}
            >
              {hideGains ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {t('games.hideGains')}
            </button>
          )}
          {(top10k || local || elite) && (
            <Select value={eoSample} onValueChange={(v) => setEoSample(v as GamesEOSample)}>
              <SelectTrigger className="w-[90px] md:w-[100px] h-8 text-xs bg-background" title={t('eo.chooseSample')}>
                <SelectValue placeholder={t('eo.chooseSample')} />
              </SelectTrigger>
              <SelectContent className="bg-card border border-border z-50">
                {EOSAMPLE_OPTIONS.filter((opt) => (opt.value === 'local' && local) || (opt.value === 'top10k' && top10k) || (opt.value === 'elite' && elite)).map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {t(opt.labelKey)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Popover open={infoOpen} onOpenChange={setInfoOpen}>
            <PopoverTrigger asChild>
              <button className="p-1">
                <Info className="h-4 w-4 text-muted-foreground hover:text-foreground transition-colors" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="max-w-xs">
              <p className="text-sm">{t('games.infoDescription')}</p>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {isRankVariant ? (
        selectedMatch && (
          <GameCard
            key={selectedMatch.id}
            match={selectedMatch}
            calcPoints={calcPoints}
            dctCalcPoints={dctCalcPoints}
            top10k={top10k}
            local={local}
            elite={elite}
            types={types}
            teams={teams}
            players={players}
            flaskDCT={flaskDCT}
            scaledOnePt={scaledOnePt}
            eoRecord={eoRecord}
            eoSample={eoSample}
            hideGains={false}
          />
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {matches.map((match) => (
            <GameCard
              key={match.id}
              match={match}
              calcPoints={calcPoints}
              dctCalcPoints={dctCalcPoints}
              top10k={top10k}
              local={local}
              elite={elite}
              types={types}
              teams={teams}
              players={players}
              flaskDCT={flaskDCT}
              scaledOnePt={scaledOnePt}
              eoRecord={eoRecord}
              eoSample={eoSample}
              hideGains={hideGains}
            />
          ))}
        </div>
      )}
    </div>
  );
}