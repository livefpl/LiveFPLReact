import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { Star, Frown, Skull } from 'lucide-react';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';
import { MagnifyButton } from '@/contexts/PlayerMagnifyContext';
import { EventEmojisRow } from '@/components/common/EventEmojisRow';
import { MagnifyWithCorners, type MagnifyExtraRow } from '@/components/common/MagnifyWithCorners';

interface RankDetailsProps {
  managerName: string;
  safety: number;
  points: number;
  totalPoints: number;
  benched: number;
  transferCost: number;
  gwRank: number;
  top10kAvg: number;
  eliteAvg: number;
  overallAvg: number;
  pointsGained: number;
  ranksGained: number;
  rankPreSubs: number;
  oldRank: number;
  changePercent: number;
  rankPostSubs: number;
  pointsToNextMilestone: number;
  nextMilestone: string;
  pointsToTop10k: number;
  star: { name: string; points: number; gain: number; clubId: number };
  flop: { name: string; points: number; gain: number; clubId: number };
  killer: { name: string; points: number; loss: number; clubId: number };
  lastUpdated: string;
}

const getShirtUrl = (clubId: number) =>
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

const TOTAL_MANAGERS = 13_000_000;

export function RankDetails({
  safety,
  points,
  totalPoints,
  benched,
  transferCost,
  gwRank,
  pointsGained,
  ranksGained,
  rankPreSubs,
  oldRank,
  changePercent,
  rankPostSubs,
  pointsToNextMilestone,
  nextMilestone,
  pointsToTop10k,
  star,
  flop,
  killer,
  lastUpdated,
}: RankDetailsProps) {
  const { t } = useLanguage();

  const gwPointsDisplay = transferCost > 0
    ? `${points}(-${transferCost})=${points - transferCost}`
    : String(points);

  const rankPercent = rankPostSubs > 0 && rankPostSubs < TOTAL_MANAGERS
    ? ((rankPostSubs / TOTAL_MANAGERS) * 100).toFixed(1)
    : null;

  const StatCard = ({
    label,
    value,
    className,
    arrow,
  }: {
    label: string;
    value: string | number;
    className?: string;
    arrow?: 'up' | 'down' | 'same';
  }) => (
    <div className={cn('p-2.5 bg-muted/30 rounded-lg text-center', className)}>
      <span className="text-[10px] text-muted-foreground block uppercase">{label}</span>
      <div className="flex items-center justify-center gap-1 mt-0.5">
        <span className="font-bold text-sm">{value}</span>
        {arrow != null && (
          <img
            src={`https://livefpl.us/figures/${arrow}.png`}
            alt={arrow}
            className="h-3.5 w-3.5 shrink-0"
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">📊</span>
        <h3 className="font-display font-bold text-sm md:text-base">{t('section.rankDetails')}</h3>
      </div>

      <div className="p-4 space-y-4">
        {/* Top: Rank Post-Subs + Rank Change - keep clear & prominent */}
        <div className="p-4 bg-gradient-to-br from-primary/20 to-primary/5 rounded-xl border-2 border-primary/30">
          <div className="text-center">
            <span className="text-xs text-primary font-medium uppercase tracking-wider">{t('rank.postSubs')} Rank</span>
            <div className="flex items-center justify-center gap-3 mt-2">
              <span className="font-bold text-3xl md:text-4xl">{rankPostSubs.toLocaleString()}</span>
              <div
                className={cn(
                  'flex items-center gap-1 px-2 py-1 rounded-full text-sm font-bold',
                  ranksGained > 0 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400' : ranksGained < 0 ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-400' : 'bg-muted text-muted-foreground'
                )}
              >
                <img
                  src={`https://livefpl.us/figures/${ranksGained > 0 ? 'up' : ranksGained < 0 ? 'down' : 'same'}.png`}
                  alt={ranksGained > 0 ? 'up' : ranksGained < 0 ? 'down' : 'same'}
                  className="h-4 w-4 shrink-0"
                />
                {ranksGained > 0 ? '+' : ''}{ranksGained.toLocaleString()}
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2 flex items-center justify-center gap-1">
              <img
                src={`https://livefpl.us/figures/${ranksGained > 0 ? 'up' : ranksGained < 0 ? 'down' : 'same'}.png`}
                alt=""
                className="h-3 w-3 shrink-0"
              />
              {Math.abs(changePercent).toFixed(2)}% {ranksGained > 0 ? t('greenArrow.improvement') : ranksGained < 0 ? t('greenArrow.drop') : ''} {t('greenArrow.from')} {oldRank.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Points Gained - 3x2 grid (old layout) */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <span>🔢</span>
            {t('rank.pointsGained')}: {pointsGained >= 0 ? '+' : ''}{pointsGained}
          </h4>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label={t('rank.gwLive')} value={gwPointsDisplay} />
            <StatCard label={t('rank.total')} value={totalPoints.toLocaleString()} />
            <StatCard label={t('misc.bench')} value={benched} />
            <StatCard label={t('misc.safety')} value={safety} />
            <StatCard label={t('rank.offTop10k')} value={pointsToTop10k} />
            <StatCard label={t('rank.offMilestone').replace('{milestone}', nextMilestone)} value={pointsToNextMilestone} />
          </div>
        </div>

        {/* Ranks Gained - 3x2 grid (old layout) */}
        <div>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <span>🌎</span>
            {t('rank.ranksGained')}: {ranksGained >= 0 ? '+' : ''}{ranksGained.toLocaleString()}
          </h4>
          <div className="grid grid-cols-3 gap-2">
            <StatCard
              label={t('rank.preSubs')}
              value={rankPreSubs.toLocaleString()}
              arrow={rankPreSubs < oldRank ? 'up' : rankPreSubs > oldRank ? 'down' : 'same'}
            />
            <StatCard label={t('rank.oldRank')} value={oldRank.toLocaleString()} />
            <StatCard
              label={t('rank.change')}
              value={`${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}%`}
              className={changePercent >= 0 ? 'bg-emerald-50 dark:bg-emerald-900/20' : changePercent < 0 ? 'bg-red-50 dark:bg-red-900/20' : undefined}
              arrow={changePercent > 0 ? 'up' : changePercent < 0 ? 'down' : 'same'}
            />
            <StatCard
              label={t('rank.postSubs')}
              value={rankPostSubs.toLocaleString()}
              arrow={rankPostSubs < oldRank ? 'up' : rankPostSubs > oldRank ? 'down' : 'same'}
            />
            <StatCard label={t('misc.gwRank')} value={gwRank > 0 ? gwRank.toLocaleString() : '—'} />
            {rankPercent != null ? (
              <StatCard label={t('rank.rankPercent')} value={t('rank.topPercent').replace('{p}', rankPercent)} />
            ) : (
              <StatCard label={t('rank.rankPercent')} value="—" />
            )}
          </div>
        </div>

        {/* Star / Flop / Killer - layout like image: name box, points box, Gain/Loss */}
        <div className="grid grid-cols-3 gap-2">
          <div className="relative group inline-block">
            {(() => {
              const starExtras: MagnifyExtraRow[] = star.impact != null && star.impact.relativeEO != null ? [{
                label: t('magnify.labelImpact'),
                value: (
                  <span className={star.impact.relativeEO >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                    {star.impact.relativeEO >= 0 ? '+' : ''}{star.impact.relativeEO.toFixed(0)}%
                  </span>
                ),
              }] : [];
              const starMagnifyContent = () => (
                <MagnifyWithCorners extras={starExtras}>
                  <div className="scale-[1.7] origin-center flex flex-col items-center">
                    <div className="p-2.5 bg-amber-100 dark:bg-amber-900/30 rounded-lg text-center">
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <Star className="h-3.5 w-3.5 text-amber-600" />
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">{t('rank.star')}</span>
                      </div>
                      <img src={getShirtUrl(star.clubId)} alt="" crossOrigin="anonymous" className="h-8 w-8 mx-auto object-contain" />
                      <div className="px-1.5 py-0.5 mt-1 bg-foreground/10 dark:bg-foreground/20 rounded text-[11px] font-medium truncate">{star.name}</div>
                      <div className="px-1.5 py-0.5 mt-0.5 bg-muted/50 dark:bg-muted/70 rounded text-sm font-bold">{star.points}</div>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block mt-0.5">{t('rank.gain')}: {typeof star.effectivePts === 'number' ? (star.effectivePts >= 0 ? '+' : '') + star.effectivePts.toFixed(2) : star.effectivePts} pts</span>
                    </div>
                    <EventEmojisRow events={star.events} />
                  </div>
                </MagnifyWithCorners>
              );
              return (
                <>
                  <PlayerDetailsPopover name={star.name} events={star.events} impact={star.impact} subtitle={!star.events && !star.impact ? `${star.points} pts · +${typeof star.effectivePts === 'number' ? star.effectivePts.toFixed(2) : star.effectivePts} pts` : undefined} renderMagnifyContent={starMagnifyContent}>
                    <div className="p-2.5 bg-amber-100 dark:bg-amber-900/30 rounded-lg text-center cursor-pointer hover:ring-2 hover:ring-amber-400/50 transition-all">
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <Star className="h-3.5 w-3.5 text-amber-600" />
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">{t('rank.star')}</span>
                      </div>
                      <img src={getShirtUrl(star.clubId)} alt="" crossOrigin="anonymous" className="h-8 w-8 mx-auto object-contain" />
                      <div className="px-1.5 py-0.5 mt-1 bg-foreground/10 dark:bg-foreground/20 rounded text-[11px] font-medium truncate">{star.name}</div>
                      <div className="px-1.5 py-0.5 mt-0.5 bg-muted/50 dark:bg-muted/70 rounded text-sm font-bold">{star.points}</div>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block mt-0.5">{t('rank.gain')}: {typeof star.effectivePts === 'number' ? (star.effectivePts >= 0 ? '+' : '') + star.effectivePts.toFixed(2) : star.effectivePts} pts</span>
                    </div>
                  </PlayerDetailsPopover>
                  <MagnifyButton renderModalContent={starMagnifyContent} />
                </>
              );
            })()}
          </div>
          <div className="relative group inline-block">
            {(() => {
              const flopExtras: MagnifyExtraRow[] = flop.impact != null && flop.impact.relativeEO != null ? [{
                label: t('magnify.labelImpact'),
                value: (
                  <span className={flop.impact.relativeEO >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                    {flop.impact.relativeEO >= 0 ? '+' : ''}{flop.impact.relativeEO.toFixed(0)}%
                  </span>
                ),
              }] : [];
              const flopMagnifyContent = () => (
                <MagnifyWithCorners extras={flopExtras}>
                  <div className="scale-[1.7] origin-center flex flex-col items-center">
                    <div className="p-2.5 bg-slate-100 dark:bg-card/30 rounded-lg text-center">
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <Frown className="h-3.5 w-3.5 text-slate-500" />
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase">{t('rank.flop')}</span>
                      </div>
                      <img src={getShirtUrl(flop.clubId)} alt="" crossOrigin="anonymous" className="h-8 w-8 mx-auto object-contain" />
                      <div className="px-1.5 py-0.5 mt-1 bg-foreground/10 dark:bg-foreground/20 rounded text-[11px] font-medium truncate">{flop.name}</div>
                      <div className="px-1.5 py-0.5 mt-0.5 bg-muted/50 dark:bg-muted/70 rounded text-sm font-bold">{flop.points}</div>
                      <span className="text-[10px] text-muted-foreground block mt-0.5">{t('rank.gain')}: {typeof flop.effectivePts === 'number' ? (flop.effectivePts >= 0 ? '+' : '') + flop.effectivePts.toFixed(2) : flop.effectivePts} pts</span>
                    </div>
                    <EventEmojisRow events={flop.events} />
                  </div>
                </MagnifyWithCorners>
              );
              return (
                <>
                  <PlayerDetailsPopover name={flop.name} events={flop.events} impact={flop.impact} subtitle={!flop.events && !flop.impact ? `${flop.points} pts · ${typeof flop.effectivePts === 'number' ? flop.effectivePts.toFixed(2) : flop.effectivePts} pts` : undefined} renderMagnifyContent={flopMagnifyContent}>
                    <div className="p-2.5 bg-slate-100 dark:bg-card/30 rounded-lg text-center cursor-pointer hover:ring-2 hover:ring-slate-400/50 transition-all">
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <Frown className="h-3.5 w-3.5 text-slate-500" />
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase">{t('rank.flop')}</span>
                      </div>
                      <img src={getShirtUrl(flop.clubId)} alt="" crossOrigin="anonymous" className="h-8 w-8 mx-auto object-contain" />
                      <div className="px-1.5 py-0.5 mt-1 bg-foreground/10 dark:bg-foreground/20 rounded text-[11px] font-medium truncate">{flop.name}</div>
                      <div className="px-1.5 py-0.5 mt-0.5 bg-muted/50 dark:bg-muted/70 rounded text-sm font-bold">{flop.points}</div>
                      <span className="text-[10px] text-muted-foreground block mt-0.5">{t('rank.gain')}: {typeof flop.effectivePts === 'number' ? (flop.effectivePts >= 0 ? '+' : '') + flop.effectivePts.toFixed(2) : flop.effectivePts} pts</span>
                    </div>
                  </PlayerDetailsPopover>
                  <MagnifyButton renderModalContent={flopMagnifyContent} />
                </>
              );
            })()}
          </div>
          <div className="relative group inline-block">
            {(() => {
              const killerExtras: MagnifyExtraRow[] = killer.impact != null && killer.impact.relativeEO != null ? [{
                label: t('magnify.labelImpact'),
                value: (
                  <span className={killer.impact.relativeEO >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                    {killer.impact.relativeEO >= 0 ? '+' : ''}{killer.impact.relativeEO.toFixed(0)}%
                  </span>
                ),
              }] : [];
              const killerMagnifyContent = () => (
                <MagnifyWithCorners extras={killerExtras}>
                  <div className="scale-[1.7] origin-center flex flex-col items-center">
                    <div className="p-2.5 bg-red-100 dark:bg-red-900/30 rounded-lg text-center">
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <Skull className="h-3.5 w-3.5 text-red-600" />
                        <span className="text-[10px] font-bold text-red-700 dark:text-red-400 uppercase">{t('rank.killer')}</span>
                      </div>
                      <img src={getShirtUrl(killer.clubId)} alt="" crossOrigin="anonymous" className="h-8 w-8 mx-auto object-contain" />
                      <div className="px-1.5 py-0.5 mt-1 bg-foreground/10 dark:bg-foreground/20 rounded text-[11px] font-medium truncate">{killer.name}</div>
                      <div className="px-1.5 py-0.5 mt-0.5 bg-muted/50 dark:bg-muted/70 rounded text-sm font-bold">{killer.points}</div>
                      <span className="text-[10px] text-red-600 dark:text-red-400 block mt-0.5">{t('rank.loss')}: {typeof killer.effectivePts === 'number' ? killer.effectivePts.toFixed(2) : killer.effectivePts} pts</span>
                    </div>
                    <EventEmojisRow events={killer.events} />
                  </div>
                </MagnifyWithCorners>
              );
              return (
                <>
                  <PlayerDetailsPopover name={killer.name} events={killer.events} impact={killer.impact} subtitle={!killer.events && !killer.impact ? `${killer.points} pts · ${typeof killer.effectivePts === 'number' ? killer.effectivePts.toFixed(2) : killer.effectivePts} pts ${t('rank.loss')}` : undefined} renderMagnifyContent={killerMagnifyContent}>
                    <div className="p-2.5 bg-red-100 dark:bg-red-900/30 rounded-lg text-center cursor-pointer hover:ring-2 hover:ring-red-400/50 transition-all">
                      <div className="flex items-center justify-center gap-1 mb-1">
                        <Skull className="h-3.5 w-3.5 text-red-600" />
                        <span className="text-[10px] font-bold text-red-700 dark:text-red-400 uppercase">{t('rank.killer')}</span>
                      </div>
                      <img src={getShirtUrl(killer.clubId)} alt="" crossOrigin="anonymous" className="h-8 w-8 mx-auto object-contain" />
                      <div className="px-1.5 py-0.5 mt-1 bg-foreground/10 dark:bg-foreground/20 rounded text-[11px] font-medium truncate">{killer.name}</div>
                      <div className="px-1.5 py-0.5 mt-0.5 bg-muted/50 dark:bg-muted/70 rounded text-sm font-bold">{killer.points}</div>
                      <span className="text-[10px] text-red-600 dark:text-red-400 block mt-0.5">{t('rank.loss')}: {typeof killer.effectivePts === 'number' ? killer.effectivePts.toFixed(2) : killer.effectivePts} pts</span>
                    </div>
                  </PlayerDetailsPopover>
                  <MagnifyButton renderModalContent={killerMagnifyContent} />
                </>
              );
            })()}
          </div>
        </div>

        <p className="text-[9px] text-muted-foreground text-center">
          {t('misc.lastUpdated')} @ {lastUpdated}
        </p>
      </div>
    </div>
  );
}
