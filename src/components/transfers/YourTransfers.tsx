import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { ArrowRight } from 'lucide-react';
import type { Transfer, TransferPlayer } from '@/types/fpl-data';
import { statusColors } from '@/components/common/PlayerShirtWithPoints';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';

// Re-export types
export type { Transfer, TransferPlayer };

interface YourTransfersProps {
  transfers: Transfer[];
  totalGain: number;
  transferCost: number;
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

export function YourTransfers({ transfers, totalGain, transferCost }: YourTransfersProps) {
  const { t } = useLanguage();
  
  // #7: Skip the first transfer (it's a placeholder/unused)
  const displayTransfers = transfers.slice(1);
  
  // Recalculate total based on displayed transfers
  const displayTotalGain = displayTransfers.reduce((sum, t) => sum + t.immediateGain, 0);

  if (displayTransfers.length === 0) {
    return null;
  }

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-2 sm:px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">🔄</span>
        <h3 className="font-display font-bold text-sm md:text-base">{t('section.yourTransfers')}</h3>
      </div>

      <div className="divide-y divide-border">
        {/* Table header row */}
        <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2 text-xs font-medium text-muted-foreground border-b border-border">
          <span className="w-5" aria-hidden />
          <span className="flex-1 min-w-0">{/* Out */}</span>
          <span className="w-4 flex-shrink-0" aria-hidden />
          <span className="flex-1 min-w-0">{/* In */}</span>
          <span className="min-w-[4.5rem] sm:min-w-[5rem] text-right flex-shrink-0 whitespace-nowrap">{t('transfers.immediateGain')}</span>
        </div>
        {displayTransfers.map((transfer, idx) => (
          <div key={idx} className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 sm:py-3">
            <span className="text-xs text-muted-foreground w-5 flex-shrink-0">{idx + 1}</span>

            {/* Player Out (sold) - shown first */}
            <PlayerDetailsPopover
              name={transfer.playerOut.name}
              events={transfer.playerOut.events}
              impact={transfer.playerOut.impact}
              priceProgress={transfer.playerOut.priceProgress}
              subtitle={transfer.playerOut.points !== undefined ? `${transfer.playerOut.points} pts` : undefined}
            >
              <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 cursor-pointer">
                <img 
                  src={getShirtUrl(transfer.playerOut.clubId)} 
                  alt={transfer.playerOut.name}
                  className="h-5 w-5 sm:h-6 sm:w-6 object-contain flex-shrink-0"
                />
                <span className="text-xs sm:text-sm font-medium text-red-600 dark:text-red-400 min-w-0 break-words line-clamp-2 leading-tight">
                  {transfer.playerOut.name}
                </span>
                {transfer.playerOut.points !== undefined && (
                  <span className={cn(
                    "flex-shrink-0 text-[10px] sm:text-xs font-bold px-1 sm:px-1.5 py-0.5 rounded",
                    statusColors[transfer.playerOut.status || 'played']
                  )}>
                    {transfer.playerOut.points}
                  </span>
                )}
              </div>
            </PlayerDetailsPopover>

            <ArrowRight className="h-3 w-3 sm:h-4 sm:w-4 text-muted-foreground flex-shrink-0" />

            {/* Player In (bought) - shown second */}
            <PlayerDetailsPopover
              name={transfer.playerIn.name}
              events={transfer.playerIn.events}
              impact={transfer.playerIn.impact}
              priceProgress={transfer.playerIn.priceProgress}
              subtitle={transfer.playerIn.points !== undefined ? `${transfer.playerIn.points} pts` : undefined}
            >
              <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 cursor-pointer">
                <img 
                  src={getShirtUrl(transfer.playerIn.clubId)} 
                  alt={transfer.playerIn.name}
                  className="h-5 w-5 sm:h-6 sm:w-6 object-contain flex-shrink-0"
                />
                <span className="text-xs sm:text-sm font-medium text-emerald-600 dark:text-emerald-400 min-w-0 break-words line-clamp-2 leading-tight">
                  {transfer.playerIn.name}
                </span>
                {transfer.playerIn.points !== undefined && (
                  <span className={cn(
                    "flex-shrink-0 text-[10px] sm:text-xs font-bold px-1 sm:px-1.5 py-0.5 rounded",
                    statusColors[transfer.playerIn.status || 'played']
                  )}>
                    {transfer.playerIn.points}
                  </span>
                )}
              </div>
            </PlayerDetailsPopover>

            {/* Immediate Gain */}
            <span className={cn(
              "font-bold text-xs sm:text-sm w-8 sm:w-12 text-right flex-shrink-0",
              transfer.immediateGain > 0 ? "text-emerald-600" : transfer.immediateGain < 0 ? "text-red-600" : "text-muted-foreground"
            )}>
              {transfer.immediateGain > 0 ? '+' : ''}{transfer.immediateGain}
            </span>
          </div>
        ))}
      </div>

      {/* Total - #7: Hit in brackets should have a negative */}
      <div className="flex items-center justify-between px-2 sm:px-4 py-3 bg-muted/30 border-t border-border">
        <span className="font-medium">Total</span>
        <span className={cn(
          "font-bold",
          displayTotalGain - transferCost >= 0 ? "text-emerald-600" : "text-red-600"
        )}>
          {displayTotalGain}({transferCost > 0 ? `-${transferCost}` : '0'}) = {displayTotalGain - transferCost}
        </span>
      </div>
    </div>
  );
}
