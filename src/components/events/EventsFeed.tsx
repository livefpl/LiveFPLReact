import { useEffect, useMemo, useState } from 'react';
import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { ChevronDown, Info } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export interface FeedEvent {
  id: string;
  type: 'goal' | 'assist' | 'save' | 'card' | 'kickoff' | 'sub' | 'bonus' | 'defcon' | 'other';
  title: string;
  subtitle: string;
  time: string;
  pointsImpact: number;
  rankImpact: number;
  gameId?: string;
  details?: { name: string; delta: number; you: number; eo: number; impact: number }[];
}

interface EventsFeedProps {
  events: FeedEvent[];
  games?: { id: string; name: string }[];
}

const eventIcons: Record<FeedEvent['type'], string> = {
  goal: '⚽',
  assist: '🅰️',
  save: '🧤',
  card: '🟨',
  kickoff: '▶️',
  sub: '🔁',
  bonus: '⭐',
  defcon: 'wall', // rendered as Icon below
  other: '•',
};

// Clean sheet (60 min) = shield; 60 min with no clean sheet = clock; else type icon
function getEventIcon(event: FeedEvent): string {
  if (event.title.includes(' CS added')) return '🛡️';
  if (event.type === 'other' && (event.title === 'Minutes Update' || event.title === 'min60' || event.title.includes('60 minutes'))) return '🕐';
  return eventIcons[event.type];
}

// Extract match name from subtitle (e.g. "time · West Ham-Leeds · 1-0 · 23'" or "time · BOU vs WOL · 1-0")
function extractGameName(subtitle: string, gameId: string): string {
  const parts = subtitle.split(' · ');
  // "X vs Y" format (e.g. BOU vs WOL)
  const vsPart = parts.find(p => p.includes(' vs '));
  if (vsPart?.trim()) return vsPart.trim();
  // "X-Y" format (e.g. West Ham-Leeds) – avoid matching score "1-0"
  const hyphenPart = parts.find(p => {
    const t = p.trim();
    if (!t.includes('-')) return false;
    const [a, b] = t.split('-').map(s => s.trim());
    return a && b && /[a-zA-Z]/.test(a) && /[a-zA-Z]/.test(b);
  });
  if (hyphenPart?.trim()) return hyphenPart.trim();
  return `Game ${gameId}`;
}

export function EventsFeed({ events, games = [] }: EventsFeedProps) {
  const { t } = useLanguage();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedGame, setSelectedGame] = useState<string>('all');
  const [hideLowImpact, setHideLowImpact] = useState(true); // On by default: hide |impact| < 0.02
  const [showBonusRecalc, setShowBonusRecalc] = useState(false); // Hide bonus recalculated by default
  const [infoOpen, setInfoOpen] = useState(false);

  // Derive game options from events so we always have filters for games that have events
  const gamesForSelect = useMemo(() => {
    const gameMap = new Map<string, string>();
    for (const e of events) {
      if (!e.gameId || e.gameId === '0') continue;
      if (gameMap.has(e.gameId)) continue;
      const fromGames = games.find(g => g.id === e.gameId);
      gameMap.set(e.gameId, fromGames?.name ?? extractGameName(e.subtitle, e.gameId));
    }
    return Array.from(gameMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => Number(a.id) - Number(b.id));
  }, [events, games]);

  // Reset selection if chosen game no longer exists
  useEffect(() => {
    if (selectedGame !== 'all' && !gamesForSelect.some(g => g.id === selectedGame)) {
      setSelectedGame('all');
    }
  }, [selectedGame, gamesForSelect]);

  const filteredEvents = events.filter(event => {
    // Hide bonus recalculated unless toggle is on
    if (event.type === 'bonus' && !showBonusRecalc) return false;
    // Game filter: when a specific game is selected, only show events from that game
    if (selectedGame !== 'all') {
      if (!event.gameId || event.gameId !== selectedGame) return false;
    }
    // Hide events with absolute impact < 0.02 points
    if (hideLowImpact && Math.abs(event.pointsImpact) < 0.02) return false;
    return true;
  });

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-lg">📊</span>
          <h3 className="font-display font-bold text-sm md:text-base">{t('section.eventsFeed')}</h3>
        </div>
        <Popover open={infoOpen} onOpenChange={setInfoOpen}>
          <PopoverTrigger asChild>
            <button className="p-1">
              <Info className="h-4 w-4 text-muted-foreground hover:text-foreground transition-colors" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="max-w-xs">
            <p className="text-sm">{t('events.feedInfo')}</p>
            <p className="text-xs text-muted-foreground mt-2">{t('events.csExplain')}</p>
          </PopoverContent>
        </Popover>
      </div>
      
      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-border bg-muted/20">
        {/* Game Filter */}
        <Select value={selectedGame} onValueChange={setSelectedGame}>
          <SelectTrigger className="w-[140px] md:w-[180px] h-7 text-[10px] md:text-xs bg-background">
            <SelectValue placeholder={t('events.allGames')} />
          </SelectTrigger>
          <SelectContent className="bg-card border border-border z-50">
            <SelectItem value="all" className="text-xs">{t('events.allGames')}</SelectItem>
            {gamesForSelect.map(game => (
              <SelectItem key={game.id} value={game.id} className="text-xs">{game.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        
        {/* Hide Low Impact Toggle */}
        <div className="flex items-center gap-1.5">
          <Switch 
            id="hide-low-impact" 
            checked={hideLowImpact} 
            onCheckedChange={setHideLowImpact}
            className="scale-75"
          />
          <label htmlFor="hide-low-impact" className="text-[10px] md:text-xs text-muted-foreground cursor-pointer">
            {t('events.hideLowImpact')}
          </label>
        </div>
        {/* Show Bonus Recalculated Toggle */}
        <div className="flex items-center gap-1.5">
          <Switch 
            id="show-bonus-recalc" 
            checked={showBonusRecalc} 
            onCheckedChange={setShowBonusRecalc}
            className="scale-75"
          />
          <label htmlFor="show-bonus-recalc" className="text-[10px] md:text-xs text-muted-foreground cursor-pointer">
            {t('events.showBonusRecalc')}
          </label>
        </div>
      </div>
      
      <div className="max-h-[400px] overflow-y-auto">
        <div className="divide-y divide-border">
          {filteredEvents.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm text-muted-foreground">
                {events.length === 0
                  ? t('events.noEvents')
                  : t('events.noMatchFilters')}
              </p>
            </div>
          ) : (
            filteredEvents.map((event) => (
              <div key={event.id}>
                <button
                  className="w-full flex items-start gap-3 px-4 py-2.5 hover:bg-muted/30 transition-colors text-left"
                  onClick={() => setExpandedId(expandedId === event.id ? null : event.id)}
                >
                  <span className="flex-shrink-0 w-7 h-7 flex items-center justify-center bg-muted rounded-lg text-base">
                    {event.type === 'defcon' ? (
                      <Icon path={mdiWall} size={20/24} className="shrink-0" style={{ width: 20, height: 20 }} />
                    ) : (
                      getEventIcon(event)
                    )}
                  </span>
                  
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-xs md:text-sm leading-tight">
                      {event.type === 'defcon' ? event.title.replace(/^🧱\s*/, '').replace(/^▣\s*/, '').trim() : event.title}
                    </p>
                    <p className="text-[10px] md:text-xs text-muted-foreground mt-0.5">{event.subtitle}</p>
                  </div>
                  
                  <div className={cn(
                    "flex-shrink-0 flex flex-col items-end px-2 py-1 rounded-lg text-right",
                    event.pointsImpact > 0 
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                      : event.pointsImpact < 0 
                        ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                        : "bg-muted text-muted-foreground"
                  )}>
                    <span className="font-bold text-xs md:text-sm tabular-nums">
                      {event.pointsImpact > 0 ? '+' : ''}{event.pointsImpact.toFixed(2)}
                    </span>
                    <span className="flex items-center gap-0.5 text-[9px] md:text-[10px] font-medium opacity-80">
                      ≈ {event.rankImpact > 0 ? '+' : ''}{event.rankImpact.toLocaleString()}
                      {event.rankImpact !== 0 && (
                        <img 
                          src={`https://livefpl.us/figures/${event.rankImpact > 0 ? 'up' : 'down'}.png`} 
                          alt=""
                          className="h-2.5 w-2.5"
                        />
                      )}
                    </span>
                  </div>
                  
                  {event.details && event.details.length > 0 && (
                    <ChevronDown className={cn(
                      "h-4 w-4 text-muted-foreground transition-transform flex-shrink-0 mt-1",
                      expandedId === event.id && "rotate-180"
                    )} />
                  )}
                </button>
                
                {expandedId === event.id && event.details && (
                  <div className="px-4 pb-3 bg-muted/20">
                    <div className="space-y-1.5 pl-10">
                      {event.details.map((detail, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-[10px] md:text-xs">
                          <span className="flex-1 truncate">{detail.name}</span>
                          <span className="text-muted-foreground tabular-nums">
                            Δ{detail.delta > 0 ? '+' : ''}{detail.delta}
                          </span>
                          <span className={cn(
                            "font-semibold tabular-nums",
                            detail.impact > 0 ? "text-emerald-600 dark:text-emerald-400" : detail.impact < 0 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"
                          )}>
                            {detail.impact > 0 ? '+' : ''}{detail.impact.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
