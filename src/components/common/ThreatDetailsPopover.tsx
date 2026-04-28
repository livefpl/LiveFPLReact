import { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { UnifiedThreat } from '@/types/fpl-data';
import { useLanguage } from '@/contexts/LanguageContext';
import { MagnifyPopoverButton } from '@/contexts/PlayerMagnifyContext';
import { EventsTable } from './EventsTable';

interface ThreatDetailsPopoverProps {
  threat: UnifiedThreat;
  /** When provided, shows screenshot icon next to name on mobile to open magnify modal */
  renderMagnifyContent?: () => React.ReactNode;
  children: React.ReactNode;
}

export function ThreatDetailsPopover({ threat, renderMagnifyContent, children }: ThreatDetailsPopoverProps) {
  const [open, setOpen] = useState(false);
  const { t } = useLanguage();
  const hasEvents = (threat.events && Object.keys(threat.events).length > 0) || (threat.eventsBreakdown && threat.eventsBreakdown.length > 0);

  const ranksFormatted = threat.ranksLost >= 1000 
    ? `${(threat.ranksLost / 1000).toFixed(1)}k` 
    : String(threat.ranksLost);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {children}
      </PopoverTrigger>
      <PopoverContent className="w-52 sm:w-56 p-2.5 bg-card border border-border" align="start">
        <div className="flex items-center gap-1.5 mb-1.5">
          <p className="font-bold text-sm truncate min-w-0 flex-1">{threat.name}</p>
          {renderMagnifyContent && (
            <MagnifyPopoverButton renderModalContent={renderMagnifyContent} />
          )}
        </div>
        {threat.isOwned && (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground mb-2 inline-block">
            {threat.myMul === 0 ? 'In your bench' : 'Owned'}
          </span>
        )}
        {hasEvents && (
          <div className="mb-2">
            <EventsTable events={threat.events ?? {}} breakdown={threat.eventsBreakdown} />
          </div>
        )}
        <div className={cn(
          "space-y-1 text-[11px]",
          hasEvents && "border-t border-border pt-2"
        )}>
          <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
            <span className="text-muted-foreground">{t('threat.eoAdvantage')}</span>
            <span className="font-medium text-destructive">{threat.relativeEO.toFixed(1)}%</span>
            <span className="text-muted-foreground">{t('threat.ptsLost')}</span>
            <span className="font-medium text-destructive">{threat.effectivePointsLost.toFixed(1)}</span>
            <span className="text-muted-foreground">{t('threat.ranksLost')}</span>
            <span className="font-medium text-destructive">~{ranksFormatted}</span>
            {typeof threat.priceProgress === 'number' && (
              <>
                <span className="text-muted-foreground">{t('gains.priceProgressHeader')}</span>
                <span className={cn(
                  "font-medium",
                  threat.priceProgress > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                )}>
                  {Math.abs(threat.priceProgress).toFixed(1)}% {threat.priceProgress > 0 ? '⬆' : '⬇'}
                </span>
              </>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
