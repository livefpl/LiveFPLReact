import { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { PlayerEvents, PlayerImpact } from '@/types/fpl-data';
import { useLanguage } from '@/contexts/LanguageContext';
import { MagnifyPopoverButton } from '@/contexts/PlayerMagnifyContext';
import { EventsTable } from './EventsTable';

/** When provided (e.g. from Games section), EO label reflects chosen sample instead of generic "Avg near you" */
export type EOSampleLabel = 'local' | 'top10k' | 'elite';

/** Raw explain row for popup (stat and "stat Game 2" separate). */
export type EventsBreakdownRow = { label: string; count: number; points: number };

interface PlayerDetailsPopoverProps {
  name: string;
  events?: PlayerEvents;
  /** When provided, popup shows these rows as-is (e.g. "Minutes", "Minutes Game 2" separate) */
  eventsBreakdown?: EventsBreakdownRow[];
  impact?: PlayerImpact;
  /** Price change progress from prediction.json, -100 to 100 */
  priceProgress?: number;
  /** Shown when no events/impact (e.g. points, impact %) */
  subtitle?: React.ReactNode;
  /** When in Games section: use sample-specific EO label (Avg in Elite / Top10k / near you) */
  eoSample?: EOSampleLabel;
  /** When false (e.g. sample is top10k/elite), hide ranks gained - only meaningful for "near you" sample */
  showRanksGained?: boolean;
  /** When provided, shows screenshot icon next to name on mobile to open magnify modal */
  renderMagnifyContent?: () => React.ReactNode;
  children: React.ReactNode;
}

export function PlayerDetailsPopover({ name, events, eventsBreakdown, impact, priceProgress, subtitle, eoSample, showRanksGained = true, renderMagnifyContent, children }: PlayerDetailsPopoverProps) {
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();
  const hasEvents = (events && Object.keys(events).length > 0) || (eventsBreakdown && eventsBreakdown.length > 0);
  const hasImpact = impact !== undefined;

  // Skip popover for placeholder/empty players
  if (!name) {
    return <>{children}</>;
  }

  const mulLabel = impact ? `${(impact.myMul * 100).toFixed(0)}%` : '';
  const localPct = impact ? (impact.localEO * 100).toFixed(1) : '';
  const edgeStr = impact
    ? (impact.relativeEO >= 0 ? `+${impact.relativeEO.toFixed(1)}%` : `${impact.relativeEO.toFixed(1)}%`)
    : '';
  const effStr = impact
    ? (impact.effectivePoints >= 0 ? `+${impact.effectivePoints.toFixed(1)}` : impact.effectivePoints.toFixed(1))
    : '';
  const absRanks = impact ? Math.abs(impact.ranksGained) : 0;
  const ranksFormatted = absRanks >= 1000 ? (absRanks / 1000).toFixed(1) + 'k' : String(absRanks);
  const ranksStr = impact
    ? (impact.ranksGained >= 0 ? `+${ranksFormatted}` : `-${ranksFormatted}`)
    : '';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {children}
      </PopoverTrigger>
      <PopoverContent className="w-52 sm:w-56 p-2.5 bg-card border border-border" align="start">
        <div className="flex items-center gap-1.5 mb-1.5">
          <p className="font-bold text-sm truncate min-w-0 flex-1">{name}</p>
          {renderMagnifyContent && (
            <MagnifyPopoverButton renderModalContent={renderMagnifyContent} />
          )}
        </div>
        {subtitle && !hasEvents && !hasImpact && (
          <p className="text-xs text-muted-foreground mb-2">{subtitle}</p>
        )}
        {hasEvents && (
          <div className="mb-2">
            <EventsTable events={events ?? {}} breakdown={eventsBreakdown} />
          </div>
        )}
        {hasImpact && (
          <div className={cn(
            "space-y-1 text-[11px]",
            hasEvents && "border-t border-border pt-2 mt-2"
          )}>
            <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
              <span className="text-muted-foreground">{t('impact.myMul')}</span>
              <span className="font-medium">{mulLabel}</span>
              <span className="text-muted-foreground">
                {eoSample === 'elite' ? t('impact.localEOElite') : eoSample === 'top10k' ? t('impact.localEOTop10k') : eoSample === 'local' ? t('impact.localEONear') : t('impact.localEO')}
              </span>
              <span className="font-medium">{localPct}%</span>
              <span className="text-muted-foreground">{t('impact.difference')}</span>
              <span className={cn(
                "font-medium",
                (impact?.relativeEO ?? 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
              )}>{edgeStr}</span>
              <span className="text-muted-foreground">{t('impact.effectivePts')}</span>
              <span className={cn(
                "font-medium",
                (impact?.effectivePoints ?? 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
              )}>{effStr} pts</span>
              {showRanksGained && (
                <>
                  <span className="text-muted-foreground">{t('impact.ranksGained')}</span>
                  <span className={cn(
                    "font-medium",
                    (impact?.ranksGained ?? 0) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                  )}>{ranksStr}</span>
                </>
              )}
            </div>
          </div>
        )}
        {typeof priceProgress === 'number' && (
          <div className={cn(
            "space-y-1 text-[11px]",
            (hasEvents || hasImpact) && "border-t border-border pt-2 mt-2"
          )}>
            <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
              <span className="text-muted-foreground">{t('gains.priceProgressHeader')}</span>
              <span className={cn(
                "font-medium",
                priceProgress > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
              )}>
                {Math.abs(priceProgress).toFixed(1)}% {priceProgress > 0 ? '⬆' : '⬇'}
              </span>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
