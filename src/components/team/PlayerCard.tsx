import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { Player, PlayerEvents, PlayerOwnership, PlayerImpact } from '@/types/fpl-data';
import { useEOPreference } from '@/contexts/EOPreferenceContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { MagnifyPopoverButton } from '@/contexts/PlayerMagnifyContext';
import { statusColors } from '@/components/common/PlayerShirtWithPoints';
import { pitchCard } from '@/lib/pitch-sizes';
import { EventsTable } from '@/components/common/EventsTable';

// Re-export types for backward compatibility
export type { Player, PlayerEvents };

/** Raw explain rows for popup (e.g. "minutes" / "minutes Game 2" separate). When provided, used instead of player.eventsBreakdown. */
export type EventsBreakdownRow = { label: string; count: number; points: number };

interface PlayerCardProps {
  player: Player;
  size?: 'sm' | 'md' | 'lg';
  showOwnership?: boolean;
  hideEmoji?: boolean;
  activeChip?: string;  // When '3xc' and captain, show TC instead of C
  /** Override for popup events table (e.g. from flaskDCT.explaind) so Game 1/2 stay split */
  eventsBreakdown?: EventsBreakdownRow[];
  /** When provided, shows screenshot icon next to name in popover on mobile to open magnify modal */
  renderMagnifyContent?: () => ReactNode;
  onClick?: () => void;
}

// Club shirt URLs - using the original LiveFPL shirt images
const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

// Get EO value with backward compat (old data had elite/overall)
function getEO(own: PlayerOwnership, key: 'top10k' | 'local' | 'elite'): number {
  const v = own[key];
  if (typeof v === 'number') return v;
  if (key === 'top10k' && typeof own.elite === 'number') return own.elite;
  if (key === 'local' && typeof own.overall === 'number') return own.overall;
  return 0;
}

function ImpactSection({ impact }: { impact: PlayerImpact }) {
  const { t } = useLanguage();
  const mulLabel = `${(impact.myMul * 100).toFixed(0)}%`;
  const localPct = (impact.localEO * 100).toFixed(1);
  const edgeStr = impact.relativeEO >= 0 ? `+${impact.relativeEO.toFixed(1)}%` : `${impact.relativeEO.toFixed(1)}%`;
  const effStr = impact.effectivePoints >= 0 ? `+${impact.effectivePoints.toFixed(1)}` : impact.effectivePoints.toFixed(1);
  const absRanks = Math.abs(impact.ranksGained);
  const ranksFormatted = absRanks >= 1000 ? (absRanks / 1000).toFixed(1) + 'k' : String(absRanks);
  const ranksStr = impact.ranksGained >= 0 ? `+${ranksFormatted}` : `-${ranksFormatted}`;

  return (
    <div className="space-y-1 text-[11px] border-t border-border pt-2 mt-2">
      <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
        <span className="text-muted-foreground">{t('impact.myMul')}</span>
        <span className="font-medium">{mulLabel}</span>
        <span className="text-muted-foreground">{t('impact.localEO')}</span>
        <span className="font-medium">{localPct}%</span>
        <span className="text-muted-foreground">{t('impact.difference')}</span>
        <span className={cn("font-medium", impact.relativeEO >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{edgeStr}</span>
        <span className="text-muted-foreground">{t('impact.effectivePts')}</span>
        <span className={cn("font-medium", impact.effectivePoints >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{effStr} pts</span>
        <span className="text-muted-foreground">{t('impact.ranksGained')}</span>
        <span className={cn("font-medium", impact.ranksGained >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{ranksStr}</span>
      </div>
    </div>
  );
}

export function PlayerCard({ player, size = 'md', showOwnership = true, hideEmoji = false, activeChip, eventsBreakdown: eventsBreakdownOverride, renderMagnifyContent, onClick }: PlayerCardProps) {
  const [open, setOpen] = useState(false);
  const { eoDisplay } = useEOPreference();
  const { t } = useLanguage();
  
  const sizeClasses = {
    sm: { wrapper: 'w-14', shirt: 'h-9', text: 'text-[9px] leading-tight', points: 'text-[9px] py-px leading-tight', eo: 'text-[8px] leading-tight', emoji: 'text-[10px] top-3 right-0.5', badge: 'top-3 left-0.5 w-4 h-4 text-[8px]' },
    md: { wrapper: pitchCard.wrapper, shirt: pitchCard.shirt, text: pitchCard.name, points: `${pitchCard.points} py-px`, eo: pitchCard.subtext, emoji: pitchCard.emoji, badge: pitchCard.badge },
    lg: { wrapper: 'w-20 md:w-24', shirt: 'h-12 md:h-14', text: 'text-xs md:text-sm leading-tight', points: 'text-xs md:text-sm py-px leading-tight', eo: 'text-[10px] md:text-xs leading-tight', emoji: 'text-sm top-5 right-0.5', badge: 'top-5 left-0.5 w-5 h-5 text-[9px] sm:text-xs' },
  };

  const s = sizeClasses[size];

  const cardContent = (
    <div 
      className={cn("player-card relative cursor-pointer", s.wrapper)}
      onClick={onClick}
    >
      {/* Emoji indicator - inside card, lower, closer to content */}
      {!hideEmoji && player.emoji && (
        <span className={cn("absolute z-10", s.emoji)}>{player.emoji}</span>
      )}
      
      {/* Captain/Vice badge - TC when Triple Captain chip active */}
      {(player.isCaptain || player.isViceCaptain) && (
        <span className={cn(
          "absolute flex items-center justify-center font-bold rounded-full z-10",
          "bg-foreground text-background dark:bg-slate-700 dark:text-slate-200",
          activeChip === '3xc' && player.isCaptain
            ? "top-4 left-0.5 min-w-[1.4rem] min-h-5 text-[8px] sm:min-w-[1.5rem] sm:min-h-5 sm:text-[9px]"
            : s.badge
        )}>
          {activeChip === '3xc' && player.isCaptain ? 'TC' : player.isCaptain ? 'C' : 'V'}
        </span>
      )}

      {/* Shirt */}
      <img 
        src={getShirtUrl(player.clubId)} 
        alt={player.name}
        crossOrigin="anonymous"
        className={cn("object-contain drop-shadow-md", s.shirt)}
      />

      {/* Name */}
      <div className={cn(
        "w-full px-1 py-px text-center truncate font-medium rounded-t-md leading-tight",
        "bg-foreground text-background dark:bg-black dark:text-white",
        s.text
      )}>
        {player.name}
      </div>

      {/* Points - use match status colors; fallback 'bench' to 'played' to avoid dark color */}
      <div className={cn(
        "w-full text-center font-bold leading-tight",
        statusColors[player.status === 'bench' ? 'played' : (player.status || 'played')],
        s.points,
        eoDisplay === 'none' && "rounded-b-md"
      )}>
        {player.points}
      </div>

      {/* Ownership bars - EO based on user preference */}
      {showOwnership && player.ownership && eoDisplay !== 'none' && (() => {
        const own = player.ownership;
        const fmt = (n: number) => n.toFixed(1);
        if (eoDisplay === 'top10k+near') {
          return (
            <div className={cn("flex w-full rounded-b-sm overflow-hidden leading-none", s.eo)}>
              <div className="flex-1 bg-white dark:bg-[#111827] text-center py-0.5 sm:py-px text-black dark:text-white font-medium">
                {fmt(getEO(own, 'top10k'))}%
              </div>
              <div className="flex-1 bg-[#90EE90] dark:bg-[#243B5A] text-center py-0.5 sm:py-px text-black dark:text-white font-medium">
                {fmt(getEO(own, 'local'))}%
              </div>
            </div>
          );
        }
        if (eoDisplay === 'top10k') {
          return (
            <div className={cn("flex w-full rounded-b-sm overflow-hidden leading-none", s.eo)}>
              <div className="flex-1 bg-white dark:bg-[#111827] text-center py-0.5 sm:py-px text-black dark:text-white font-medium">
                Top10k {fmt(getEO(own, 'top10k'))}%
              </div>
            </div>
          );
        }
        if (eoDisplay === 'near') {
          return (
            <div className={cn("flex w-full rounded-b-sm overflow-hidden leading-none", s.eo)}>
              <div className="flex-1 bg-[#90EE90] dark:bg-[#243B5A] text-center py-0.5 sm:py-px text-black dark:text-white font-medium">
                Near U {fmt(getEO(own, 'local'))}%
              </div>
            </div>
          );
        }
        if (eoDisplay === 'elite') {
          return (
            <div className={cn("flex w-full rounded-b-sm overflow-hidden leading-none", s.eo)}>
              <div className="flex-1 bg-amber-200 dark:bg-amber-700 text-center py-0.5 sm:py-px text-amber-800 dark:text-amber-100 font-medium">
                Elite {fmt(getEO(own, 'elite'))}%
              </div>
            </div>
          );
        }
        return null;
      })()}
    </div>
  );

  // Popover: show events (use breakdown when present so "minutes" / "minutes Game 2" stay split)
  const breakdown = (eventsBreakdownOverride && eventsBreakdownOverride.length > 0) ? eventsBreakdownOverride : player.eventsBreakdown;
  const hasEvents = (player.events && Object.keys(player.events).length > 0) || (breakdown && breakdown.length > 0);
  const hasImpact = player.impact !== undefined;

  if (hasEvents || hasImpact) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          {cardContent}
        </PopoverTrigger>
        <PopoverContent className="w-52 sm:w-56 p-2.5 bg-card border border-border">
          <div className="flex items-center gap-1.5 mb-1.5">
            <p className="font-bold text-sm truncate min-w-0 flex-1">{player.name}</p>
            {renderMagnifyContent && (
              <MagnifyPopoverButton renderModalContent={renderMagnifyContent} />
            )}
          </div>
          {hasEvents && <EventsTable events={player.events ?? {}} breakdown={breakdown} />}
          {hasImpact && <ImpactSection impact={player.impact!} />}
          {typeof player.priceProgress === 'number' && (
            <div className="space-y-1 text-[11px] border-t border-border pt-2 mt-2">
              <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
                <span className="text-muted-foreground">{t('gains.priceProgressHeader')}</span>
                <span className={cn(
                  "font-medium",
                  player.priceProgress > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                )}>
                  {Math.abs(player.priceProgress).toFixed(1)}% {player.priceProgress > 0 ? '⬆' : '⬇'}
                </span>
              </div>
            </div>
          )}
        </PopoverContent>
      </Popover>
    );
  }

  return cardContent;
}
