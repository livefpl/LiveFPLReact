import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { Info } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { UnifiedThreat, TeamEventsPitchData, TeamEventPlayer } from '@/types/fpl-data';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';
import { ThreatDetailsPopover } from '@/components/common/ThreatDetailsPopover';
import { MagnifyButton } from '@/contexts/PlayerMagnifyContext';
import { EventEmojisRow } from '@/components/common/EventEmojisRow';
import { MagnifyWithCorners, type MagnifyExtraRow } from '@/components/common/MagnifyWithCorners';
import { pitchCard } from '@/lib/pitch-sizes';

export interface DifferentialPlayer {
  name: string;
  clubId: number;
  points: number;
  impact: number; // positive for differentials, negative for threats
  emoji: string;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
}

interface DifferentialsGridProps {
  title: string;
  icon: string;
  players?: DifferentialPlayer[]; // Legacy format
  threats?: UnifiedThreat[]; // New unified format
  type: 'differential' | 'threat';
  explanation?: string;
  /** Team players with events+impact – used to show popover like rank pitch when clicking differentials */
  teamPlayers?: TeamEventsPitchData;
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

// Status colors matching the main PlayerCard
const statusClasses: Record<string, string> = {
  'played': 'bg-slate-200 dark:bg-slate-600 text-slate-800 dark:text-slate-100',
  'playing': 'status-playing',
  'to-play': 'bg-emerald-500 dark:bg-emerald-600 text-white',
  'not-playing': 'bg-red-500 dark:bg-red-600 text-white',
  'bench': 'bg-slate-400 dark:bg-slate-500 text-white',
};

// Get emoji based on type and status
function getDisplayEmoji(type: 'differential' | 'threat', status: string, points: number): string {
  // Differential in play and already 5+ pts → star while in play
  if (type === 'differential' && status === 'playing' && points >= 5) return '⭐';
  // Yet to play or currently playing - praying emoji
  if (status === 'to-play' || status === 'playing') {
    return '🙏';
  }
  
  // Played or benched - show result-based emoji
  if (status === 'played' || status === 'bench') {
    if (type === 'differential') {
      // Differentials: star if 5+ points (helping you), thumbs down if less
      return points >= 5 ? '⭐' : '👎';
    } else {
      // Threats: happy if <5 points (not hurting much), sad if 5+ (hurting you)
      return points >= 5 ? '😢' : '😊';
    }
  }
  
  // Not playing
  return '';
}

// Status Legend component - shared styling
function StatusLegend({ type, t }: { type: 'differential' | 'threat'; t: (k: string) => string }) {
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1 justify-center text-[9px] md:text-[10px] px-2 py-1.5 border-t border-border/50">
      <div className="flex items-center gap-1">
        <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 dark:bg-slate-600" />
        <span className="text-muted-foreground">{t('threats.played')}</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 dark:bg-amber-500" />
        <span className="text-muted-foreground">{t('threats.playing')}</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 dark:bg-emerald-600" />
        <span className="text-muted-foreground">{t('threats.toPlay')}</span>
      </div>
      <div className="flex items-center gap-1">
        <span className="w-2.5 h-2.5 rounded-sm bg-red-500 dark:bg-red-600" />
        <span className="text-muted-foreground">{t('threats.didntPlay')}</span>
      </div>
      {type === 'differential' ? (
        <>
          <div className="flex items-center gap-1">
            <span>⭐</span>
            <span className="text-muted-foreground">{t('threats.pts4Plus')}</span>
          </div>
          <div className="flex items-center gap-1">
            <span>👎</span>
            <span className="text-muted-foreground">{t('threats.pts4Less')}</span>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-1">
            <span>😊</span>
            <span className="text-muted-foreground">{t('threats.pts4Less')}</span>
          </div>
          <div className="flex items-center gap-1">
            <span>😢</span>
            <span className="text-muted-foreground">{t('threats.pts4Plus')}</span>
          </div>
        </>
      )}
    </div>
  );
}

// Find team player by name for events/impact (like rank pitch popover)
function findTeamPlayer(teamPlayers: TeamEventsPitchData | undefined, name: string) {
  if (!teamPlayers || !name) return undefined;
  const all = [
    teamPlayers.goalkeeper,
    ...(teamPlayers.defenders || []),
    ...(teamPlayers.midfielders || []),
    ...(teamPlayers.forwards || []),
  ];
  return all.find((p) => p?.name === name);
}

// Card content only (shirt, name, points, %) - used for grid and magnify modal
function DifferentialCardContent({ player, type }: { player: DifferentialPlayer; type: 'differential' | 'threat' }) {
  const emoji = getDisplayEmoji(type, player.status || 'played', player.points);
  const displayPercent = Math.abs(player.impact).toFixed(0);
  return (
    <div className={cn('player-card relative cursor-pointer', pitchCard.wrapper)}>
      <div className="relative inline-block w-full">
        <img
          src={getShirtUrl(player.clubId)}
          alt={player.name}
          crossOrigin="anonymous"
          className={cn(pitchCard.shirt, 'object-contain drop-shadow-md w-full')}
        />
        {emoji && (
          <span className={cn('absolute bottom-0.5 right-0 z-10', pitchCard.emoji)}>{emoji}</span>
        )}
      </div>
      <div className={cn('w-full px-1 py-0.5 text-center truncate font-medium rounded-t-md bg-foreground text-background dark:bg-black dark:text-white', pitchCard.name)}>
        {player.name}
      </div>
      <div className={cn(
        'w-full py-0.5 text-center font-bold',
        pitchCard.points,
        statusClasses[(player.status === 'bench' ? 'played' : player.status) || 'played']
      )}>
        {player.points}
      </div>
      <div className={cn(
        'w-full rounded-b-md text-center py-0.5 font-bold flex items-center justify-center gap-0.5',
        pitchCard.extra,
        type === 'differential'
          ? 'bg-emerald-200 dark:bg-emerald-700 text-emerald-800 dark:text-emerald-100'
          : 'bg-red-200 dark:bg-red-700 text-red-800 dark:text-red-100'
      )}>
        {type === 'differential' ? '+' : '-'}{displayPercent}%
        <img
          src={type === 'differential' ? 'https://livefpl.us/figures/up.png' : 'https://livefpl.us/figures/down.png'}
          alt={type === 'differential' ? 'up' : 'down'}
          className={pitchCard.arrow}
        />
      </div>
    </div>
  );
}

// Player card matching ThreatsTeamPitch exactly
function PlayerCard({ 
  player, 
  type,
  threat,
  teamPlayer,
}: { 
  player: DifferentialPlayer; 
  type: 'differential' | 'threat';
  threat?: UnifiedThreat;
  teamPlayer?: TeamEventPlayer;
}) {
  const { t } = useLanguage();
  const priceProgress = threat?.priceProgress ?? teamPlayer?.priceProgress;
  const extras: MagnifyExtraRow[] = [];
  if (typeof priceProgress === 'number') {
    extras.push({
      label: t('magnify.labelPrice'),
      value: (
        <span className={priceProgress > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
          {Math.abs(priceProgress).toFixed(0)}% {priceProgress > 0 ? t('magnify.priceToRise') : t('magnify.priceToFall')}
        </span>
      ),
    });
  }
  if (threat) {
    extras.push({
      label: t('magnify.labelPtsLost'),
      value: (
        <span className="text-red-600 dark:text-red-400">
          {threat.effectivePointsLost.toFixed(1)} pts
          {threat.relativeEO != null && ` · ${threat.relativeEO.toFixed(0)}%`}
        </span>
      ),
    });
  } else if (teamPlayer?.impact != null) {
    extras.push({
      label: t('magnify.labelImpact'),
      value: (
        <span className={teamPlayer.impact.effectivePoints >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
          {teamPlayer.impact.effectivePoints >= 0 ? '+' : ''}{teamPlayer.impact.effectivePoints.toFixed(1)} pts
          {teamPlayer.impact.relativeEO != null && ` · ${teamPlayer.impact.relativeEO >= 0 ? '+' : ''}${teamPlayer.impact.relativeEO.toFixed(0)}%`}
        </span>
      ),
    });
  }
  const subtitle = `${player.points} pts · ${type === 'differential' ? '+' : ''}${Math.abs(player.impact).toFixed(0)}% impact`;
  const magnifyContent = () => (
    <MagnifyWithCorners extras={extras}>
      <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
        <DifferentialCardContent player={player} type={type} />
        <EventEmojisRow events={threat?.events ?? teamPlayer?.events} />
      </div>
    </MagnifyWithCorners>
  );
  if (threat) {
    return (
      <div className="relative group inline-block">
        <ThreatDetailsPopover threat={threat} renderMagnifyContent={magnifyContent}>
          <div className="cursor-pointer inline-block">
            <DifferentialCardContent player={player} type={type} />
          </div>
        </ThreatDetailsPopover>
        <MagnifyButton renderModalContent={magnifyContent} />
      </div>
    );
  }
  const hasEvents = (teamPlayer?.events && Object.keys(teamPlayer.events).length > 0) || (teamPlayer?.eventsBreakdown && teamPlayer.eventsBreakdown.length > 0);
  const hasImpact = teamPlayer?.impact !== undefined;
  return (
    <div className="relative group inline-block">
      <PlayerDetailsPopover
        name={player.name}
        events={teamPlayer?.events}
        eventsBreakdown={teamPlayer?.eventsBreakdown}
        impact={hasImpact ? teamPlayer!.impact : undefined}
        priceProgress={teamPlayer?.priceProgress}
        subtitle={!hasEvents && !hasImpact ? subtitle : undefined}
        renderMagnifyContent={magnifyContent}
      >
        <div className="cursor-pointer inline-block">
          <DifferentialCardContent player={player} type={type} />
        </div>
      </PlayerDetailsPopover>
      <MagnifyButton renderModalContent={magnifyContent} />
    </div>
  );
}

export function DifferentialsGrid({ title, icon, players, threats, type, explanation, teamPlayers }: DifferentialsGridProps) {
  const { t } = useLanguage();
  const [infoOpen, setInfoOpen] = useState(false);
  
  // Convert unified threats to display format if provided (keep threat ref for popover)
  const displayData: { player: DifferentialPlayer; threat?: UnifiedThreat }[] = threats 
    ? threats.map(t => ({
        player: {
          name: t.name,
          clubId: t.clubId,
          points: t.points,
          impact: t.relativeEO,
          emoji: '',
          status: t.status,
        },
        threat: t,
      }))
    : (players || []).map(p => ({ player: p }));
  
  // Filter based on impact thresholds
  const filteredData = type === 'differential'
    ? displayData.filter(d => d.player.impact >= 75)
    : displayData.filter(d => d.player.impact <= -30);
  
  // Sort by percentage (absolute impact) - highest first
  const sortedData = [...filteredData].sort((a, b) => {
    return Math.abs(b.player.impact) - Math.abs(a.player.impact);
  });
  
  const defaultExplanation = type === 'differential' 
    ? "Players you own that most managers around your rank don't (>75% impact). They help you climb when they score!"
    : "Players you don't own that most managers around your rank have (≤-30% impact). They hurt you when they score!";
  
  if (sortedData.length === 0) {
    return null;
  }
  
  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-muted/50 dark:bg-card/50 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-lg">{icon}</span>
          <h3 className="font-display font-bold text-sm md:text-base text-foreground dark:text-slate-200">{title}</h3>
        </div>
        <Popover open={infoOpen} onOpenChange={setInfoOpen}>
          <PopoverTrigger asChild>
            <button className="p-1">
              <Info className="h-4 w-4 text-muted-foreground hover:text-foreground dark:text-slate-400 dark:hover:text-slate-200 transition-colors" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="max-w-xs">
            <p className="text-sm">{explanation || defaultExplanation}</p>
            <p className="text-xs text-muted-foreground mt-2">{type === 'differential' ? t('diff.percentHint') : t('threats.percentHint')}</p>
          </PopoverContent>
        </Popover>
      </div>
      
      {/* Players Grid - styled like ThreatsTeamPitch */}
      <div className="p-3 md:p-4 bg-gradient-to-b from-muted/30 to-muted/10">
        <div className="flex flex-wrap justify-center gap-2 md:gap-3">
          {sortedData.map((d, idx) => (
            <PlayerCard 
              key={`${d.player.name}-${idx}`}
              player={d.player}
              type={type}
              threat={d.threat}
              teamPlayer={type === 'differential' ? findTeamPlayer(teamPlayers, d.player.name) : undefined}
            />
          ))}
        </div>
      </div>
      
      {/* Status Legend */}
      <StatusLegend type={type} t={t} />
    </div>
  );
}
