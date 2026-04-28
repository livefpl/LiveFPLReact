import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import { useLanguage } from '@/contexts/LanguageContext';
import { useFPLContext } from '@/contexts/FPLDataContext';
import { cn } from '@/lib/utils';
import { pitchCard, pitchHeader, pitchStatsBox, pitchContent } from '@/lib/pitch-sizes';
import { formatScoreWithHit } from '@/lib/score-utils';
import { getExplainBreakdown } from '@/lib/parse-player-events';
import type { TeamEventPlayer, PlayerEvents } from '@/types/fpl-data';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';

interface TeamEventsPitchProps {
  goalkeeper: TeamEventPlayer;
  /** When Bench Boost is active, all GKs for events pitch */
  goalkeepers?: TeamEventPlayer[];
  defenders: TeamEventPlayer[];
  midfielders: TeamEventPlayer[];
  forwards: TeamEventPlayer[];
  gameweekInfo?: {
    number?: number;
    points: number;
    rank: number;
    previousRank?: number;
    transferCost?: number;
  };
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

import { statusColors } from '@/components/common/PlayerShirtWithPoints';
import { MagnifyButton } from '@/contexts/PlayerMagnifyContext';
import { MagnifyWithCorners, type MagnifyExtraRow } from '@/components/common/MagnifyWithCorners';

function getEventsSummary(events: PlayerEvents): string[] {
  const icons: string[] = [];
  
  if (events.goals) for (let i = 0; i < events.goals; i++) icons.push('⚽');
  if (events.assists) for (let i = 0; i < events.assists; i++) icons.push('🅰️');
  if (events.cleanSheet) icons.push('🛡️');
  // Bonus: use numbered badges 1️⃣ 2️⃣ 3️⃣
  if (events.bonus) {
    const bonusEmojis: Record<number, string> = { 1: '1️⃣', 2: '2️⃣', 3: '3️⃣' };
    icons.push(bonusEmojis[events.bonus] || `${events.bonus}`);
  }
  // DefCons: show 🧱 if player hit target (>=10)
  if (events.defensiveContributions && events.defensiveContributions >= 10) icons.push('🧱');
  if (events.saves && events.saves >= 3) icons.push('🧤');
  if (events.yellowCard) icons.push('🟨');
  if (events.redCard) icons.push('🟥');
  if (events.penSaved) icons.push('🥅');
  if (events.penMissed) icons.push('❌');
  if (events.ownGoal) for (let i = 0; i < events.ownGoal; i++) icons.push('🙈');
  
  return icons;
}

// Card content only - used for pitch and magnify modal
function EventCardContent({ player, eventsBreakdown }: { player: TeamEventPlayer; eventsBreakdown?: { label: string; count: number; points: number }[] }) {
  const eventIcons = getEventsSummary(player.events);
  const status = player.status || 'played';
  const statusCls = statusColors[status];
  return (
    <div className={cn('player-card relative cursor-pointer', pitchCard.wrapper)}>
      {player.isCaptain && (
        <span className={cn('absolute top-0.5 left-0.5 flex items-center justify-center font-bold rounded-full z-10 bg-foreground text-background dark:bg-slate-700 dark:text-slate-200', pitchCard.badge, 'min-w-[1.1rem] min-h-4 sm:min-w-[1.25rem] sm:min-h-4.5')}>
          C
        </span>
      )}
      {player.emoji && (
        <span className={cn('absolute right-0.5 z-10', pitchCard.emoji)}>{player.emoji}</span>
      )}
      <img
        src={getShirtUrl(player.clubId)}
        alt={player.name}
        crossOrigin="anonymous"
        className={cn(pitchCard.shirt, 'object-contain drop-shadow-md')}
      />
      <div className={cn('w-full px-1 py-px text-center truncate font-medium rounded-t-md bg-foreground text-background dark:bg-black dark:text-white', pitchCard.name)}>
        {player.name}
      </div>
      <div className={cn('w-full py-px text-center font-bold', pitchCard.points, statusCls)}>
        {player.points}
      </div>
      <div className={cn('w-full rounded-b-md bg-muted/80 text-center py-px leading-tight flex items-center justify-center gap-0.5', pitchCard.extra)}>
        {eventIcons.length > 0 ? (
          eventIcons.map((icon, idx) => (
            <span key={idx}>
              {icon === '🧱' ? (
                <Icon path={mdiWall} size={14/24} className="inline-block align-middle shrink-0" style={{ width: 14, height: 14 }} />
              ) : (
                icon
              )}
            </span>
          ))
        ) : (
          <span className="text-slate-400 dark:text-slate-500">—</span>
        )}
      </div>
    </div>
  );
}

// Player card matching ThreatsTeamPitch styling - uses flaskDCT.explaind for popup breakdown
function EventPlayerCard({ player, eventsBreakdown }: { player: TeamEventPlayer; eventsBreakdown?: { label: string; count: number; points: number }[] }) {
  const { t } = useLanguage();
  const breakdown = (eventsBreakdown && eventsBreakdown.length > 0) ? eventsBreakdown : player.eventsBreakdown;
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
  const magnifyContent = () => (
    <MagnifyWithCorners extras={extras}>
      <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
        <EventCardContent player={player} eventsBreakdown={eventsBreakdown} />
      </div>
    </MagnifyWithCorners>
  );
  return (
    <div className="relative group inline-block">
      <PlayerDetailsPopover name={player.name} events={player.events} eventsBreakdown={breakdown} impact={player.impact} priceProgress={player.priceProgress} renderMagnifyContent={magnifyContent}>
        <div className="cursor-pointer inline-block">
          <EventCardContent player={player} eventsBreakdown={eventsBreakdown} />
        </div>
      </PlayerDetailsPopover>
      <MagnifyButton renderModalContent={magnifyContent} />
    </div>
  );
}

export function TeamEventsPitch({ goalkeeper, goalkeepers: goalkeepersProp, defenders = [], midfielders = [], forwards = [], gameweekInfo }: TeamEventsPitchProps) {
  const { t } = useLanguage();
  const { flaskDCT } = useFPLContext();
  const getBreakdownForPlayer = (playerId: string) => getExplainBreakdown(flaskDCT?.explaind?.[playerId]);

  const rankChange = gameweekInfo?.previousRank 
    ? gameweekInfo.previousRank - gameweekInfo.rank 
    : 0;
  const arrowImg = rankChange > 0 ? 'up' : rankChange < 0 ? 'down' : 'same';
  const showRankArrow = gameweekInfo?.previousRank != null;
  const isGreenArrow = rankChange > 0;
  
  const gkList = goalkeepersProp?.length ? goalkeepersProp : [goalkeeper];
  const allPlayers = [...gkList, ...defenders, ...midfielders, ...forwards].filter(Boolean);
  const totalPoints = allPlayers.reduce((sum, p) => sum + (p?.points || 0), 0);
  const totalGoals = allPlayers.reduce((sum, p) => sum + (p?.events?.goals || 0), 0);
  const totalAssists = allPlayers.reduce((sum, p) => sum + (p?.events?.assists || 0), 0);
  const totalCS = allPlayers.filter(p => p?.events?.cleanSheet).length;
  const totalBonus = allPlayers.reduce((sum, p) => sum + (p?.events?.bonus || 0), 0);
  const totalYellow = allPlayers.filter(p => p?.events?.yellowCard).length;
  const totalRed = allPlayers.filter(p => p?.events?.redCard).length;
  // Count DefCons as number of players who hit the target (>=10 progress)
  const totalDefCons = allPlayers.filter(p => (p?.events?.defensiveContributions || 0) >= 10).length;
  
  const transferCost = gameweekInfo?.transferCost || 0;
  const netPoints = totalPoints - transferCost;

  if (!goalkeeper || !defenders || !midfielders || !forwards) {
    return (
      <div className="bg-card rounded-xl border border-border p-6 text-center text-muted-foreground">
        {t('misc.loadingTeamEvents')}
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Gameweek info bar - same format as main pitch */}
      {gameweekInfo && (
        <>
          <div className={cn('bg-foreground text-background dark:bg-card dark:text-card-foreground', pitchHeader.bar)}>
            <div className={cn('grid grid-cols-3 gap-1.5 sm:gap-2 items-center', pitchHeader.gridText)}>
              {/* Left: Section + GW */}
              <div className="flex flex-col gap-0 min-w-0">
                <span className={cn('font-bold truncate leading-tight', pitchHeader.title)}>📋 {t('section.teamEvents')}</span>
                {gameweekInfo.number && (
                  <span className={cn('font-medium text-background/90 dark:text-slate-300', pitchHeader.subtitle)}>{t('misc.gameweek')} {gameweekInfo.number}</span>
                )}
              </div>
              {/* Center: Score + Rank - matches main pitch */}
              <div className="flex flex-col items-center gap-0.5 text-center">
                <span className={cn('font-bold leading-tight', pitchHeader.score)}>🔢 {formatScoreWithHit(totalPoints, transferCost)}</span>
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
              {/* Right: empty to keep layout balanced */}
              <div />
            </div>
          </div>
          {/* Full-width cumulatives bar - clear single row */}
          <div className={cn('w-full px-2 sm:px-3 py-1.5 sm:py-2 rounded-none flex flex-wrap items-center justify-evenly gap-x-3 sm:gap-x-4 gap-y-1 bg-muted/80 dark:bg-muted/40 border-b border-border text-xs sm:text-sm')}>
            <span className="font-medium tabular-nums">⚽ {totalGoals}</span>
            <span className="font-medium tabular-nums">🅰️ {totalAssists}</span>
            <span className="font-medium tabular-nums">🛡️ {totalCS}</span>
            <span className="font-medium tabular-nums">Bonus {totalBonus}</span>
            <span className="font-medium tabular-nums">🟨 {totalYellow}</span>
            <span className="font-medium tabular-nums">🟥 {totalRed}</span>
            <span className="font-medium tabular-nums flex items-center gap-0.5">
              <Icon path={mdiWall} size={14/24} className="shrink-0" style={{ width: 14, height: 14 }} />
              {totalDefCons}
            </span>
          </div>
        </>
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
        {/* Stats box - same style as main pitch */}
        {gameweekInfo && (
          <div className={cn('bg-card/95 backdrop-blur-sm border border-border rounded z-10 shadow-md', pitchStatsBox.box, 'top-1 right-1.5 sm:right-2')}>
            <div className={cn('font-bold leading-tight text-foreground dark:text-slate-200', pitchStatsBox.score)}>
              {formatScoreWithHit(totalPoints, transferCost)}
            </div>
            {gameweekInfo.rank && (
              <div className={cn('font-bold leading-tight text-foreground dark:text-slate-200 flex items-center justify-center gap-0.5', pitchStatsBox.rank)}>
                {gameweekInfo.rank.toLocaleString()}
                {showRankArrow && (
                  <img src={`https://livefpl.us/figures/${arrowImg}.png`} alt={arrowImg} className={pitchStatsBox.rankArrow} />
                )}
              </div>
            )}
            {gameweekInfo.previousRank != null && rankChange !== 0 && (
              <div className={cn(
                'flex items-center justify-center gap-0.5 font-medium mt-px',
                pitchStatsBox.rankChange,
                isGreenArrow ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              )}>
                <img src={`https://livefpl.us/figures/${arrowImg}.png`} alt="" className={pitchStatsBox.rankChangeArrow} />
                {rankChange > 0 ? '+' : ''}{rankChange.toLocaleString()}
              </div>
            )}
          </div>
        )}

        {/* Starting positions */}
        <div className={pitchContent.padding}>
          {/* Goalkeeper(s); when Bench Boost, show all GKs */}
          <div className={cn('flex justify-center', pitchContent.gap, pitchContent.rowMargin)}>
            {(goalkeepersProp?.length ? goalkeepersProp : [goalkeeper]).map((player) => (
              <EventPlayerCard key={player.id} player={player} eventsBreakdown={player?.id ? getBreakdownForPlayer(player.id) : undefined} />
            ))}
          </div>

          {/* Defenders */}
          <div className={cn('flex justify-center', pitchContent.gap, pitchContent.rowMargin)}>
            {defenders.map((player) => (
              <EventPlayerCard key={player.id} player={player} eventsBreakdown={getBreakdownForPlayer(player.id)} />
            ))}
          </div>

          {/* Midfielders */}
          <div className={cn('flex justify-center', pitchContent.gap, pitchContent.rowMargin)}>
            {midfielders.map((player) => (
              <EventPlayerCard key={player.id} player={player} eventsBreakdown={getBreakdownForPlayer(player.id)} />
            ))}
          </div>

          {/* Forwards */}
          <div className={cn('flex justify-center', pitchContent.gap)}>
            {forwards.map((player) => (
              <EventPlayerCard key={player.id} player={player} eventsBreakdown={getBreakdownForPlayer(player.id)} />
            ))}
          </div>
        </div>

        {/* Empty area for visual balance */}
        <div className="px-2 sm:px-4 pt-2 sm:pt-3 pb-2 sm:pb-4 bg-gradient-to-b from-transparent to-black/10" />
      </div>

      {/* Legend - status colors and event icons */}
      <div className="mt-2 sm:mt-3 p-2 sm:p-3 bg-muted/50 rounded-lg sm:rounded-xl border border-border">
        <div className="flex flex-wrap gap-x-2 sm:gap-x-3 gap-y-1 justify-center text-[9px] sm:text-[10px]">
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors.played)} />Played</span>
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors.playing)} />Playing</span>
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors['to-play'])} />To Play</span>
          <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors['not-playing'])} />Didn't Play</span>
          <span className="text-muted-foreground">⚽ Goal</span>
          <span className="text-muted-foreground">🅰️ Assist</span>
          <span className="text-muted-foreground">🛡️ CS</span>
          <span className="text-muted-foreground">1️⃣2️⃣3️⃣ Bonus</span>
          <span className="text-muted-foreground flex items-center gap-1"><Icon path={mdiWall} size={14/24} className="shrink-0" style={{ width: 14, height: 14 }} /> DefCons</span>
          <span className="text-muted-foreground">🧤 Saves (3+)</span>
          <span className="text-muted-foreground">🟨 Yellow</span>
          <span className="text-muted-foreground">🟥 Red</span>
          <span className="text-muted-foreground">🥅 Pen saved</span>
          <span className="text-muted-foreground">❌ Pen missed</span>
          <span className="text-muted-foreground">🙈 Own goal</span>
        </div>
      </div>
    </div>
  );
}
