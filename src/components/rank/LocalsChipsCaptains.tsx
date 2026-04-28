import { useState, useEffect } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { fetchLocals, type LocalsData, type LocalTier } from '@/services/locals-api';
import type { PlayersJSON } from '@/types/flask-dct';
import type { TeamEventsPitchData, UnifiedThreat } from '@/types/fpl-data';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';
import { ThreatDetailsPopover } from '@/components/common/ThreatDetailsPopover';

const getShirtUrl = (clubId: number) =>
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

/** Left border color for status (captain/triple captain cards) */
const STATUS_BORDER: Record<string, string> = {
  played: 'border-l-slate-400 dark:border-l-slate-500',
  playing: 'border-l-amber-500 dark:border-l-amber-400',
  'to-play': 'border-l-emerald-500 dark:border-l-emerald-400',
  'not-playing': 'border-l-red-500 dark:border-l-red-400',
  bench: 'border-l-slate-400 dark:border-l-slate-500',
};

/** Parse tier name to get approximate rank range [min, max] for matching */
function tierRankRange(name: string): [number, number] | null {
  const n = name.replace(/\s/g, '');
  const topMatch = n.match(/^Top(\d+)([KkMm])?$/);
  if (topMatch) {
    let max = parseInt(topMatch[1], 10);
    if (topMatch[2]?.toLowerCase() === 'k') max *= 1000;
    else if (topMatch[2]?.toLowerCase() === 'm') max *= 1000000;
    return [1, max];
  }
  const rangeMatch = n.match(/^(\d+(?:\.\d+)?)([KkMm])?-(\d+(?:\.\d+)?)([KkMm])?$/);
  if (rangeMatch) {
    let min = parseFloat(rangeMatch[1]);
    if (rangeMatch[2]?.toLowerCase() === 'k') min *= 1000;
    else if (rangeMatch[2]?.toLowerCase() === 'm') min *= 1000000;
    let max = parseFloat(rangeMatch[3]);
    if (rangeMatch[4]?.toLowerCase() === 'k') max *= 1000;
    else if (rangeMatch[4]?.toLowerCase() === 'm') max *= 1000000;
    return [min, max];
  }
  return null;
}

function findTierIndexForRank(locals: LocalTier[], rank: number): number {
  for (let i = 0; i < locals.length; i++) {
    const range = tierRankRange(locals[i].name);
    if (range && rank >= range[0] && rank <= range[1]) return i;
  }
  // Fallback: Overall or last numeric tier
  const overallIdx = locals.findIndex((t) => t.index === 'overall');
  if (overallIdx >= 0) return overallIdx;
  return Math.min(locals.length - 1, 16); // Default to a mid-tier
}

function findTeamPlayer(teamPlayers: TeamEventsPitchData | undefined, name: string) {
  if (!teamPlayers || !name) return undefined;
  const all = [
    teamPlayers.goalkeeper,
    ...(teamPlayers.defenders || []),
    ...(teamPlayers.midfielders || []),
    ...(teamPlayers.forwards || []),
  ].filter((p): p is NonNullable<typeof p> => p?.name != null);
  return all.find((p) => p.name && p.name.toLowerCase() === name.toLowerCase());
}

function findThreatByName(threats: UnifiedThreat[] | undefined, name: string): UnifiedThreat | undefined {
  if (!threats || !name) return undefined;
  return threats.find((t) => t.name && t.name.toLowerCase() === name.toLowerCase());
}

interface LocalsChipsCaptainsProps {
  gw: number;
  userRank?: number;
  players: PlayersJSON;
  teams?: Record<string, number>; // playerId -> clubId
  /** Team players with events+impact – for popover when player is in your team */
  teamPlayers?: TeamEventsPitchData;
  /** Threats – for popover when player is not in your team (events + impact) */
  unifiedThreats?: UnifiedThreat[];
}

const CHIP_LABELS: Record<string, string> = {
  wildcard: 'WC',
  freehit: 'FH',
  bboost: 'BB',
  '3xc': '3XC',
  none: '—',
};

export function LocalsChipsCaptains({ gw, userRank, players, teams = {}, teamPlayers, unifiedThreats }: LocalsChipsCaptainsProps) {
  const { t } = useLanguage();
  const [data, setData] = useState<LocalsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [captainsExpanded, setCaptainsExpanded] = useState(false);
  const [tripleCaptainsExpanded, setTripleCaptainsExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchLocals(gw)
      .then((d) => {
        if (!cancelled && d) {
          setData(d);
          if (userRank && d.locals.length > 0) {
            const idx = findTierIndexForRank(d.locals, userRank);
            setSelectedIdx(idx);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gw, userRank]);

  const getName = (pid: number) => players[String(pid)] ?? `#${pid}`;
  const getClubId = (pid: number) => teams[String(pid)] ?? 0;

  if (loading) {
    return (
      <div className="bg-card rounded-xl border border-border p-8 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!data || data.locals.length === 0) {
    return null;
  }

  const tier = data.locals[selectedIdx];
  const chipPctGw = tier.this_gw.chip_percent;
  const chipPctOverall = tier.overall.chip_percent;

  const tierOptions = data.locals
    .filter((lt) => typeof lt.index === 'number' || ['top1m', 'elite', 'overall'].includes(String(lt.index)))
    .slice(0, 22);

  const renderCaptainCard = ([pid, pct]: [number, number]) => {
    const name = getName(pid);
    const teamPlayer = findTeamPlayer(teamPlayers, name);
    const threat = findThreatByName(unifiedThreats, name);
    // Show raw points (not × captain/TC mul) so all cards are comparable
    const points = teamPlayer
      ? (teamPlayer.impact?.myMul && teamPlayer.impact.myMul > 1 ? teamPlayer.points / teamPlayer.impact.myMul : teamPlayer.points)
      : threat?.points;
    const status = teamPlayer?.status ?? threat?.status;
    const statusBorder = status && STATUS_BORDER[status] ? STATUS_BORDER[status] : '';
    const cardContent = (
      <div className={cn(
        "flex items-center gap-1.5 pl-2 pr-2 py-1.5 bg-muted/30 rounded-lg cursor-pointer hover:ring-2 hover:ring-primary/30 transition-all border-l-4",
        statusBorder || "border-l-transparent"
      )}>
        <img src={getShirtUrl(getClubId(pid))} alt="" className="h-5 w-5 object-contain flex-shrink-0" />
        <span className="text-xs font-medium truncate min-w-0 flex-1">{name}</span>
        {typeof points === 'number' && <span className="text-xs font-semibold tabular-nums flex-shrink-0">{points}</span>}
        <span className="text-xs text-muted-foreground flex-shrink-0">{(pct * 100).toFixed(1)}%</span>
      </div>
    );
    if (teamPlayer) {
      const hasEvents = (teamPlayer.events && Object.keys(teamPlayer.events).length > 0) || (teamPlayer.eventsBreakdown && teamPlayer.eventsBreakdown.length > 0);
      const hasImpact = teamPlayer.impact !== undefined;
      return (
        <PlayerDetailsPopover
          key={pid}
          name={name}
          events={teamPlayer.events}
          eventsBreakdown={teamPlayer.eventsBreakdown}
          impact={hasImpact ? teamPlayer.impact : undefined}
          priceProgress={teamPlayer.priceProgress}
          subtitle={!hasEvents && !hasImpact ? `${(pct * 100).toFixed(1)}% ${t('stats.captain')} · ${tier.name}` : undefined}
        >
          {cardContent}
        </PlayerDetailsPopover>
      );
    }
    if (threat) {
      return <ThreatDetailsPopover key={pid} threat={threat}>{cardContent}</ThreatDetailsPopover>;
    }
    return (
      <PlayerDetailsPopover key={pid} name={name} subtitle={`${(pct * 100).toFixed(1)}% ${t('stats.captain')} · ${tier.name}`}>
        {cardContent}
      </PlayerDetailsPopover>
    );
  };

  const renderTripleCaptainCard = ([pid, pct]: [number, number]) => {
    const name = getName(pid);
    const teamPlayer = findTeamPlayer(teamPlayers, name);
    const threat = findThreatByName(unifiedThreats, name);
    // Show raw points (not × captain/TC mul) so all cards are comparable
    const points = teamPlayer
      ? (teamPlayer.impact?.myMul && teamPlayer.impact.myMul > 1 ? teamPlayer.points / teamPlayer.impact.myMul : teamPlayer.points)
      : threat?.points;
    const status = teamPlayer?.status ?? threat?.status;
    const statusBorder = status && STATUS_BORDER[status] ? STATUS_BORDER[status] : '';
    const cardContent = (
      <div className={cn(
        "flex items-center gap-1.5 pl-2 pr-2 py-1.5 bg-amber-500/10 dark:bg-amber-500/20 rounded-lg cursor-pointer hover:ring-2 hover:ring-primary/30 transition-all border-l-4",
        statusBorder || "border-l-transparent"
      )}>
        <img src={getShirtUrl(getClubId(pid))} alt="" className="h-5 w-5 object-contain flex-shrink-0" />
        <span className="text-xs font-medium truncate min-w-0 flex-1">{name}</span>
        {typeof points === 'number' && <span className="text-xs font-semibold tabular-nums flex-shrink-0">{points}</span>}
        <span className="text-xs text-muted-foreground flex-shrink-0">{(pct * 100).toFixed(1)}%</span>
      </div>
    );
    if (teamPlayer) {
      const hasEvents = (teamPlayer.events && Object.keys(teamPlayer.events).length > 0) || (teamPlayer.eventsBreakdown && teamPlayer.eventsBreakdown.length > 0);
      const hasImpact = teamPlayer.impact !== undefined;
      return (
        <PlayerDetailsPopover
          key={pid}
          name={name}
          events={teamPlayer.events}
          eventsBreakdown={teamPlayer.eventsBreakdown}
          impact={hasImpact ? teamPlayer.impact : undefined}
          priceProgress={teamPlayer.priceProgress}
          subtitle={!hasEvents && !hasImpact ? `${(pct * 100).toFixed(1)}% 3XC · ${tier.name}` : undefined}
        >
          {cardContent}
        </PlayerDetailsPopover>
      );
    }
    if (threat) {
      return <ThreatDetailsPopover key={pid} threat={threat}>{cardContent}</ThreatDetailsPopover>;
    }
    return (
      <PlayerDetailsPopover key={pid} name={name} subtitle={`${(pct * 100).toFixed(1)}% 3XC · ${tier.name}`}>
        {cardContent}
      </PlayerDetailsPopover>
    );
  };

  const captainsVisible = captainsExpanded ? tier.captains : tier.captains.slice(0, 4);
  const captainsExtra = tier.captains.length - 4;
  const tripleVisible = tripleCaptainsExpanded ? tier.triple_captains : tier.triple_captains.slice(0, 2);
  const tripleExtra = tier.triple_captains.length - 2;

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">📊</span>
        <h3 className="font-display font-bold text-sm md:text-base">
          {t('locals.title')}
        </h3>
      </div>

      <div className="p-4 space-y-4">
        {/* Tier selector: dropdown on mobile, buttons on desktop */}
        <div className="flex flex-col gap-2">
          <Select value={String(selectedIdx)} onValueChange={(v) => setSelectedIdx(parseInt(v, 10))}>
            <SelectTrigger className="w-full md:hidden h-9 text-xs bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card border border-border z-50 max-h-[70vh] overflow-y-auto">
              {tierOptions.map((lt) => {
                const idx = data.locals.indexOf(lt);
                const range = tierRankRange(lt.name);
                const isUserTier = userRank != null && range != null && userRank >= range[0] && userRank <= range[1];
                return (
                  <SelectItem key={String(lt.index)} value={String(idx)} className="text-xs">
                    {lt.name}{isUserTier ? ' ★' : ''}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <div className="hidden md:flex flex-wrap gap-1.5">
            {tierOptions.map((lt) => {
              const idx = data.locals.indexOf(lt);
              const isSelected = selectedIdx === idx;
              const range = tierRankRange(lt.name);
              const isUserTier = userRank != null && range != null && userRank >= range[0] && userRank <= range[1];
              return (
                <button
                  key={String(lt.index)}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={cn(
                    'px-2 py-1 text-xs font-medium rounded-md transition-colors',
                    isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted',
                    isUserTier && !isSelected && 'ring-1 ring-primary/50'
                  )}
                >
                  {lt.name}
                  {isUserTier && ' ★'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Chip usage this GW */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            {t('locals.chipsThisGw')}
          </h4>
          <div className="flex flex-wrap gap-2">
            {Object.entries(chipPctGw).map(([key, pct]) => (
              <div
                key={key}
                className="px-2.5 py-1.5 bg-muted/30 rounded-lg text-center min-w-[52px]"
              >
                <span className="block text-[10px] text-muted-foreground">
                  {CHIP_LABELS[key] ?? key}
                </span>
                <span className="font-bold text-sm">{pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Chip usage overall */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            {t('locals.chipsOverall')}
          </h4>
          <div className="flex flex-wrap gap-2">
            {Object.entries(chipPctOverall).map(([key, pct]) => (
              <div
                key={key}
                className="px-2.5 py-1.5 bg-muted/30 rounded-lg text-center min-w-[52px]"
              >
                <span className="block text-[10px] text-muted-foreground">
                  {CHIP_LABELS[key] ?? key}
                </span>
                <span className="font-bold text-sm">{pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Top captains: 4 visible, expand for rest */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            {t('locals.topCaptains')}
          </h4>
          <div className="flex flex-wrap gap-2">
            {captainsVisible.map(renderCaptainCard)}
          </div>
          {captainsExtra > 0 && !captainsExpanded && (
            <button
              type="button"
              onClick={() => setCaptainsExpanded(true)}
              className="mt-2 text-xs text-primary hover:underline font-medium"
            >
              {t('action.showMore')} (+{captainsExtra})
            </button>
          )}
          {captainsExpanded && captainsExtra > 0 && (
            <button
              type="button"
              onClick={() => setCaptainsExpanded(false)}
              className="mt-2 text-xs text-primary hover:underline font-medium"
            >
              {t('action.showLess')}
            </button>
          )}
        </div>

        {/* Top triple captains: 2 visible, expand for rest */}
        {tier.triple_captains.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              {t('locals.topTripleCaptains')}
            </h4>
            <div className="flex flex-wrap gap-2">
              {tripleVisible.map(renderTripleCaptainCard)}
            </div>
            {tripleExtra > 0 && !tripleCaptainsExpanded && (
              <button
                type="button"
                onClick={() => setTripleCaptainsExpanded(true)}
                className="mt-2 text-xs text-primary hover:underline font-medium"
              >
                {t('action.showMore')} (+{tripleExtra})
              </button>
            )}
            {tripleCaptainsExpanded && tripleExtra > 0 && (
              <button
                type="button"
                onClick={() => setTripleCaptainsExpanded(false)}
                className="mt-2 text-xs text-primary hover:underline font-medium"
              >
                {t('action.showLess')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
