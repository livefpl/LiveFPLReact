import { cn } from '@/lib/utils';
import { forwardRef } from 'react';

export interface PlayerShirtWithPointsProps {
  name: string;
  clubId: number;
  points: number;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
  size?: 'xs' | 'sm' | 'md';
  showName?: boolean;
  className?: string;
  emoji?: string;
  eo?: number; // EO percentage to show
  children?: React.ReactNode;
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

/**
 * Status colors from legacy rank.css:
 * .player-played   { background: var(--light-grey); color: var(--black); }  -> #e9ecef
 * .player-live     { background: var(--yellow);     color: var(--black); }  -> #feae31
 * .player-notplay  { background: var(--red);        color: var(--white); }  -> #ff325a
 * .player-ytoplay  { background: var(--green);      color: var(--white); }  -> #1e9770
 * .player-bench    { background: var(--grey);       color: var(--white); }  -> #676c72
 */
export const statusColors: Record<string, string> = {
  'played': 'bg-status-played text-status-played-foreground',
  'playing': 'status-playing',
  'to-play': 'bg-status-to-play text-status-to-play-foreground',
  'not-playing': 'bg-status-not-playing text-status-not-playing-foreground',
  'bench': 'bg-status-bench text-status-bench-foreground',
};

/** Text-only status colors for names/labels (matches badge colors) */
export const statusTextColors: Record<string, string> = {
  'played': 'text-muted-foreground',
  'playing': 'text-[hsl(var(--status-playing))]',
  'to-play': 'text-[hsl(var(--status-to-play))]',
  'not-playing': 'text-[hsl(var(--status-not-playing))]',
  'bench': 'text-muted-foreground',
};

const sizeConfig = {
  xs: { wrapper: 'w-12', shirt: 'h-7 w-7', text: 'text-[8px]', points: 'text-[10px] px-1 py-0.5' },
  sm: { wrapper: 'w-14', shirt: 'h-8 w-8', text: 'text-[9px]', points: 'text-xs px-1.5 py-0.5' },
  md: { wrapper: 'w-16', shirt: 'h-10 w-10', text: 'text-[10px]', points: 'text-sm px-2 py-0.5' },
};

// #1: Unified player shirt component used consistently across all sections
export const PlayerShirtWithPoints = forwardRef<HTMLDivElement, PlayerShirtWithPointsProps>(({ 
  name, 
  clubId, 
  points, 
  status = 'played',
  size = 'sm',
  showName = true,
  className,
  emoji,
  eo,
  children,
}, ref) => {
  const s = sizeConfig[size];
  
  return (
    <div ref={ref} className={cn("flex flex-col items-center relative", s.wrapper, className)}>
      {/* Emoji */}
      {emoji && (
        <span className="absolute -top-1 -right-1 text-xs z-10">{emoji}</span>
      )}
      
      {/* Shirt */}
      <img 
        src={getShirtUrl(clubId)} 
        alt={name}
        className={cn("object-contain", s.shirt)}
      />
      
      {/* Name */}
      {showName && (
        <span className={cn(
          "w-full text-center truncate font-medium leading-tight mt-0.5",
          s.text
        )}>
          {name}
        </span>
      )}
      
      {/* Points badge with status color - #1: consistent across all sections */}
      <span className={cn(
        "font-bold rounded-sm",
        statusColors[status] || statusColors.played,
        s.points
      )}>
        {points}
      </span>
      
      {/* #2: EO truncated to 1 decimal */}
      {eo !== undefined && (
        <span className="text-[9px] text-muted-foreground mt-0.5">
          {eo.toFixed(1)}%
        </span>
      )}
      
      {/* Additional content */}
      {children}
    </div>
  );
});

PlayerShirtWithPoints.displayName = 'PlayerShirtWithPoints';