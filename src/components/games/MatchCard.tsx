import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

export interface Match {
  id: string;
  homeTeam: { name: string; clubId: number; score: number };
  awayTeam: { name: string; clubId: number; score: number };
  status: 'live' | 'done' | 'upcoming';
  minute?: number;
  scorers?: { home: string[]; away: string[] };
  assists?: { home: string[]; away: string[] };
  bpsHome?: { name: string; points: number; bonus: number; position?: number }[];
  bpsAway?: { name: string; points: number; bonus: number; position?: number }[];
  defconHome?: { name: string; rating: string; position?: number }[];
  defconAway?: { name: string; rating: string; position?: number }[];
}

interface MatchCardProps {
  match: Match;
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

// #9: Calculate bonus based on BPS ranking with tiebreaker rules
// FPL bonus rules: Top BPS gets +3, 2nd gets +2, 3rd gets +1
// Tiebreaker: If tied, both get the same bonus and next position is skipped
function calculateBonus(allPlayers: { name: string; points: number; bonus: number }[]): Map<string, number> {
  const bonusMap = new Map<string, number>();
  if (!allPlayers || allPlayers.length === 0) return bonusMap;
  
  // Sort by BPS points descending
  const sorted = [...allPlayers].sort((a, b) => b.points - a.points);
  
  let bonusRemaining = [3, 2, 1];
  let currentRank = 0;
  let i = 0;
  
  while (i < sorted.length && currentRank < 3) {
    const currentPoints = sorted[i].points;
    // Find all players tied at this points level
    const tied = sorted.filter(p => p.points === currentPoints);
    
    if (tied.length > 0) {
      const bonusValue = bonusRemaining[currentRank] || 0;
      tied.forEach(p => bonusMap.set(p.name, bonusValue));
      // Skip ahead by number of tied players
      i += tied.length;
      currentRank += tied.length;
    } else {
      i++;
      currentRank++;
    }
  }
  
  return bonusMap;
}

function BPSRow({ name, points, calculatedBonus }: { name: string; points: number; calculatedBonus: number }) {
  const maxPoints = 40;
  const percentage = Math.min((points / maxPoints) * 100, 100);
  
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="flex-1 truncate font-medium">
        {name}
        {/* #9: Show +3/+2/+1 for bonus based on BPS ranking */}
        {calculatedBonus > 0 && (
          <span className="ml-1.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 rounded-full text-[10px] font-bold">
            +{calculatedBonus}
          </span>
        )}
      </span>
      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
        <div 
          className={cn(
            "h-full rounded-full transition-all",
            calculatedBonus > 0 ? "bg-emerald-500" : "bg-primary/60"
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="w-6 text-right font-bold tabular-nums">{points}</span>
    </div>
  );
}

// #9: Defcon targets: Defenders need 10, others need 12
function DefconRow({ name, rating, position }: { name: string; rating: string; position?: number }) {
  // Parse rating - just the current value (e.g., "11")
  const current = parseInt(rating) || 0;
  // Target: Defenders (position 2) need 10, others need 12
  const target = position === 2 ? 10 : 12;
  const percentage = Math.min((current / target) * 100, 100);
  const passed = current >= target; // Binary: met target = +2, otherwise nothing
  
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="flex-1 truncate font-medium">
        {name}
        {passed && (
          <span className="ml-1.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 rounded-full text-[10px] font-bold">
            +2
          </span>
        )}
      </span>
      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
        <div 
          className={cn(
            "h-full rounded-full transition-all",
            passed ? "bg-emerald-500" : "bg-slate-400"
          )}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {/* #9: Show current/target as progress */}
      <span className="w-10 text-right font-bold tabular-nums text-muted-foreground">{current}/{target}</span>
    </div>
  );
}

export function MatchCard({ match }: MatchCardProps) {
  const { t } = useLanguage();
  
  const statusBadge = {
    live: { text: t('status.live'), class: 'status-playing animate-pulse-soft' },
    done: { text: t('status.done'), class: 'bg-muted text-muted-foreground' },
    upcoming: { text: t('status.upcoming'), class: 'bg-primary/20 text-primary' },
  };

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Status bar */}
      <div className="flex items-center justify-center py-1.5 bg-muted/50">
        <span className={cn(
          "px-2.5 py-0.5 rounded-full text-xs font-semibold",
          statusBadge[match.status].class
        )}>
          {match.status === 'live' && match.minute ? `${match.minute}'` : statusBadge[match.status].text}
        </span>
      </div>
      
      {/* Teams and score */}
      <div className="flex items-center justify-between px-4 py-4">
        {/* Home */}
        <div className="flex-1 flex flex-col items-center text-center">
          <img 
            src={getShirtUrl(match.homeTeam.clubId)} 
            alt={match.homeTeam.name}
            className="h-14 md:h-20 w-auto object-contain drop-shadow-lg"
          />
          <span className="mt-2 text-xs md:text-sm font-medium">{match.homeTeam.name}</span>
        </div>
        
        {/* Score */}
        <div className="flex-shrink-0 px-4">
          <div className="flex items-center gap-3 text-3xl md:text-4xl font-display font-bold">
            <span>{match.homeTeam.score}</span>
            <span className="text-muted-foreground text-xl">-</span>
            <span>{match.awayTeam.score}</span>
          </div>
        </div>
        
        {/* Away */}
        <div className="flex-1 flex flex-col items-center text-center">
          <img 
            src={getShirtUrl(match.awayTeam.clubId)} 
            alt={match.awayTeam.name}
            className="h-14 md:h-20 w-auto object-contain drop-shadow-lg"
          />
          <span className="mt-2 text-xs md:text-sm font-medium">{match.awayTeam.name}</span>
        </div>
      </div>

      {/* Scorers */}
      {(match.scorers?.home.length || match.scorers?.away.length) && (
        <div className="flex gap-2 px-4 pb-3 text-xs text-muted-foreground">
          <div className="flex-1 text-center">
            {match.scorers?.home.map((s, i) => <span key={i} className="block">⚽ {s}</span>)}
          </div>
          <div className="flex-1 text-center">
            {match.scorers?.away.map((s, i) => <span key={i} className="block">⚽ {s}</span>)}
          </div>
        </div>
      )}

      {/* BPS Race - Always visible */}
      {(() => {
        // #9: Calculate bonus for all players in this match
        const allBps = [...(match.bpsHome || []), ...(match.bpsAway || [])];
        const bonusMap = calculateBonus(allBps);
        
        return (
          <div className="border-t border-border">
            <div className="px-3 py-2 bg-muted/30">
              <span className="text-xs font-semibold text-muted-foreground uppercase">{t('section.bpsRace')}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 p-3">
              <div className="space-y-1.5">
                <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.home')}</span>
                {match.bpsHome?.slice(0, 4).map((p, i) => (
                  <BPSRow key={i} name={p.name} points={p.points} calculatedBonus={bonusMap.get(p.name) || 0} />
                ))}
              </div>
              <div className="space-y-1.5">
                <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.away')}</span>
                {match.bpsAway?.slice(0, 4).map((p, i) => (
                  <BPSRow key={i} name={p.name} points={p.points} calculatedBonus={bonusMap.get(p.name) || 0} />
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* DEFCON - Always visible */}
      <div className="border-t border-border">
        <div className="px-3 py-2 bg-muted/30">
          <span className="text-xs font-semibold text-muted-foreground uppercase">{t('section.defcon')}</span>
        </div>
        <div className="grid grid-cols-2 gap-4 p-3">
          <div className="space-y-1.5">
            <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.home')}</span>
            {match.defconHome?.slice(0, 4).map((p, i) => (
              <DefconRow key={i} name={p.name} rating={p.rating} position={p.position} />
            )) || <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>}
          </div>
          <div className="space-y-1.5">
            <span className="text-[10px] font-medium text-muted-foreground uppercase">{t('misc.away')}</span>
            {match.defconAway?.slice(0, 4).map((p, i) => (
              <DefconRow key={i} name={p.name} rating={p.rating} position={p.position} />
            )) || <span className="text-xs text-muted-foreground">{t('misc.noData')}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
