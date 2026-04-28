import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import type { RankGainsPlayer } from '@/types/fpl-data';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';
import { MagnifyButton } from '@/contexts/PlayerMagnifyContext';
import { EventEmojisRow } from '@/components/common/EventEmojisRow';
import { MagnifyWithCorners, type MagnifyExtraRow } from '@/components/common/MagnifyWithCorners';
import { pitchCard, pitchHeader, pitchStatsBox, pitchContent } from '@/lib/pitch-sizes';
import { useIsMobile } from '@/hooks/use-mobile';

interface RankGainsPitchProps {
  goalkeeper: RankGainsPlayer;
  /** When Bench Boost is active, all GKs for rank gains pitch */
  goalkeepers?: RankGainsPlayer[];
  defenders: RankGainsPlayer[];
  midfielders: RankGainsPlayer[];
  forwards: RankGainsPlayer[];
  gameweekInfo?: {
    number?: number;
    points: number;
    rank: number;
    previousRank?: number;
  };
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

import { statusColors } from '@/components/common/PlayerShirtWithPoints';

// Short format for rank numbers so "Each pt: X" and "Y ranks" fit on one line
function formatRanksShort(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return Math.round(n).toLocaleString();
}

// Card content only - used for pitch and magnify modal. Compact min-height so row spacing matches other pitches.
function RankGainCardContent({ player, t }: { player: RankGainsPlayer; t: (k: string) => string }) {
  const formattedRanks = formatRanksShort(player.totalRanks);
  const formattedPerPoint = formatRanksShort(player.ranksPerPoint);
  const status = player.status === 'bench' ? 'played' : (player.status || 'played');
  const statusCls = statusColors[status];
  return (
    <div className={cn('player-card relative cursor-pointer flex flex-col min-h-[120px] sm:min-h-[128px] md:min-h-[136px]', pitchCard.wrapper)}>
      {player.emoji && (
        <span className={cn('absolute right-0.5 z-10', pitchCard.emoji)}>{player.emoji}</span>
      )}
      <img
        src={getShirtUrl(player.clubId)}
        alt={player.name}
        crossOrigin="anonymous"
        className={cn(pitchCard.shirt, 'object-contain drop-shadow-md flex-shrink-0')}
      />
      <div className="w-full px-1 py-px rounded-t-md bg-foreground text-background dark:bg-black dark:text-white flex-shrink-0">
        <div className={cn('text-center truncate font-medium', pitchCard.name)}>
          {player.name}
        </div>
        <div className={cn('text-center text-background/90 dark:text-slate-300 flex items-center justify-center gap-0.5 whitespace-nowrap', pitchCard.subtext)}>
          {t('gains.eachPt')}: {formattedPerPoint}
          <img src="https://livefpl.us/figures/up.png" alt="" className={pitchCard.arrow} />
        </div>
      </div>
      <div className={cn('w-full rounded-b-md py-px flex flex-col', statusCls)}>
        <div className={cn('text-center font-bold flex-shrink-0', pitchCard.points)}>
          {player.points}
        </div>
        <div className={cn('text-center leading-tight flex items-center justify-center gap-0.5 font-medium text-emerald-600 dark:text-emerald-400 flex-shrink-0', pitchCard.extra)}>
          {formattedRanks}
          <img src="https://livefpl.us/figures/up.png" alt="up" className={pitchCard.arrow} />
        </div>
      </div>
    </div>
  );
}

function RankGainPlayerCard({ player, t }: { player: RankGainsPlayer; t: (k: string) => string }) {
  const isMobile = useIsMobile();
  const extras: MagnifyExtraRow[] = [];
  if (typeof player.priceProgress === 'number') {
    extras.push({
      label: t('magnify.labelPrice'),
      value: (
        <span className={player.priceProgress > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
          {Math.abs(player.priceProgress).toFixed(0)}% {player.priceProgress > 0 ? t('magnify.priceToRise') : t('magnify.priceToFall')}
        </span>
      ),
    });
  }
  if (player.impact != null) {
    extras.push({
      label: t('magnify.labelImpact'),
      value: (
        <span className={player.impact.effectivePoints >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
          {player.impact.effectivePoints >= 0 ? '+' : ''}{player.impact.effectivePoints.toFixed(1)} pts
          {player.impact.relativeEO != null && ` · ${player.impact.relativeEO >= 0 ? '+' : ''}${player.impact.relativeEO.toFixed(0)}%`}
        </span>
      ),
    });
  }
  const scaleClass = isMobile ? 'scale-[1.25]' : 'scale-[1.7]';
  const magnifyContent = () => (
    <MagnifyWithCorners extras={extras}>
      <div className={cn(scaleClass, 'origin-center drop-shadow-md flex flex-col items-center')}>
        <RankGainCardContent player={player} t={t} />
        <EventEmojisRow events={player.events} />
      </div>
    </MagnifyWithCorners>
  );
  return (
    <div className="relative group inline-block">
      <PlayerDetailsPopover name={player.name} events={player.events} eventsBreakdown={player.eventsBreakdown} impact={player.impact} priceProgress={player.priceProgress} renderMagnifyContent={magnifyContent}>
        <div className="cursor-pointer inline-block">
          <RankGainCardContent player={player} t={t} />
        </div>
      </PlayerDetailsPopover>
      <MagnifyButton renderModalContent={magnifyContent} />
    </div>
  );
}

export function RankGainsPitch({ goalkeeper, goalkeepers: goalkeepersProp, defenders, midfielders, forwards, gameweekInfo }: RankGainsPitchProps) {
  const { t } = useLanguage();

  const rankChange = gameweekInfo?.previousRank 
    ? gameweekInfo.previousRank - gameweekInfo.rank 
    : 0;
  const arrowImg = rankChange > 0 ? 'up' : rankChange < 0 ? 'down' : 'same';
  const showRankArrow = gameweekInfo?.previousRank != null;
  const isGreenArrow = rankChange > 0;

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Gameweek info bar - same format as main pitch */}
      {gameweekInfo && (
        <div className={cn('bg-foreground text-background dark:bg-card dark:text-card-foreground', pitchHeader.bar)}>
          <div className={cn('grid grid-cols-3 gap-1.5 sm:gap-2 items-center', pitchHeader.gridText)}>
            {/* Left: Section + GW */}
            <div className="flex flex-col gap-0 min-w-0">
              <span className={cn('font-bold truncate leading-tight', pitchHeader.title)}>📈 {t('section.rankGains')}</span>
              {gameweekInfo.number && (
                <span className={cn('font-medium text-background/90 dark:text-slate-300', pitchHeader.subtitle)}>{t('misc.gameweek')} {gameweekInfo.number}</span>
              )}
            </div>
            {/* Center: Score + Rank - matches main pitch style */}
            <div className="flex flex-col items-center gap-0.5 text-center">
              <span className={cn('font-bold leading-tight', pitchHeader.score)}>🔢 {gameweekInfo.points}</span>
              {gameweekInfo.rank ? (
                <span className={cn('font-bold flex items-center gap-0.5 leading-tight', pitchHeader.rank)}>
                  🌎 {gameweekInfo.rank.toLocaleString()}
                  {showRankArrow && (
                    <img src={`https://livefpl.us/figures/${arrowImg}.png`} alt="" className={pitchHeader.rankArrow} />
                  )}
                </span>
              ) : (
                <span className="text-background/50 dark:text-slate-500">—</span>
              )}
            </div>
            {/* Right: empty for balance - same 3-col layout as main pitch */}
            <div className={cn('flex flex-col items-start text-left text-background/70', pitchHeader.rightStats)} />
          </div>
        </div>
      )}

      {/* Pitch Layout - same background as main pitch */}
      <div 
        className={gameweekInfo ? "shadow-pitch relative rounded-b-lg sm:rounded-b-xl" : "rounded-xl shadow-pitch relative"}
        style={{
          backgroundImage: 'url(https://livefpl.us/figures/Pitch.svg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Stats box - same as main pitch: points + rank */}
        {gameweekInfo && (
          <div className={cn('bg-card/95 backdrop-blur-sm border border-border rounded z-10 shadow-md', pitchStatsBox.box, 'top-1 right-1.5 sm:right-2')}>
            <div className={cn('font-bold leading-tight text-foreground', pitchStatsBox.score)}>
              {gameweekInfo.points}
            </div>
            {gameweekInfo.rank && (
              <div className={cn('font-bold leading-tight text-foreground flex items-center justify-center gap-0.5', pitchStatsBox.rank)}>
                {gameweekInfo.rank.toLocaleString()}
                {rankChange !== 0 && (
                  <img src={`https://livefpl.us/figures/${isGreenArrow ? 'up' : 'down'}.png`} alt={isGreenArrow ? 'up' : 'down'} className={pitchStatsBox.rankArrow} />
                )}
              </div>
            )}
            {gameweekInfo.previousRank != null && rankChange !== 0 && (
              <div className={cn(
                'flex items-center justify-center gap-0.5 font-medium mt-px',
                pitchStatsBox.rankChange,
                isGreenArrow ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              )}>
                <img src={`https://livefpl.us/figures/${isGreenArrow ? 'up' : 'down'}.png`} alt="" className={pitchStatsBox.rankChangeArrow} />
                {rankChange > 0 ? '+' : ''}{rankChange.toLocaleString()}
              </div>
            )}
          </div>
        )}

        {/* Starting positions - tighter row spacing to match main pitch (no extra gap between rows) */}
        <div className={pitchContent.padding}>
          {/* Goalkeeper(s); when Bench Boost, show all GKs */}
          <div className={cn('flex justify-center', pitchContent.gap, 'mb-1.5 sm:mb-2')}>
            {(goalkeepersProp?.length ? goalkeepersProp : [goalkeeper]).filter(p => p.name).map((player, idx) => (
              <RankGainPlayerCard key={`gk-${idx}`} player={player} t={t} />
            ))}
          </div>

          {/* Defenders */}
          <div className={cn('flex justify-center', pitchContent.gap, 'mb-1.5 sm:mb-2')}>
            {defenders.slice(0, 5).map((player, idx) => (
              <RankGainPlayerCard key={`def-${idx}`} player={player} t={t} />
            ))}
          </div>

          {/* Midfielders */}
          <div className={cn('flex justify-center', pitchContent.gap, 'mb-1.5 sm:mb-2')}>
            {midfielders.slice(0, 5).map((player, idx) => (
              <RankGainPlayerCard key={`mid-${idx}`} player={player} t={t} />
            ))}
          </div>

          {/* Forwards */}
          <div className={cn('flex justify-center', pitchContent.gap)}>
            {forwards.slice(0, 5).map((player, idx) => (
              <RankGainPlayerCard key={`fwd-${idx}`} player={player} t={t} />
            ))}
          </div>
        </div>

        {/* Empty area for visual balance */}
        <div className="px-2 sm:px-4 pt-2 sm:pt-3 pb-2 sm:pb-4 bg-gradient-to-b from-transparent to-black/10" />
      </div>

      {/* Legend - status colors like main pitch */}
      <div className="mt-2 sm:mt-3 p-2 sm:p-3 bg-muted/50 rounded-lg sm:rounded-xl border border-border">
        <div className="flex flex-wrap gap-x-2 sm:gap-x-3 gap-y-1 justify-center text-[9px] sm:text-[10px]">
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors.played)} />Played</span>
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors.playing)} />Playing</span>
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors['to-play'])} />To Play</span>
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors['not-playing'])} />Didn't Play</span>
        </div>
      </div>
    </div>
  );
}
