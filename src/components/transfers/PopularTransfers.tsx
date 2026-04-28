import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { ArrowRight } from 'lucide-react';
import { statusColors } from '@/components/common/PlayerShirtWithPoints';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';

interface TransferPlayer {
  id?: string;
  name: string;
  clubId: number;
  points?: number;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
  events?: import('@/types/fpl-data').PlayerEvents;
  impact?: import('@/types/fpl-data').PlayerImpact;
  priceProgress?: number;
}

interface PopularTransfer {
  percentage: number;
  playerIn: TransferPlayer;
  playerOut: TransferPlayer;
  immediateGain: number;
}

interface PopularTransfersProps {
  transfers: PopularTransfer[];
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

export function PopularTransfers({ transfers }: PopularTransfersProps) {
  const { t } = useLanguage();

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-2 sm:px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">🔥</span>
        <h3 className="font-display font-bold text-sm md:text-base">{t('section.popularTransfers')} (Top 10k)</h3>
      </div>

      <div className="divide-y divide-border">
        {transfers.length === 0 ? (
          <div className="px-2 sm:px-4 py-6 text-center text-sm text-muted-foreground">
            No popular transfer data for this gameweek yet.
          </div>
        ) : (
          <>
            {transfers.map((transfer, idx) => (
              <div key={idx} className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-4 py-2.5 hover:bg-muted/20">
            {/* #8: Divide percentage by 100 */}
            <span className="text-[10px] sm:text-xs font-medium text-primary w-10 sm:w-12 flex-shrink-0">{(transfer.percentage / 100).toFixed(2)}%</span>

            {/* Player Out (sold) - shown first */}
            <PlayerDetailsPopover
              name={transfer.playerOut.name}
              events={transfer.playerOut.events}
              impact={transfer.playerOut.impact}
              priceProgress={transfer.playerOut.priceProgress}
              subtitle={transfer.playerOut.points !== undefined ? `${transfer.playerOut.points} pts` : undefined}
            >
              <div className="flex items-center gap-1 sm:gap-1.5 flex-1 min-w-0 cursor-pointer">
                <img 
                  src={getShirtUrl(transfer.playerOut.clubId)} 
                  alt={transfer.playerOut.name}
                  className="h-4 w-4 sm:h-5 sm:w-5 object-contain flex-shrink-0"
                />
                <span className="text-[11px] sm:text-xs font-medium min-w-0 break-words line-clamp-2 leading-tight text-muted-foreground">{transfer.playerOut.name}</span>
                {transfer.playerOut.points !== undefined && (
                  <span className={cn(
                    "text-[10px] font-bold px-1 py-0.5 rounded flex-shrink-0",
                    statusColors[transfer.playerOut.status || 'played']
                  )}>
                    {transfer.playerOut.points}
                  </span>
                )}
              </div>
            </PlayerDetailsPopover>

            <ArrowRight className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-muted-foreground flex-shrink-0" />

            {/* Player In (bought) - shown second */}
            <PlayerDetailsPopover
              name={transfer.playerIn.name}
              events={transfer.playerIn.events}
              impact={transfer.playerIn.impact}
              priceProgress={transfer.playerIn.priceProgress}
              subtitle={transfer.playerIn.points !== undefined ? `${transfer.playerIn.points} pts` : undefined}
            >
              <div className="flex items-center gap-1 sm:gap-1.5 flex-1 min-w-0 cursor-pointer">
                <img 
                  src={getShirtUrl(transfer.playerIn.clubId)} 
                  alt={transfer.playerIn.name}
                  className="h-4 w-4 sm:h-5 sm:w-5 object-contain flex-shrink-0"
                />
                <span className="text-[11px] sm:text-xs font-medium min-w-0 break-words line-clamp-2 leading-tight">{transfer.playerIn.name}</span>
                {transfer.playerIn.points !== undefined && (
                  <span className={cn(
                    "text-[10px] font-bold px-1 py-0.5 rounded flex-shrink-0",
                    statusColors[transfer.playerIn.status || 'played']
                  )}>
                    {transfer.playerIn.points}
                  </span>
                )}
              </div>
            </PlayerDetailsPopover>

            {/* Immediate Gain */}
            <span className={cn(
              "font-bold text-[11px] sm:text-xs w-6 sm:w-8 text-right flex-shrink-0",
              transfer.immediateGain > 0 ? "text-emerald-600" : transfer.immediateGain < 0 ? "text-red-600" : "text-muted-foreground"
            )}>
              {transfer.immediateGain > 0 ? '+' : ''}{transfer.immediateGain}
            </span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
