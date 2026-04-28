 import { cn } from '@/lib/utils';
 import { useLanguage } from '@/contexts/LanguageContext';
 import { useRankToggle, PrePostSubsToggle } from '@/contexts/RankToggleContext';
import { formatScoreWithHit, getNetPoints } from '@/lib/score-utils';
import type { MilestoneBracket } from '@/types/fpl-data';

/** Min distance (in FPL points) between Old and a milestone to still show Old */
const MIN_OLD_MILESTONE_DISTANCE_PTS = 4;

interface GreenArrowStatusProps {
  yourPoints: number;      // dct["scores"][2] - gross points before hit
  safetyPoints: number;    // dct["safety_score"]
  transferCost: number;    // hit amount
  newRank: number;         // dct["new_sim"] - post subs
  rankPreSubs: number;     // dct["new"] - pre subs
  oldRank: number;         // dct["old"]
  milestoneBracket?: MilestoneBracket;
  gameweek?: number;       // optional, for right-side GW badge
}

interface TrackMarker {
  rank: number;
  label: string;
  sublabel?: string;
  type: 'now' | 'old' | 'above' | 'below';
}

export function GreenArrowStatus({ yourPoints, safetyPoints, transferCost, newRank, rankPreSubs, oldRank, milestoneBracket, gameweek }: GreenArrowStatusProps) {
  const { t } = useLanguage();
  const { showPreSubs } = useRankToggle();
  
  // Net points after hit - always used for safety comparison
  const netPoints = getNetPoints(yourPoints, transferCost);
  const pointsDiff = netPoints - safetyPoints;
  const isGreenArrow = pointsDiff >= 0;
  
  // Display rank based on toggle
  const displayRank = showPreSubs ? rankPreSubs : newRank;
  
  // Rank delta: positive = improvement (went up in rank = smaller number = good)
  const rankDelta = (oldRank || 0) - (displayRank || 0);
  
  // Percentage change
  const changePercent = oldRank > 0 ? ((rankDelta / oldRank) * 100) : 0;
  
  const formatRank = (rank: number) => {
    if (rank >= 1000000) return `${(rank / 1000000).toFixed(2)}M`;
    if (rank >= 1000) return `${(rank / 1000).toFixed(0)}k`;
    return rank.toLocaleString();
  };
  
  // Infer distance (old ↔ milestones) in FPL points from milestone table: distance(now, above)=pointsBehind, distance(now, below)=pointsAhead.
  // Convert rank gap (now ↔ old) to points using those slopes, then distance(old, above) and distance(old, below).
  let distToAbovePts = Infinity;
  let distToBelowPts = Infinity;
  const above = milestoneBracket?.above;
  const below = milestoneBracket?.below;
  if (oldRank > 0 && oldRank !== displayRank && (above || below)) {
    let pointsDiffNowOld = 0; // signed: positive = old is better than now
    if (oldRank < displayRank) {
      // Old is better: use above slope to convert rank gap to points (or below if only below exists)
      if (above && displayRank > above.rank) {
        const rankDiff = displayRank - oldRank;
        pointsDiffNowOld = rankDiff * (above.pointsBehind / (displayRank - above.rank));
      }
      if (above) distToAbovePts = Math.abs(above.pointsBehind - pointsDiffNowOld);
      if (below && below.rank > displayRank)
        distToBelowPts = above ? pointsDiffNowOld + below.pointsAhead : below.pointsAhead + (displayRank - oldRank) * (below.pointsAhead / (below.rank - displayRank));
    } else {
      // Old is worse: use below slope (or above if only above exists)
      if (below && below.rank > displayRank) {
        const rankDiff = oldRank - displayRank;
        pointsDiffNowOld = -rankDiff * (below.pointsAhead / (below.rank - displayRank));
      }
      if (below) distToBelowPts = Math.abs(pointsDiffNowOld + below.pointsAhead);
      if (above && displayRank > above.rank)
        distToAbovePts = below ? above.pointsBehind - pointsDiffNowOld : above.pointsBehind + (oldRank - displayRank) * (above.pointsBehind / (displayRank - above.rank));
    }
  }
  const showOld = oldRank > 0 && oldRank !== displayRank && distToAbovePts >= MIN_OLD_MILESTONE_DISTANCE_PTS && distToBelowPts >= MIN_OLD_MILESTONE_DISTANCE_PTS;

  // Build scale from all possible markers (now, old, above, below) to get bar positions
  const candidateRanks = [displayRank, oldRank, above?.rank, below?.rank].filter((r): r is number => typeof r === 'number' && r > 0);
  const maxRank = candidateRanks.length ? Math.max(...candidateRanks) : 0;
  const minRank = candidateRanks.length ? Math.min(...candidateRanks) : 0;
  const rankRange = maxRank - minRank;
  const padding = rankRange > 0 ? rankRange * 0.1 : maxRank * 0.05;
  const scaleMin = minRank - padding;
  const scaleMax = maxRank + padding;
  const scaleRange = scaleMax - scaleMin;
  const getPosition = (rank: number): number => {
    if (scaleRange <= 0) return 50;
    return ((scaleMax - rank) / scaleRange) * 100;
  };
  
  // Build all markers for the track
  const markers: TrackMarker[] = [];
  
  // Now marker (always present)
  markers.push({
    rank: displayRank,
    label: formatRank(displayRank),
    sublabel: t('greenArrow.now'),
    type: 'now',
  });
  
  // Old rank marker (hide if too close to a milestone on the bar)
  if (showOld) {
    markers.push({
      rank: oldRank,
      label: formatRank(oldRank),
      sublabel: t('greenArrow.old').replace('{diff}', `${pointsDiff <= 0 ? '+' : '-'}${Math.abs(pointsDiff)}`),
      type: 'old',
    });
  }
  
  // Milestone above (better rank = smaller number)
  if (milestoneBracket?.above) {
    markers.push({
      rank: milestoneBracket.above.rank,
      label: milestoneBracket.above.label,
      sublabel: `+${milestoneBracket.above.pointsBehind} pts`,
      type: 'above',
    });
  }
  
  // Milestone below (worse rank = larger number)
  if (milestoneBracket?.below) {
    markers.push({
      rank: milestoneBracket.below.rank,
      label: milestoneBracket.below.label,
      sublabel: `-${milestoneBracket.below.pointsAhead} pts`,
      type: 'below',
    });
  }
  
  // Recompute scale from actual markers (so bar matches what we show)
  const allRanks = markers.map(m => m.rank).filter(r => r > 0);
  const maxRankFinal = allRanks.length ? Math.max(...allRanks) : maxRank;
  const minRankFinal = allRanks.length ? Math.min(...allRanks) : minRank;
  const rankRangeFinal = maxRankFinal - minRankFinal;
  const paddingFinal = rankRangeFinal > 0 ? rankRangeFinal * 0.1 : maxRankFinal * 0.05;
  const scaleMinFinal = minRankFinal - paddingFinal;
  const scaleMaxFinal = maxRankFinal + paddingFinal;
  const scaleRangeFinal = scaleMaxFinal - scaleMinFinal;
  
  const getPositionFinal = (rank: number): number => {
    if (scaleRangeFinal <= 0) return 50;
    return ((scaleMaxFinal - rank) / scaleRangeFinal) * 100;
  };

  // Sort markers by rank (worst to best for stacking logic)
  const sortedMarkers = [...markers].sort((a, b) => b.rank - a.rank);
  
  // Determine label placement (alternate above/below to avoid overlap)
  // "now" always goes above, others alternate
  const getMarkerPlacement = (marker: TrackMarker, idx: number): 'above' | 'below' => {
    if (marker.type === 'now') return 'above';
    // For remaining markers, alternate placement
    const nonNowIdx = sortedMarkers.filter(m => m.type !== 'now').indexOf(marker);
    return nonNowIdx % 2 === 0 ? 'below' : 'above';
  };
  
  // Check for close markers (within 8% of scale) and force alternation
  const placements = new Map<TrackMarker, 'above' | 'below'>();
  sortedMarkers.forEach((marker, idx) => {
    let placement = getMarkerPlacement(marker, idx);

    // Check if too close to another marker with same placement
    for (const [otherMarker, otherPlacement] of placements.entries()) {
      const posDiff = Math.abs(getPositionFinal(marker.rank) - getPositionFinal(otherMarker.rank));
      if (posDiff < 12 && placement === otherPlacement) {
        placement = placement === 'above' ? 'below' : 'above';
        break;
      }
    }

    placements.set(marker, placement);
  });

  const markerStyles: Record<TrackMarker['type'], { dot: string; text: string; line: string }> = {
    now: {
      dot: 'w-4 h-4 bg-primary border-2 border-background shadow-lg',
      text: 'font-bold text-foreground bg-card px-1.5 py-0.5 rounded shadow-sm border border-border',
      line: 'bg-primary',
    },
    old: {
      dot: 'w-3 h-3 bg-muted-foreground/50 border-2 border-background',
      text: 'text-muted-foreground',
      line: 'bg-muted-foreground/30',
    },
    above: {
      dot: 'w-3 h-3 bg-emerald-500 border-2 border-background',
      text: 'text-emerald-600 dark:text-emerald-400 font-semibold',
      line: 'bg-emerald-500/30',
    },
    below: {
      dot: 'w-3 h-3 bg-rose-400 border-2 border-background',
      text: 'text-rose-500 dark:text-rose-400 font-semibold',
      line: 'bg-rose-400/30',
    },
  };
  
  return (
    <div className="rounded-xl border border-border bg-card p-3 md:p-6">
      {/* Two-column top: left = message/safety, right = points/stats (kept on mobile too) */}
      <div className="grid grid-cols-2 gap-2 md:gap-6 min-h-[100px] md:min-h-[140px]">
        {/* Left half: Green/red arrow message and live rank */}
        <div className={cn(
          "flex flex-col items-center justify-center text-center border-r border-border pr-2 md:pr-6",
          isGreenArrow ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
        )}>
          <div className="flex justify-center mb-0.5 md:mb-2">
            <img 
              src={isGreenArrow 
                ? "https://livefpl.us/figures/up.png" 
                : "https://livefpl.us/figures/down.png"
              }
              alt={isGreenArrow ? "Green arrow" : "Red arrow"}
              className="h-10 w-10 md:h-14 md:w-14"
            />
          </div>
          {isGreenArrow ? (
            <>
              <p className="text-sm md:text-base text-emerald-600/90 dark:text-emerald-400/90">{t('greenArrow.onGreen')}</p>
              <h2 className="text-lg md:text-3xl font-display font-bold text-emerald-600 dark:text-emerald-400 leading-tight">
                {t('greenArrow.greenArrow')}
              </h2>
              <p className="text-sm md:text-base text-emerald-600/90 dark:text-emerald-400/90">
                {(pointsDiff === 1 ? t('greenArrow.byMarginOne') : t('greenArrow.byMarginPlural')).replace('{n}', String(pointsDiff))} 👋
              </p>
            </>
          ) : (
            <>
              <p className="text-sm md:text-xl font-medium text-rose-600 dark:text-rose-400 leading-tight">
                {(Math.abs(pointsDiff) === 1 ? t('greenArrow.needMoreOne') : t('greenArrow.needMorePlural')).replace('{n}', String(Math.abs(pointsDiff)))} 🙏
              </p>
            </>
          )}
        </div>

        {/* Right half: Gameweek points, Safety, Rank delta, Change % */}
        <div className="flex flex-col items-center justify-center text-center pl-1 md:pl-0">
          {gameweek != null && (
            <div className="flex-shrink-0 px-1.5 py-0.5 md:px-2 md:py-1 rounded-lg bg-primary/10 dark:bg-primary/20 flex items-center justify-center text-[10px] md:text-xs font-bold text-primary mb-0.5 md:mb-2 whitespace-nowrap">
              GW {gameweek}
            </div>
          )}
          <p className="text-xs md:text-sm text-muted-foreground uppercase tracking-wide">{t('greenArrow.gwPoints')}</p>
          <p className="text-xl md:text-3xl font-display font-bold text-foreground tabular-nums mt-0.5">
            {formatScoreWithHit(yourPoints, transferCost)}
          </p>
          <p className="text-xs md:text-sm text-muted-foreground mt-1 md:mt-2">
            {t('greenArrow.safetyScore')}: <span className="font-semibold text-foreground">{safetyPoints}</span> pts
          </p>
        </div>
      </div>

      {/* Row: Live Rank: X     Rank Change (two numbers) */}
      <div className="mt-3 pt-3 border-t border-border/50">
        <div className="flex flex-wrap items-center justify-center gap-4 md:gap-8 text-xs md:text-sm">
          <span className="text-muted-foreground">
            {t('greenArrow.liveRankLabel')}:{' '}
            <span className={cn(
              "font-bold tabular-nums inline-flex items-center gap-0.5",
              rankDelta >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
            )}>
              {formatRank(displayRank)}
              <img src={`https://livefpl.us/figures/${rankDelta >= 0 ? 'up' : 'down'}.png`} alt="" className="h-3 w-3 md:h-3.5 md:w-3.5" />
            </span>
          </span>
          <span className="text-muted-foreground">{t('greenArrow.rankChangeLabel')}:</span>
          <span className={cn(
            "font-bold tabular-nums inline-flex items-center gap-0.5",
            rankDelta >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
          )}>
            {rankDelta >= 0 ? '+' : ''}{formatRank(Math.abs(rankDelta))}
            <img src={`https://livefpl.us/figures/${rankDelta >= 0 ? 'up' : 'down'}.png`} alt="" className="h-3 w-3 md:h-3.5 md:w-3.5" />
          </span>
          <span className={cn(
            "font-bold tabular-nums inline-flex items-center gap-0.5",
            changePercent >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
          )}>
            {changePercent >= 0 ? '+' : ''}{changePercent.toFixed(1)}%
            <img src={`https://livefpl.us/figures/${changePercent >= 0 ? 'up' : 'down'}.png`} alt="" className="h-3 w-3 md:h-3.5 md:w-3.5" />
          </span>
        </div>
      </div>
      
      {/* Unified Rank Track */}
      {markers.length >= 2 && (
        <div className="mt-4 pt-3 border-t border-border/50">
          <h3 className="text-sm font-semibold text-foreground mb-16">{t('milestone.title')}</h3>
          <div className="relative h-2 rounded-full overflow-visible mt-12 mb-12">
            {/* Background track */}
            <div className="absolute inset-0 bg-muted rounded-full" />
            
            {/* Green zone: fill between now and the best milestone (if above exists) */}
            {milestoneBracket?.above && (
              <div 
                className="absolute inset-y-0 bg-emerald-500/15 rounded-full"
                style={{ 
                  left: `${Math.min(getPositionFinal(displayRank), getPositionFinal(milestoneBracket.above.rank))}%`,
                  width: `${Math.abs(getPositionFinal(milestoneBracket.above.rank) - getPositionFinal(displayRank))}%`,
                }}
              />
            )}
            
            {/* Markers */}
            {sortedMarkers.map((marker) => {
              const pos = getPositionFinal(marker.rank);
              const placement = placements.get(marker) || 'above';
              const style = markerStyles[marker.type];
              const isAbove = placement === 'above';

              return (
                <div key={`${marker.type}-${marker.rank}`}>
                  {/* Vertical tick line */}
                  <div
                    className={cn("absolute w-px", style.line, isAbove ? "bottom-full h-3" : "top-full h-3")}
                    style={{ left: `${pos}%` }}
                  />

                  {/* Label */}
                  <div
                    className={cn(
                      "absolute -translate-x-1/2 whitespace-nowrap text-center",
                      isAbove ? "-top-14" : "top-5"
                    )}
                    style={{ left: `${pos}%` }}
                  >
                    {isAbove ? (
                      <>
                        <span className={cn("text-[10px] block", marker.type === 'now' ? 'text-muted-foreground font-medium' : 'text-muted-foreground')}>
                          {marker.sublabel}
                        </span>
                        <span className={cn("text-sm", style.text)}>
                          {marker.label}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className={cn("text-sm", style.text)}>
                          {marker.label}
                        </span>
                        <span className={cn("text-[10px] block", 'text-muted-foreground')}>
                          {marker.sublabel}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Dot */}
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10"
                    style={{ left: `${pos}%` }}
                  >
                    <div className={cn("rounded-full", style.dot)}>
                      {marker.type === 'now' && (
                        <div className="w-full h-full flex items-center justify-center">
                          <div className="w-1.5 h-1.5 bg-background rounded-full" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      
      {/* Pre/Post Subs Toggle - under progress bar */}
      <div className="flex justify-center mt-8">
        <PrePostSubsToggle />
      </div>
    </div>
  );
}
