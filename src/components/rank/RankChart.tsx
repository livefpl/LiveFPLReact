import { useMemo, useState } from 'react';
import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import {
  Area,
  AreaChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceDot,
  ReferenceLine,
  Legend,
  LabelList,
} from 'recharts';
import type { FeedEvent } from '@/types/fpl-data';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useLanguage } from '@/contexts/LanguageContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { isAmbiguousEventTitle } from '@/lib/utils';
import { TEAM_NAME_TO_CODE } from '@/services/fpl-static-data';

const ONE_PT_RANK = 11000; // Approx ranks per point

const eventTypeIcon: Record<string, string> = {
  goal: '⚽',
  assist: '🅰️', // same as live games (TeamEventsPitch / EventEmojisRow)
  save: '🧤',
  bonus: '⭐',
  defcon: '🧱', // wall/brick icon for chart SVG and tooltip fallback
  card: '🟨',
  sub: '🔁',
  kickoff: '▶️',
  other: '•',
};

const maxNameLen = 10;

function formatDetailName(raw: string): string {
  const trimmed = raw.replace(/\s*\([^)]+\)\s*$/, '').trim();
  if (!trimmed) return '';
  return trimmed.length > maxNameLen ? `${trimmed.slice(0, maxNameLen - 1)}…` : trimmed;
}

/** Role from detail name: API uses "Name (Scorer)" / "Name (Assist)" etc. Bonus/other must not count as scorer/assister. */
function getGoalDetailRole(name: string): 'scorer' | 'assister' | null {
  const match = (name ?? '').match(/\s*\(([^)]+)\)\s*$/);
  const label = match ? match[1].trim().toLowerCase() : '';
  if (/scorer|goal|g\b/.test(label)) return 'scorer';
  if (/assist|a\b/.test(label)) return 'assister';
  return null;
}

/** For goal events: show only the actual scorer or assister (by label), whichever had bigger impact. Never show bonus/other as scorer/assister. */
function getGoalLabel(ev: FeedEvent): string {
  const details = ev.details ?? [];
  if (!details.length) return eventTypeIcon.goal;
  const scorerAndAssister = details.filter((d) => getGoalDetailRole(d.name ?? '') !== null);
  const goalOrAssistOnly =
    scorerAndAssister.length > 0
      ? scorerAndAssister
      : (() => {
          const byDelta = [...details].sort((a, b) => b.delta - a.delta);
          return byDelta[1] ? [byDelta[0], byDelta[1]] : [byDelta[0]];
        })();
  const primary = goalOrAssistOnly.reduce((best, d) => (Math.abs(d.impact) > Math.abs(best.impact) ? d : best));
  const icon = getGoalDetailRole(primary.name ?? '') === 'assister' ? '🅰️' : '⚽';
  const name = formatDetailName(primary.name ?? '');
  return name ? `${icon} ${name}` : icon;
}

/** First player name from event details (strip parenthetical), for non-goal types. */
function getFirstPlayerName(ev: FeedEvent): string {
  const raw = ev.details?.[0]?.name ?? '';
  return formatDetailName(raw);
}

/** True if event is DEFCON (by type or by title so multi-defcon from API is not shown as assist). */
function isDefconEvent(ev: FeedEvent): boolean {
  if (ev.type === 'defcon') return true;
  const title = (ev.title ?? '').trim();
  return /^[🧱▣]/.test(title) || title.toLowerCase().includes('defcon');
}

/** Short label for chart: icon + scorer/defconer/team code where relevant. Tooltip/modal keep full title. */
function getChartEventLabel(ev: FeedEvent): string {
  const t = (ev.title ?? '').toLowerCase();
  const effectiveType = isDefconEvent(ev) ? 'defcon' : ev.type;
  const icon = eventTypeIcon[effectiveType] ?? '•';
  const name = getFirstPlayerName(ev);

  if (ev.title?.includes(' CS added')) {
    const beforeCs = ev.title.replace(/\s+CS added\s*$/i, '').trim();
    const teamNames = beforeCs.split(/\s+and\s+|,\s*/).map((s) => s.trim()).filter(Boolean);
    const codes = teamNames.map((n) => TEAM_NAME_TO_CODE[n] ?? n).slice(0, 2);
    return codes.length ? `🛡️ ${codes.join(', ')}` : '🛡️';
  }
  if (t.includes('conceded')) return name ? `⚽− ${name}` : '⚽−';
  if (ev.type === 'other' && (ev.title === 'Minutes Update' || ev.title === 'min60' || ev.title?.includes('60 minutes'))) return '🕐';
  if (ev.type === 'kickoff') return '▶️';
  if (ev.type === 'bonus') return '⭐';
  if (ev.type === 'goal') return getGoalLabel(ev);
  if (name && ['assist', 'save', 'defcon', 'card', 'sub'].includes(effectiveType)) return `${icon} ${name}`;
  return icon;
}

interface DataPoint {
  index: number;
  timeLabel: string;
  rank: number;
  ts: number; // For sorting
  label?: string;
  event?: FeedEvent;
  isHit?: boolean;
  isStart?: boolean;
  isEnd?: boolean;
}

interface RankChartProps {
  events: FeedEvent[];
  games?: { id: string; name: string }[];
  oldRank: number;
  rankPostSubs: number;
  transferCost: number;
  /** When set (e.g. from nearest milestone), used for hit + no interpolation (k=1). When omitted, onePt is estimated from events and curve is scaled to match end rank. */
  onePt?: number;
}

function getGameName(ev: FeedEvent, games: { id: string; name: string }[] = []): string {
  const g = games.find((x) => x.id === ev.gameId);
  if (g?.name) return g.name;
  const parts = ev.subtitle?.split(' · ') || [];
  const vsPart = parts.find((p) => p.includes(' vs '));
  if (vsPart?.trim()) return vsPart.trim();
  const hyphenPart = parts.find((p) => {
    const t = p.trim();
    if (!t.includes('-')) return false;
    const [a, b] = t.split('-').map((s) => s.trim());
    return a && b && /[a-zA-Z]/.test(a) && /[a-zA-Z]/.test(b);
  });
  return hyphenPart?.trim() || (ev.gameId ? `Game ${ev.gameId}` : '');
}

function formatRank(rank: number) {
  if (rank >= 1_000_000) return `${(rank / 1_000_000).toFixed(2)}M`;
  if (rank >= 1_000) return `${(rank / 1_000).toFixed(0)}k`;
  return rank.toLocaleString();
}

export function RankChart({ events, games = [], oldRank, rankPostSubs, transferCost, onePt: onePtProp }: RankChartProps) {
  const { t } = useLanguage();
  const isMobile = useIsMobile();
  // Desktop default: top 10; mobile default: top 5. User can override with 0 (none), 5, or 10.
  const [eventNamesLimitOverride, setEventNamesLimitOverride] = useState<0 | 5 | 10 | 15 | null>(null);
  const eventNamesLimit = eventNamesLimitOverride ?? (isMobile ? 5 : 10);
  const showEventNames = eventNamesLimit > 0;
  const [selectedLabelEvent, setSelectedLabelEvent] = useState<{ title: string; gameName: string; rankImpact: number } | null>(null);

  const { dataPoints, chartData, eventPointsForLabelsSorted } = useMemo(() => {
    // Use provided onePt (e.g. from nearest milestone) or estimate from events
    let onePt = onePtProp ?? ONE_PT_RANK;
    if (onePtProp == null) {
      const withImpact = events.filter((e) => Math.abs(e.pointsImpact) > 0.01);
      if (withImpact.length > 0) {
        const sum = withImpact.reduce(
          (acc, e) => acc + Math.abs(e.rankImpact) / Math.abs(e.pointsImpact),
          0
        );
        onePt = Math.round(sum / withImpact.length) || ONE_PT_RANK;
      }
    }

    const hitRankImpact =
      transferCost > 0 ? Math.round(transferCost * onePt) : 0;

    // Sort events by timestamp ascending (chronological)
    const sortedEvents = [...events].sort((a, b) => {
      const tsA = parseInt(String(a.id).split('-')[0], 10) || 0;
      const tsB = parseInt(String(b.id).split('-')[0], 10) || 0;
      return tsA - tsB;
    });

    const points: DataPoint[] = [];

    // 1. GW Start
    points.push({
      index: 0,
      timeLabel: t('chart.gwStart'),
      rank: oldRank,
      ts: 0,
      label: `Start: ${formatRank(oldRank)}`,
      isStart: true,
    });

    // 2. Hit (if any)
    if (hitRankImpact > 0) {
      points.push({
        index: 1,
        timeLabel: t('chart.hit').replace('{n}', String(transferCost)),
        rank: oldRank + hitRankImpact,
        ts: 1,
        label: `Hit: -${transferCost} pts ≈ ${formatRank(hitRankImpact)} rank drop`,
        isHit: true,
      });
    }

    // Start rank after hit
    const R0 = hitRankImpact > 0 ? oldRank + hitRankImpact : oldRank;
    // When onePt is provided (milestone), no interpolation: k=1. Otherwise scale so curve ends at rankPostSubs.
    const estimatedGain = sortedEvents.reduce((s, e) => s + e.rankImpact, 0);
    const delta = R0 - rankPostSubs;
    const signsAgree = (delta >= 0 && estimatedGain >= 0) || (delta <= 0 && estimatedGain <= 0);
    const useInterpolation = onePtProp == null;
    const k = useInterpolation && estimatedGain !== 0 && signsAgree ? delta / estimatedGain : 1;

    // 3. Events - cumulative impact (scaled by k when interpolating)
    const hasMultipleDays = (() => {
      const dates = new Set(
        sortedEvents
          .map((e) => {
            const ts = e.ts ?? parseInt(String(e.id).split('-')[0], 10);
            if (!ts) return null;
            return new Date(ts * 1000).toDateString();
          })
          .filter(Boolean)
      );
      return dates.size > 1;
    })();
    let cumulativeScaled = 0;
    sortedEvents.forEach((ev, i) => {
      cumulativeScaled += k * ev.rankImpact;
      const ts = ev.ts ?? (parseInt(String(ev.id).split('-')[0], 10) || points.length * 1000);
      const timeLabel = hasMultipleDays && ev.dateTime ? ev.dateTime : ev.dateTime || ev.time || `${i + 1}`;
      points.push({
        index: points.length,
        timeLabel,
        rank: Math.round(R0 - cumulativeScaled),
        ts,
        label: ev.title,
        event: ev,
      });
    });

    // 4. Now - force to rankPostSubs
    points.push({
      index: points.length,
      timeLabel: t('chart.now'),
      rank: rankPostSubs,
      ts: sortedEvents.length > 0
        ? Math.max(...sortedEvents.map((e) => parseInt(String(e.id).split('-')[0], 10) || 0)) + 1
        : 1000000,
      label: `Current: ${formatRank(rankPostSubs)}`,
      isEnd: true,
    });

    const chartData = points.map((p) => ({
      ...p,
      rankDisplay: formatRank(p.rank),
    }));

    // Events with rank impact above threshold (5% on mobile, 3.5% on desktop), excluding ambiguous titles
    const impactThreshold = oldRank * (isMobile ? 0.05 : 0.035);
    const allEventPoints = points.filter((p): p is typeof p & { event: NonNullable<typeof p.event> } => !!p.event);
    const eventPointsQualified = allEventPoints.filter(
      (p) =>
        Math.abs(p.event.rankImpact) > impactThreshold &&
        !isAmbiguousEventTitle(p.event.title)
    );
    // Sorted by impact (desc); cap at 15 so we have enough for "top 15" option. Slice by limit in render.
    const eventPointsForLabelsSorted =
      eventPointsQualified.length >= 15
        ? [...eventPointsQualified].sort((a, b) => Math.abs(b.event.rankImpact) - Math.abs(a.event.rankImpact)).slice(0, 15)
        : [...allEventPoints]
            .sort((a, b) => Math.abs(b.event.rankImpact) - Math.abs(a.event.rankImpact))
            .slice(0, 15);

    return { dataPoints: points, chartData, eventPointsForLabelsSorted };
  }, [events, oldRank, rankPostSubs, transferCost, onePtProp, t, isMobile]);

  const labelIndices = useMemo(() => {
    if (eventNamesLimit === 0) return new Set<number>();
    return new Set(eventPointsForLabelsSorted.slice(0, eventNamesLimit).map((p) => p.index));
  }, [eventNamesLimit, eventPointsForLabelsSorted]);

  if (chartData.length < 2) return null;

  const config = {
    rank: {
      label: 'Rank',
      color: 'hsl(var(--primary))',
    },
  };

  return (
    <ChartContainer config={config} className="h-[280px] w-full min-w-0 !aspect-auto !justify-stretch [&_.recharts-reference-line_circle]:hidden [&_.recharts-responsive-container]:!w-full">
      <AreaChart
        data={chartData}
        margin={{ top: 28, right: 12, left: 4, bottom: 4 }}
      >
        <defs>
          <linearGradient id="rankGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
        <ReferenceLine
          y={oldRank}
          stroke="hsl(var(--muted-foreground))"
          strokeDasharray="6 4"
          strokeOpacity={0.9}
        />
        <XAxis
          dataKey="timeLabel"
          tick={{ fontSize: 10 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          dataKey="rank"
          tickFormatter={formatRank}
          tick={{ fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          reversed
          domain={['auto', 'auto']}
        />
        <Tooltip
          content={
            <ChartTooltipContent
              formatter={(value, _name, _item, _index, payload) => {
                const p = payload as DataPoint;
                if (p?.event) return null;
                return [formatRank(Number(value)), 'Rank'];
              }}
              labelFormatter={(_, payload) => {
                const p = payload[0]?.payload as DataPoint;
                if (p?.event) {
                  const icon = eventTypeIcon[isDefconEvent(p.event) ? 'defcon' : p.event.type] || '•';
                  const gameName = getGameName(p.event, games);
                  return (
                    <div className="space-y-1">
                      <div className="font-medium">{p.timeLabel}</div>
                      {gameName && (
                        <div className="text-primary font-medium text-xs">{gameName}</div>
                      )}
                      <div className="text-muted-foreground text-xs flex items-center gap-1">
                        {isDefconEvent(p.event) ? (
                          <Icon path={mdiWall} size="14px" className="shrink-0" style={{ width: 14, height: 14, minWidth: 14, minHeight: 14 }} />
                        ) : (
                          icon
                        )}{' '}
                        {isDefconEvent(p.event) ? p.event.title.replace(/^🧱\s*/, '').replace(/^▣\s*/, '').trim() : p.event.title}
                      </div>
                      <div className="text-xs space-y-0.5">
                        <div>{t('chart.liveRank')}: {formatRank(p.rank)}</div>
                        <div>{t('chart.rankChange')}: {p.event.rankImpact > 0 ? '+' : ''}{p.event.rankImpact.toLocaleString()}</div>
                      </div>
                    </div>
                  );
                }
                if (p?.isHit)
                  return (
                    <div>
                      <div className="font-medium">{p.timeLabel}</div>
                      <div className="text-muted-foreground text-xs">
                        {t('chart.hitApplied')}
                      </div>
                    </div>
                  );
                if (p?.isStart)
                  return (
                    <div>
                      <div className="font-medium">{p.timeLabel}</div>
                      <div className="text-muted-foreground text-xs">
                        {t('chart.rankAtStart')}
                      </div>
                    </div>
                  );
                if (p?.isEnd)
                  return (
                    <div>
                      <div className="font-medium">{p.timeLabel}</div>
                      <div className="text-muted-foreground text-xs">
                        {t('chart.currentRank')}
                      </div>
                    </div>
                  );
                return p?.timeLabel;
              }}
            />
          }
        />
        <Area
          type="monotone"
          dataKey="rank"
          stroke="hsl(var(--primary))"
          strokeWidth={2}
          fill="url(#rankGradient)"
        >
          <LabelList
            dataKey="rank"
            content={(props: { x?: number; y?: number; index?: number; payload?: DataPoint }) => {
              const { x, y, index, payload: point } = props;
              if (x == null || y == null) return null;
              const p = point ?? (index != null ? (chartData[index] as DataPoint) : null);
              if (!p?.event || !labelIndices.has(p.index)) return null;
              if (!showEventNames) return null;
              const text = getChartEventLabel(p.event);
              const cx = Number(x);
              const cy = Number(y);
              const labelY = cy - 18;
              const gameName = getGameName(p.event, games);
              return (
                <g
                  role="button"
                  tabIndex={0}
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedLabelEvent({
                      title: p.event!.title,
                      gameName,
                      rankImpact: p.event!.rankImpact,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedLabelEvent({
                        title: p.event!.title,
                        gameName,
                        rankImpact: p.event!.rankImpact,
                      });
                    }
                  }}
                >
                  <line
                    x1={cx}
                    y1={cy}
                    x2={cx}
                    y2={labelY}
                    stroke="hsl(var(--muted-foreground))"
                    strokeWidth={1}
                    strokeOpacity={0.6}
                  />
                  {/* Invisible wider hit area for easier tap/click */}
                  <rect
                    x={cx - 60}
                    y={labelY - 10}
                    width={120}
                    height={14}
                    fill="transparent"
                  />
                  <text
                    x={cx}
                    y={labelY}
                    textAnchor="middle"
                    fill="hsl(var(--foreground))"
                    fontSize={isMobile ? 8 : 10}
                    fontWeight={500}
                  >
                    {text}
                  </text>
                </g>
              );
            }}
          />
        </Area>
        {/* Dots at each data point - highlight event spikes */}
        {dataPoints.map(
          (p, i) =>
            (p.event || p.isHit) && (
              <ReferenceDot
                key={i}
                x={p.timeLabel}
                y={p.rank}
                r={p.isHit ? 5 : 4}
                fill={p.isHit ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'}
                stroke="hsl(var(--background))"
                strokeWidth={1.5}
                isAnimationActive={false}
              />
            )
        )}
        <Legend
          content={() => (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-2 text-[10px] text-muted-foreground">
              {transferCost > 0 && (
                <span className="text-destructive">{t('chart.hitAtStart')}</span>
              )}
              <span>{t('chart.events')}</span>
              <div className="flex items-center gap-2">
                <Select
                  value={String(eventNamesLimit)}
                  onValueChange={(v) => setEventNamesLimitOverride(Number(v) as 0 | 5 | 10 | 15)}
                >
                  <SelectTrigger className="h-7 w-[180px] text-[10px] border-muted">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">{t('chart.showEventNamesNone')}</SelectItem>
                    <SelectItem value="5">{t('chart.showEventNamesTop5')}</SelectItem>
                    <SelectItem value="10">{t('chart.showEventNamesTop10')}</SelectItem>
                    <SelectItem value="15">{t('chart.showEventNamesTop15')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        />
      </AreaChart>
      <Dialog open={!!selectedLabelEvent} onOpenChange={(open) => !open && setSelectedLabelEvent(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('chart.eventTitle')}</DialogTitle>
          </DialogHeader>
          {selectedLabelEvent && (
            <div className="space-y-2 text-sm">
              <p className="font-medium break-words">{selectedLabelEvent.title}</p>
              {selectedLabelEvent.gameName && (
                <p className="text-muted-foreground text-xs">{selectedLabelEvent.gameName}</p>
              )}
              <p className="text-muted-foreground text-xs">
                {t('chart.rankChange')}: {selectedLabelEvent.rankImpact > 0 ? '+' : ''}{selectedLabelEvent.rankImpact.toLocaleString()}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </ChartContainer>
  );
}
