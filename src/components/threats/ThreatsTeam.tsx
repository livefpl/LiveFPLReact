import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { TrendingDown } from 'lucide-react';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';

interface ThreatPlayer {
  name: string;
  clubId: number;
  points: number;
  eo: number;
  ranksLost: number;
  priceProgress?: number; // undefined = no prediction data
  emoji?: string;
}

interface ThreatsTeamProps {
  goalkeeper: ThreatPlayer;
  defenders: ThreatPlayer[];
  midfielders: ThreatPlayer[];
  forwards: ThreatPlayer[];
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

function ThreatRow({ player }: { player: ThreatPlayer }) {
  const subtitle = `${player.points} pts · EO ${player.eo.toFixed(1)}% · ${player.ranksLost.toLocaleString()} ranks lost`;
  return (
    <PlayerDetailsPopover name={player.name} subtitle={subtitle} priceProgress={player.priceProgress}>
    <div className="flex items-center gap-2 p-2 bg-muted/20 rounded-lg cursor-pointer">
      <img 
        src={getShirtUrl(player.clubId)} 
        alt={player.name}
        className="h-7 w-7 object-contain"
      />
      <div className="flex-1 min-w-0">
        <span className="text-xs font-medium block truncate">
          {player.emoji && <span className="mr-1">{player.emoji}</span>}
          {player.name}
        </span>
        <span className="text-[10px] text-muted-foreground">EO: {player.eo.toFixed(2)}%</span>
      </div>
      <div className="text-right">
        <span className="font-bold text-sm">{player.points}</span>
        <div className="flex items-center gap-0.5 text-[10px] text-red-600">
          <TrendingDown className="h-2.5 w-2.5" />
          {player.ranksLost.toLocaleString()}
        </div>
      </div>
      <div className="w-12">
        {typeof player.priceProgress === 'number' ? (
          <>
            <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
              <div 
                className={cn(
                  "h-full rounded-full",
                  player.priceProgress! > 0 ? "bg-emerald-500" : "bg-red-500"
                )}
                style={{ width: `${Math.min(100, Math.abs(player.priceProgress!))}%` }}
              />
            </div>
            <span className={cn(
              "text-[9px]",
              player.priceProgress! > 0 ? "text-emerald-600" : "text-red-600"
            )}>
              {Math.abs(player.priceProgress!).toFixed(0)}%
            </span>
          </>
        ) : (
          <span className="text-[9px] text-muted-foreground">—</span>
        )}
      </div>
    </div>
    </PlayerDetailsPopover>
  );
}

export function ThreatsTeam({ goalkeeper, defenders, midfielders, forwards }: ThreatsTeamProps) {
  const { t } = useLanguage();

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">👻</span>
        <h3 className="font-display font-bold">Team of Threats Around Your Rank</h3>
      </div>

      <p className="px-4 py-2 text-xs text-muted-foreground border-b border-border">
        Players you don't own causing you to lose ranks
      </p>

      <div className="p-4 space-y-4">
        {/* Formation layout */}
        <div className="space-y-2">
          {/* GK */}
          <div className="flex justify-center">
            <div className="w-32">
              <ThreatRow player={goalkeeper} />
            </div>
          </div>
          
          {/* Defenders */}
          <div className="flex justify-center gap-1.5 flex-wrap">
            {defenders.map((p, i) => (
              <div key={i} className="w-28">
                <ThreatRow player={p} />
              </div>
            ))}
          </div>

          {/* Midfielders */}
          <div className="flex justify-center gap-1.5 flex-wrap">
            {midfielders.map((p, i) => (
              <div key={i} className="w-28">
                <ThreatRow player={p} />
              </div>
            ))}
          </div>

          {/* Forwards */}
          <div className="flex justify-center gap-1.5 flex-wrap">
            {forwards.map((p, i) => (
              <div key={i} className="w-28">
                <ThreatRow player={p} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
