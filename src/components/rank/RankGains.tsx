import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { TrendingUp } from 'lucide-react';
import type { RankGainsPlayer } from '@/types/fpl-data';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';

interface RankGainsProps {
  players: RankGainsPlayer[];
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

export function RankGains({ players }: RankGainsProps) {
  const { t } = useLanguage();

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">📈</span>
        <h3 className="font-display font-bold">{t('section.rankGains')}</h3>
      </div>

      <p className="px-4 py-2 text-xs text-muted-foreground border-b border-border">
        Here you can see the green arrows you get from your players and how close they are to a price rise/fall.{' '}
        <a href="https://www.livefpl.net/prices" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">
          {t('gains.pricePredictorLink')} →
        </a>
      </p>

      <div className="divide-y divide-border">
        {/* Header row */}
        <div className="flex items-center gap-3 px-4 py-2 text-xs font-medium text-muted-foreground border-b border-border/50">
          <div className="h-8 w-8" aria-hidden />
          <div className="flex-1 min-w-0">{/* Player */}</div>
          <div className="text-right">{/* Pts / Ranks */}</div>
          <div className="min-w-[130px] text-right">{t('gains.priceProgressHeader')}</div>
        </div>
        {players.map((player, idx) => (
          <div key={idx} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors">
            <div className="flex-1 min-w-0">
              <PlayerDetailsPopover
                name={player.name}
                events={player.events}
                eventsBreakdown={player.eventsBreakdown}
                impact={player.impact}
                priceProgress={player.priceProgress}
                subtitle={!player.events && !player.impact ? `${player.points} pts · +${player.totalRanks.toLocaleString()} ranks` : undefined}
              >
                <div className="flex items-center gap-3 cursor-pointer min-w-0">
                  <img 
                    src={getShirtUrl(player.clubId)} 
                    alt={player.name}
                    className="h-8 w-8 object-contain flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      {player.emoji && <span>{player.emoji}</span>}
                      <span className="font-medium text-sm">{player.name}</span>
                    </div>
                    <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                      {t('gains.eachPt')}: {player.ranksPerPoint.toLocaleString()}
                      <img src="https://livefpl.us/figures/up.png" alt="" className="h-2.5 w-2.5" />
                    </span>
                  </div>
                </div>
              </PlayerDetailsPopover>
            </div>

            <div className="text-right flex-shrink-0">
              <span className="font-bold text-sm">{player.points}</span>
              <div className="flex items-center gap-1 text-xs">
                <TrendingUp className="h-3 w-3 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">{player.totalRanks.toLocaleString()}</span>
              </div>
            </div>

            {/* Price Progress */}
            <div className="min-w-[130px] flex flex-col items-end">
              {typeof player.priceProgress === 'number' ? (
                <>
                  <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                    <div 
                      className={cn(
                        "h-full rounded-full",
                        player.priceProgress! > 0 ? "bg-emerald-500" : "bg-red-500"
                      )}
                      style={{ width: `${Math.min(100, Math.abs(player.priceProgress!))}%` }}
                    />
                  </div>
                  <span className={cn(
                    "text-[10px] mt-0.5",
                    player.priceProgress! > 0 ? "text-emerald-600" : "text-red-600"
                  )}>
                    {Math.abs(player.priceProgress!).toFixed(1)}% {player.priceProgress! > 0 ? '⬆' : '⬇'}
                  </span>
                </>
              ) : (
                <span className="text-[10px] text-muted-foreground">—</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
