import { PlayerCard, Player } from './PlayerCard';
import { useLanguage } from '@/contexts/LanguageContext';
import { useFPLContext } from '@/contexts/FPLDataContext';
import { getExplainBreakdown } from '@/lib/parse-player-events';
import { formatScoreWithHit } from '@/lib/score-utils';
import { useRankToggle, PrePostSubsToggle } from '@/contexts/RankToggleContext';
import { useEOPreference, type EODisplayOption } from '@/contexts/EOPreferenceContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MagnifyWrapper } from '@/contexts/PlayerMagnifyContext';
import { EventEmojisRow } from '@/components/common/EventEmojisRow';
import { MagnifyWithCorners, type MagnifyExtraRow } from '@/components/common/MagnifyWithCorners';
import { cn } from '@/lib/utils';
import { pitchHeader, pitchStatsBox, pitchContent, pitchLegend } from '@/lib/pitch-sizes';
import { Pencil } from 'lucide-react';

interface PitchViewProps {
  goalkeeper: Player;
  /** When Bench Boost is active, use this to show all GKs in the GK row (otherwise only goalkeeper is shown) */
  goalkeepers?: Player[];
  defenders: Player[];
  midfielders: Player[];
  forwards: Player[];
  bench: Player[];
   grossPoints?: number;        // Total points before hit
   transferCost?: number;       // Hit amount
   rankPostSubs?: number;       // Rank after autosubs
   rankPreSubs?: number;        // Rank before autosubs
   oldRank?: number;            // Previous gameweek rank
  activeChip?: string;          // 'bboost' | '3xc' | 'wildcard' | 'freehit'
  gameweekInfo?: {
    number: number;
  };
  managerName?: string;
  /** When provided, shows a pencil next to manager name to open the change ID/name modal */
  onEditName?: () => void;
  averages?: {
    top10k: number;
    elite: number;
    overall: number;
    safety?: number;
  };
}

export function PitchView({ 
  goalkeeper, 
  goalkeepers: goalkeepersProp, 
  defenders, 
  midfielders, 
  forwards, 
  bench,
   grossPoints = 0,
   transferCost = 0,
   rankPostSubs = 0,
   rankPreSubs = 0,
   oldRank = 0,
  activeChip,
  gameweekInfo,
  managerName,
  onEditName,
  averages,
}: PitchViewProps) {
  const { t } = useLanguage();
  const { showPreSubs } = useRankToggle();
  const { eoDisplay, setEODisplay } = useEOPreference();
  const { flaskDCT } = useFPLContext();
  const getBreakdownForPlayer = (playerId: string) => getExplainBreakdown(flaskDCT?.explaind?.[playerId]);

  function buildMagnifyExtras(p: { priceProgress?: number; impact?: { effectivePoints: number; relativeEO?: number } }): MagnifyExtraRow[] {
    const extras: MagnifyExtraRow[] = [];
    if (typeof p.priceProgress === 'number') {
      extras.push({
        label: t('magnify.labelPrice'),
        value: (
          <span className={p.priceProgress > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
            {Math.abs(p.priceProgress).toFixed(0)}% {p.priceProgress > 0 ? t('magnify.priceToRise') : t('magnify.priceToFall')}
          </span>
        ),
      });
    }
    if (p.impact != null) {
      extras.push({
        label: t('magnify.labelImpact'),
        value: (
          <span className={p.impact.effectivePoints >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
            {p.impact.effectivePoints >= 0 ? '+' : ''}{p.impact.effectivePoints.toFixed(1)} pts
            {p.impact.relativeEO != null && ` · ${p.impact.relativeEO >= 0 ? '+' : ''}${p.impact.relativeEO.toFixed(0)}%`}
          </span>
        ),
      });
    }
    return extras;
  }

   const displayRank = showPreSubs ? rankPreSubs : rankPostSubs;
   const rankChange = oldRank ? oldRank - displayRank : 0;
  const rankArrowImg = rankChange > 0 ? 'up' : rankChange < 0 ? 'down' : 'same';
  const showRankArrow = oldRank > 0;
  const isGreenArrow = rankChange > 0;
  const isBenchBoost = activeChip === 'bboost';

  return (
    <div className="w-full max-w-2xl mx-auto lg:max-w-none">
      {/* EO display dropdown - above pitch */}
      <div className="mb-2 sm:mb-3 flex justify-center lg:justify-start items-center gap-2">
        <span className="text-xs text-muted-foreground">{t('eo.chooseSample')}</span>
        <Select value={eoDisplay} onValueChange={(v) => setEODisplay(v as EODisplayOption)}>
          <SelectTrigger className="h-8 w-full max-w-[200px] text-xs">
            <SelectValue placeholder={t('eo.display')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="top10k+near">{t('eo.top10kNear')}</SelectItem>
            <SelectItem value="top10k">{t('eo.top10k')}</SelectItem>
            <SelectItem value="near">{t('eo.near')}</SelectItem>
            <SelectItem value="elite">{t('eo.elite')}</SelectItem>
            <SelectItem value="none">{t('eo.none')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Gameweek info bar - 3-column grid: left=name+GW, center=score+rank, right=Safety/Top10k/Elite/Overall */}
      {gameweekInfo && (
        <div className={cn('bg-foreground text-background dark:bg-card dark:text-card-foreground', pitchHeader.bar)}>
          <div className={cn('grid grid-cols-3 gap-1.5 sm:gap-2 items-center', pitchHeader.gridText)}>
            {/* Left: Manager + GW + chip */}
            <div className="flex flex-col gap-0 min-w-0">
              {managerName && (
                <div className="flex items-center gap-1 min-w-0">
                  <span className={cn('font-bold truncate leading-tight', pitchHeader.title)}>{managerName}</span>
                  {onEditName && (
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onEditName(); }}
                      className="shrink-0 p-0.5 rounded hover:bg-background/20 dark:hover:bg-white/20 transition-colors"
                      aria-label={t('action.changeId')}
                    >
                      <Pencil className="h-3.5 w-3.5 text-background/90 dark:text-slate-300" />
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={cn('text-background/90 dark:text-slate-300', pitchHeader.subtitle)}>{t('misc.gameweek')} {gameweekInfo.number}</span>
                {activeChip && (
                  <span className={cn('font-bold px-1.5 sm:px-2 py-px rounded bg-amber-500 text-black', pitchHeader.chip)}>
                    {activeChip === 'bboost' ? 'BB' : activeChip === '3xc' ? 'TC' : activeChip === 'freehit' ? 'FH' : activeChip === 'wildcard' ? 'WC' : activeChip}
                  </span>
                )}
              </div>
            </div>
            {/* Center: Score + Rank */}
            <div className="flex flex-col items-center gap-0.5 text-center">
              {grossPoints > 0 ? (
                <>
                  <span className={cn('font-bold leading-tight', pitchHeader.score)}>🔢 {formatScoreWithHit(grossPoints, transferCost)}</span>
                  <span className={cn('font-bold flex items-center gap-0.5 leading-tight', pitchHeader.rank)}>
                    🌎 {displayRank.toLocaleString()}
                    {showRankArrow && (
                      <img src={`https://livefpl.us/figures/${rankArrowImg}.png`} alt="" className={pitchHeader.rankArrow} />
                    )}
                  </span>
                </>
              ) : (
                <span className="text-background/50 dark:text-slate-500">—</span>
              )}
            </div>
            {/* Right: Safety, Top10k, Elite, Overall */}
            <div className={cn('flex flex-col items-start gap-0 text-left text-background/70 dark:text-slate-400', pitchHeader.rightStats)}>
              {averages ? (
                <>
                  {typeof averages.safety === 'number' && (
                    <span>Safety: <strong className="text-background/90 dark:text-slate-200">{averages.safety}</strong></span>
                  )}
                  <span>Top10k: <strong className="text-background/90 dark:text-slate-200">{averages.top10k.toFixed(1)}</strong></span>
                  <span>Elite: <strong className="text-background/90 dark:text-slate-200">{averages.elite.toFixed(1)}</strong></span>
                  <span>Overall: <strong className="text-background/90 dark:text-slate-200">{averages.overall.toFixed(1)}</strong></span>
                </>
              ) : (
                <span className="text-background/50 dark:text-slate-500">—</span>
              )}
            </div>
          </div>
        </div>
      )}
      
      {/* Pitch with SVG background - includes bench area */}
      <div 
        className={gameweekInfo ? "shadow-pitch relative rounded-b-lg sm:rounded-b-xl" : "rounded-xl shadow-pitch relative"}
        style={{
          backgroundImage: 'url(https://livefpl.us/figures/Pitch.svg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Stats box on pitch: moved down on mobile (top-6) to clear LiveFPL logo; row gaps increased so it doesn't overlap defenders */}
        {grossPoints > 0 && (
          <div className={cn('bg-card/95 dark:bg-card backdrop-blur-sm dark:backdrop-blur-none border border-border', pitchStatsBox.box)}>
            <PrePostSubsToggle variant="short" className={cn('mb-0', pitchStatsBox.label)} />
            <div className={cn('text-foreground dark:text-slate-200', pitchStatsBox.score)}>
              {formatScoreWithHit(grossPoints, transferCost)}
            </div>
            <div className={cn('text-foreground dark:text-slate-200 flex items-center justify-center gap-0.5', pitchStatsBox.rank)}>
              {displayRank.toLocaleString()}
              {showRankArrow && (
                <img 
                  src={`https://livefpl.us/figures/${rankArrowImg}.png`}
                  alt={rankArrowImg}
                  className={pitchStatsBox.rankArrow}
                />
              )}
            </div>
            {oldRank > 0 && rankChange !== 0 && (
              <div className={cn(
                'flex items-center justify-center gap-0.5 font-medium mt-px',
                pitchStatsBox.rankChange,
                isGreenArrow ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
              )}>
                <img 
                  src={`https://livefpl.us/figures/${rankArrowImg}.png`}
                  alt={rankArrowImg}
                  className={pitchStatsBox.rankChangeArrow}
                />
                {rankChange > 0 ? '+' : ''}{rankChange.toLocaleString()}
              </div>
            )}
          </div>
        )}

        {/* Starting 11 - Upper portion of pitch; extra vertical gap on mobile so stats box (below logo) doesn't overlap defenders */}
        <div className={pitchContent.padding}>
          {/* Goalkeeper(s): when Bench Boost, show all GKs in row; otherwise single GK */}
          <div className={cn("flex justify-center mb-7 sm:mb-3", isBenchBoost && goalkeepersProp?.length ? "gap-4 sm:gap-4 md:gap-5" : "")}>
            {isBenchBoost && goalkeepersProp && goalkeepersProp.length > 0
              ? goalkeepersProp.map(player => {
                  const breakdown = player?.id ? getBreakdownForPlayer(player.id) : undefined;
                  const magnifyContent = () => (
                    <MagnifyWithCorners extras={buildMagnifyExtras(player)}>
                      <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
                        <PlayerCard player={player} size="lg" showOwnership activeChip={activeChip} eventsBreakdown={breakdown} />
                        <EventEmojisRow events={player.events} />
                      </div>
                    </MagnifyWithCorners>
                  );
                  return (
                    <MagnifyWrapper key={player.id} renderModalContent={magnifyContent}>
                      <PlayerCard player={player} activeChip={activeChip} eventsBreakdown={player?.id ? getBreakdownForPlayer(player.id) : undefined} renderMagnifyContent={magnifyContent} />
                    </MagnifyWrapper>
                  );
                })
              : (() => {
                  const breakdown = goalkeeper?.id ? getBreakdownForPlayer(goalkeeper.id) : undefined;
                  const magnifyContent = () => (
                    <MagnifyWithCorners extras={buildMagnifyExtras(goalkeeper)}>
                      <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
                        <PlayerCard player={goalkeeper} size="lg" showOwnership activeChip={activeChip} eventsBreakdown={breakdown} />
                        <EventEmojisRow events={goalkeeper.events} />
                      </div>
                    </MagnifyWithCorners>
                  );
                  return (
                    <MagnifyWrapper renderModalContent={magnifyContent}>
                      <PlayerCard player={goalkeeper} activeChip={activeChip} eventsBreakdown={goalkeeper?.id ? getBreakdownForPlayer(goalkeeper.id) : undefined} renderMagnifyContent={magnifyContent} />
                    </MagnifyWrapper>
                  );
                })()}
          </div>

          {/* Defenders */}
          <div className="flex justify-center gap-4 sm:gap-4 md:gap-5 mb-3.5 sm:mb-3">
            {defenders.map(player => {
              const breakdown = getBreakdownForPlayer(player.id);
              const magnifyContent = () => (
                <MagnifyWithCorners extras={buildMagnifyExtras(player)}>
                  <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
                    <PlayerCard player={player} size="lg" showOwnership activeChip={activeChip} eventsBreakdown={breakdown} />
                    <EventEmojisRow events={player.events} />
                  </div>
                </MagnifyWithCorners>
              );
              return (
                <MagnifyWrapper key={player.id} renderModalContent={magnifyContent}>
                  <PlayerCard player={player} activeChip={activeChip} eventsBreakdown={getBreakdownForPlayer(player.id)} renderMagnifyContent={magnifyContent} />
                </MagnifyWrapper>
              );
            })}
          </div>

          {/* Midfielders */}
          <div className="flex justify-center gap-4 sm:gap-4 md:gap-5 mb-3.5 sm:mb-3">
            {midfielders.map(player => {
              const breakdown = getBreakdownForPlayer(player.id);
              const magnifyContent = () => (
                <MagnifyWithCorners extras={buildMagnifyExtras(player)}>
                  <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
                    <PlayerCard player={player} size="lg" showOwnership activeChip={activeChip} eventsBreakdown={breakdown} />
                    <EventEmojisRow events={player.events} />
                  </div>
                </MagnifyWithCorners>
              );
              return (
                <MagnifyWrapper key={player.id} renderModalContent={magnifyContent}>
                  <PlayerCard player={player} activeChip={activeChip} eventsBreakdown={getBreakdownForPlayer(player.id)} renderMagnifyContent={magnifyContent} />
                </MagnifyWrapper>
              );
            })}
          </div>

          {/* Forwards */}
          <div className="flex justify-center gap-4 sm:gap-4 md:gap-5">
            {forwards.map(player => {
              const breakdown = getBreakdownForPlayer(player.id);
              const magnifyContent = () => (
                <MagnifyWithCorners extras={buildMagnifyExtras(player)}>
                  <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
                    <PlayerCard player={player} size="lg" showOwnership activeChip={activeChip} eventsBreakdown={breakdown} />
                    <EventEmojisRow events={player.events} />
                  </div>
                </MagnifyWithCorners>
              );
              return (
                <MagnifyWrapper key={player.id} renderModalContent={magnifyContent}>
                  <PlayerCard player={player} activeChip={activeChip} eventsBreakdown={getBreakdownForPlayer(player.id)} renderMagnifyContent={magnifyContent} />
                </MagnifyWrapper>
              );
            })}
          </div>
        </div>

        {/* EO legend - end of pitch left, before the bench row */}
        {eoDisplay === 'top10k+near' && (
          <div className="flex justify-start px-2 sm:px-4 pt-1 pb-2 sm:pb-3">
            <div className={cn('flex overflow-hidden rounded z-10 shadow-sm font-medium', pitchLegend.text)}>
              <span className="bg-white dark:bg-[#111827] text-black dark:text-white px-2 py-1 rounded-l">
                {t('legend.top10k')}
              </span>
              <span className="bg-[#90EE90] dark:bg-[#243B5A] text-black dark:text-white px-2 py-1 rounded-r">
                {t('legend.nearYou')}
              </span>
            </div>
          </div>
        )}

        {/* Bench - hidden for bench boost since all 15 play */}
        {!isBenchBoost && bench.length > 0 && (
          <div className={cn('bg-gradient-to-b from-transparent to-black/10', pitchLegend.benchPadding)}>
            <div className={cn('flex justify-center', pitchContent.gap)}>
              {bench.map(player => {
                const magnifyContent = () => (
                  <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
                    <PlayerCard player={player} size="lg" showOwnership hideEmoji={player.emoji !== '🔃'} activeChip={activeChip} eventsBreakdown={getBreakdownForPlayer(player.id)} />
                    <EventEmojisRow events={player.events} />
                  </div>
                );
                return (
                  <MagnifyWrapper key={player.id} renderModalContent={magnifyContent}>
                    <PlayerCard player={player} showOwnership={true} hideEmoji={player.emoji !== '🔃'} activeChip={activeChip} eventsBreakdown={getBreakdownForPlayer(player.id)} renderMagnifyContent={magnifyContent} />
                  </MagnifyWrapper>
                );
              })}
            </div>
          </div>
        )}
        {isBenchBoost && (
          <div className={cn('px-2 sm:px-4 pt-2 pb-3 bg-gradient-to-b from-transparent to-black/10')}>
            <div className={cn('text-center text-black dark:text-slate-200', pitchLegend.benchBoostText)}>
              Bench Boost active – all 15 players scoring
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
