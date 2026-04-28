import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { ChevronUp, ChevronDown, ArrowUpDown } from 'lucide-react';
import type { DifferentialPlayer } from '@/types/fpl-data';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';

// Re-export for convenience
export type { DifferentialPlayer };

interface DifferentialsListProps {
  title: string;
  icon: string;
  players: DifferentialPlayer[];
  type: 'differential' | 'threat';
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

// Status colors matching legacy rank.html
const getStatusClasses = (status?: string) => {
  switch (status) {
    case 'played': return 'bg-slate-200 dark:bg-slate-600 text-slate-800 dark:text-slate-100';
    case 'playing': return 'status-playing';
    case 'to-play': return 'bg-emerald-500 dark:bg-emerald-600 text-white';
    case 'not-playing': return 'bg-red-500 dark:bg-red-600 text-white';
    default: return 'bg-slate-200 dark:bg-slate-600 text-slate-800 dark:text-slate-100';
  }
};

type SortKey = 'name' | 'points' | 'impact';
type SortDir = 'asc' | 'desc';

export function DifferentialsList({ title, icon, players, type }: DifferentialsListProps) {
  const { t } = useLanguage();
  const [sortKey, setSortKey] = useState<SortKey>('impact');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  
  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };
  
  const sortedPlayers = [...players].sort((a, b) => {
    const mult = sortDir === 'asc' ? 1 : -1;
    if (sortKey === 'name') return mult * a.name.localeCompare(b.name);
    if (sortKey === 'points') return mult * (a.points - b.points);
    return mult * (a.impact - b.impact);
  });
  
  const SortHeader = ({ label, keyName }: { label: string; keyName: SortKey }) => (
    <button 
      onClick={() => handleSort(keyName)}
      className={cn(
        "flex items-center gap-0.5 text-xs font-medium hover:text-foreground transition-colors",
        sortKey === keyName ? "text-foreground" : "text-muted-foreground"
      )}
    >
      {label}
      <ArrowUpDown className="h-3 w-3" />
    </button>
  );
  
  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">{icon}</span>
        <h3 className="font-display font-bold">{title}</h3>
      </div>
      
      {/* Table Header */}
      <div className="flex items-center gap-3 px-4 py-2 bg-muted/30 border-b border-border text-xs">
        <span className="w-8"></span>
        <span className="flex-1"><SortHeader label="Player" keyName="name" /></span>
        <span className="w-12 text-center"><SortHeader label="Pts" keyName="points" /></span>
        <span className="w-16 text-center"><SortHeader label="Impact" keyName="impact" /></span>
        <span className="w-6"></span>
      </div>
      
      {/* Players */}
      <div className="divide-y divide-border max-h-[300px] overflow-y-auto">
        {sortedPlayers.map((player, idx) => (
          <PlayerDetailsPopover
            key={`${player.name}-${idx}`}
            name={player.name}
            subtitle={`${player.points} pts · ${type === 'differential' ? '+' : ''}${Math.abs(player.impact).toFixed(1)}% impact`}
          >
            <div 
              className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors cursor-pointer"
            >
              {/* Shirt */}
              <img 
                src={getShirtUrl(player.clubId)} 
                alt={player.name}
                className="h-8 w-8 object-contain"
              />
            
            {/* Name */}
            <span className="flex-1 font-medium text-sm truncate">{player.name}</span>
            
            {/* Points with status color */}
            <span className={cn(
              "w-12 text-center text-sm font-bold tabular-nums px-1.5 py-0.5 rounded",
              getStatusClasses(player.status)
            )}>
              {player.points}
            </span>
            
            {/* Impact */}
            <span className={cn(
              "flex items-center justify-center gap-0.5 w-16 px-2 py-0.5 rounded-full text-xs font-bold tabular-nums",
              type === 'differential' 
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" 
                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
            )}>
              {type === 'differential' ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
              {Math.abs(player.impact).toFixed(1)}%
            </span>
            
            {/* Emoji */}
            <span className="w-6 text-lg text-center">{player.emoji}</span>
          </div>
          </PlayerDetailsPopover>
        ))}
      </div>
    </div>
  );
}
