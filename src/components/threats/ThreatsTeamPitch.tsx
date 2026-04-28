import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { Info } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { UnifiedThreat } from '@/services/threats-processor';
import { getThreatEmoji, getThreatsByPosition } from '@/services/threats-processor';
import { ThreatDetailsPopover } from '@/components/common/ThreatDetailsPopover';
import { MagnifyButton } from '@/contexts/PlayerMagnifyContext';
import { EventEmojisRow } from '@/components/common/EventEmojisRow';
import { MagnifyWithCorners, type MagnifyExtraRow } from '@/components/common/MagnifyWithCorners';
import { pitchCardCompact, pitchContent, pitchHeader } from '@/lib/pitch-sizes';

interface ThreatsTeamPitchProps {
  threats: UnifiedThreat[];
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

import { statusColors } from '@/components/common/PlayerShirtWithPoints';

/** Threat card content (shirt, name, EO, points, ranks) - used for pitch and for magnify modal */
export function ThreatCardContent({ threat }: { threat: UnifiedThreat }) {
  const formattedRanks = threat.ranksLost > 1000
    ? `${(threat.ranksLost / 1000).toFixed(1)}k`
    : Math.round(threat.ranksLost).toLocaleString();
  const emoji = getThreatEmoji(threat);
  const displayEO = Math.abs(threat.relativeEO).toFixed(1);

  return (
    <div className={cn('player-card relative', pitchCardCompact.wrapper)}>
      {threat.isOwned && threat.myMul === 0 && (
        <span className={cn('absolute left-0.5 flex items-center justify-center font-bold rounded-full z-10 bg-foreground text-background dark:bg-slate-700 dark:text-slate-200', pitchCardCompact.badge)}>
          B
        </span>
      )}
      <div className="relative inline-block w-full">
        <img
          src={getShirtUrl(threat.clubId)}
          alt={threat.name}
          crossOrigin="anonymous"
          className={cn(pitchCardCompact.shirt, 'object-contain drop-shadow-md w-full')}
        />
        {emoji && (
          <span className={cn('absolute bottom-0.5 right-0 z-10', pitchCardCompact.emoji)}>{emoji}</span>
        )}
      </div>
      <div className="w-full px-1 py-px rounded-t-md bg-foreground text-background dark:bg-black dark:text-white">
        <div className={cn('text-center truncate font-medium', pitchCardCompact.name)}>
          {threat.name}
        </div>
        <div className={cn('text-center text-background/90 dark:text-white/90', pitchCardCompact.subtext)}>
          EO: {displayEO}%
        </div>
      </div>
      <div className={cn(
        'w-full rounded-b-md py-px',
        statusColors[threat.status || 'played']
      )}>
        <div className={cn('text-center font-bold', pitchCardCompact.points)}>
          {threat.points}
        </div>
        <div className={cn('text-center leading-tight flex items-center justify-center gap-0.5 font-medium', pitchCardCompact.extra)}>
          {formattedRanks}
          <img src="https://livefpl.us/figures/down.png" alt="down" className={pitchCardCompact.arrow} />
        </div>
      </div>
    </div>
  );
}

function ThreatPlayerCard({ threat }: { threat: UnifiedThreat }) {
  const { t } = useLanguage();
  const extras: MagnifyExtraRow[] = [];
  if (typeof threat.priceProgress === 'number') {
    extras.push({
      label: t('magnify.labelPrice'),
      value: (
        <span className={threat.priceProgress > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
          {Math.abs(threat.priceProgress).toFixed(0)}% {threat.priceProgress > 0 ? t('magnify.priceToRise') : t('magnify.priceToFall')}
        </span>
      ),
    });
  }
  extras.push({
    label: t('magnify.labelPtsLost'),
    value: (
      <span className="text-red-600 dark:text-red-400">
        {threat.effectivePointsLost.toFixed(1)} pts
        {threat.relativeEO != null && ` · ${threat.relativeEO.toFixed(0)}%`}
      </span>
    ),
  });
  const magnifyContent = () => (
    <MagnifyWithCorners extras={extras}>
      <div className="scale-[1.7] origin-center drop-shadow-md flex flex-col items-center">
        <ThreatCardContent threat={threat} />
        <EventEmojisRow events={threat.events} />
      </div>
    </MagnifyWithCorners>
  );
  return (
    <div className="relative group inline-block">
      <ThreatDetailsPopover threat={threat} renderMagnifyContent={magnifyContent}>
        <div className="cursor-pointer inline-block">
          <ThreatCardContent threat={threat} />
        </div>
      </ThreatDetailsPopover>
      <MagnifyButton renderModalContent={magnifyContent} />
    </div>
  );
}

// Status legend - compact on mobile, matches PitchView style
function StatusLegend({ t }: { t: (key: string) => string }) {
  return (
    <div className="mb-2 sm:mb-3 p-2 sm:p-3 bg-muted/50 rounded-lg sm:rounded-xl border border-border">
      <p className="text-[9px] sm:text-[10px] md:text-xs text-muted-foreground text-center mb-1.5 sm:mb-2 leading-tight">
        {t('threats.hurtingLegend')}
      </p>
      <p className="text-[9px] sm:text-[10px] text-primary font-medium text-center mb-1.5">
        👆 {t('legend.tapForDetails')}{' · '}
        <a href="https://www.livefpl.net/prices" target="_blank" rel="noopener noreferrer" className="hover:underline">
          {t('gains.pricePredictorLink')} →
        </a>
      </p>
      <div className="flex flex-wrap gap-x-2 sm:gap-x-3 gap-y-1 justify-center text-[9px] sm:text-[10px]">
        <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors.played)} />{t('threats.played')}</span>
        <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors.playing)} />{t('threats.playing')}</span>
        <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors['to-play'])} />{t('threats.toPlay')}</span>
        <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors['not-playing'])} />{t('threats.didntPlay')}</span>
        <span className="flex items-center gap-1"><span className={cn("w-2.5 h-2.5 rounded-sm inline-block", statusColors.bench)} />{t('threats.bench')}</span>
        <span className="text-muted-foreground">💀 {t('threats.high')}</span>
        <span className="text-muted-foreground">😈 {t('threats.medium')}</span>
      </div>
    </div>
  );
}

export function ThreatsTeamPitch({ threats }: ThreatsTeamPitchProps) {
  const { t } = useLanguage();
  const [infoOpen, setInfoOpen] = useState(false);

  const { goalkeepers, defenders, midfielders, forwards } = getThreatsByPosition(threats);

  return (
    <div className="w-full max-w-2xl mx-auto min-w-0 overflow-hidden">
      {/* Header bar - same order as TeamEventsPitch (header then pitch) */}
      <div className={cn('flex items-center justify-between bg-foreground text-background dark:bg-card dark:text-card-foreground', pitchHeader.bar)}>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="text-base sm:text-lg">👻</span>
          <span className={cn('font-medium', pitchHeader.subtitle)}>{t('section.threatsTeam')}</span>
        </div>
        <Popover open={infoOpen} onOpenChange={setInfoOpen}>
          <PopoverTrigger asChild>
            <button className="p-1">
              <Info className="h-4 w-4 text-background/70 hover:text-background dark:text-slate-400 dark:hover:text-slate-200 transition-colors" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="max-w-xs">
            <p className="text-sm">{t('threats.dontOwnInfo')}</p>
            <p className="text-xs text-muted-foreground mt-2">{t('threats.percentHint')}</p>
          </PopoverContent>
        </Popover>
      </div>

      {/* Pitch - same layout as TeamEventsPitch (Pitch.svg, no min-height, same padding/gradient); overflow-hidden keeps cards inside */}
      <div 
        className="shadow-pitch relative rounded-b-lg sm:rounded-b-xl overflow-hidden min-w-0"
        style={{
          backgroundImage: 'url(https://livefpl.us/figures/Pitch.svg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        {/* Starting positions - same spacing as TeamEventsPitch */}
        <div className={pitchContent.padding}>
          {/* Goalkeepers at top */}
          {goalkeepers.length > 0 && (
            <div className={cn('flex justify-center', pitchContent.gap, pitchContent.rowMargin)}>
              {goalkeepers.map(threat => (
                <ThreatPlayerCard key={threat.id} threat={threat} />
              ))}
            </div>
          )}

          {/* Defenders */}
          {defenders.length > 0 && (
            <div className="flex justify-center gap-3 sm:gap-4 md:gap-5 mb-2 sm:mb-3">
              {defenders.map(threat => (
                <ThreatPlayerCard key={threat.id} threat={threat} />
              ))}
            </div>
          )}

          {/* Midfielders */}
          {midfielders.length > 0 && (
            <div className={cn('flex justify-center', pitchContent.gap, pitchContent.rowMargin)}>
              {midfielders.map(threat => (
                <ThreatPlayerCard key={threat.id} threat={threat} />
              ))}
            </div>
          )}

          {/* Forwards at bottom */}
          {forwards.length > 0 && (
            <div className={cn('flex justify-center', pitchContent.gap)}>
              {forwards.map(threat => (
                <ThreatPlayerCard key={threat.id} threat={threat} />
              ))}
            </div>
          )}
        </div>

        {/* Empty area for visual balance - same as TeamEventsPitch */}
        <div className="px-2 sm:px-4 pt-2 sm:pt-3 pb-2 sm:pb-4 bg-gradient-to-b from-transparent to-black/10" />
      </div>

      {/* Legend below pitch - same position as TeamEventsPitch */}
      <StatusLegend t={t} />
    </div>
  );
}

// Legacy props adapter for backward compatibility
interface LegacyThreatsTeamPitchProps {
  goalkeeper?: { name: string; clubId: number; points: number; eo: number; ranksLost: number; priceProgress: number; status?: string };
  goalkeepers?: Array<{ name: string; clubId: number; points: number; eo: number; ranksLost: number; priceProgress: number; status?: string }>;
  defenders: Array<{ name: string; clubId: number; points: number; eo: number; ranksLost: number; priceProgress: number; status?: string }>;
  midfielders: Array<{ name: string; clubId: number; points: number; eo: number; ranksLost: number; priceProgress: number; status?: string }>;
  forwards: Array<{ name: string; clubId: number; points: number; eo: number; ranksLost: number; priceProgress: number; status?: string }>;
}

export function LegacyThreatsTeamPitch(props: LegacyThreatsTeamPitchProps) {
  // Convert legacy format to UnifiedThreat format
  const convertPlayer = (p: { name: string; clubId: number; points: number; eo: number; ranksLost: number; status?: string }, position: 1|2|3|4): UnifiedThreat => ({
    id: `${p.name}-${p.clubId}`,
    name: p.name,
    clubId: p.clubId,
    position,
    points: p.points,
    myMul: 0,
    localEO: p.eo / 100,
    relativeEO: -p.eo, // Legacy EO is already the "against" percentage
    effectivePointsLost: (p.eo / 100) * p.points,
    ranksLost: p.ranksLost,
    status: (p.status as UnifiedThreat['status']) || 'played',
    isOwned: false,
    isAvailable: p.status !== 'not-playing',
  });
  
  const gks = props.goalkeepers?.map(p => convertPlayer(p, 1)) || 
    (props.goalkeeper?.name ? [convertPlayer(props.goalkeeper, 1)] : []);
  
  const threats: UnifiedThreat[] = [
    ...gks,
    ...props.defenders.map(p => convertPlayer(p, 2)),
    ...props.midfielders.map(p => convertPlayer(p, 3)),
    ...props.forwards.map(p => convertPlayer(p, 4)),
  ];
  
  return <ThreatsTeamPitch threats={threats} />;
}
