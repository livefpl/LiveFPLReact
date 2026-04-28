import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { ArrowUpDown } from 'lucide-react';
import type { UnifiedThreat } from '@/services/threats-processor';
import { getThreatEmoji } from '@/services/threats-processor';
import { ThreatDetailsPopover } from '@/components/common/ThreatDetailsPopover';
import { ThreatCardContent } from '@/components/threats/ThreatsTeamPitch';
import { MagnifyButton } from '@/contexts/PlayerMagnifyContext';
import { EventEmojisRow } from '@/components/common/EventEmojisRow';
import { MagnifyWithCorners } from '@/components/common/MagnifyWithCorners';

interface MainThreatsProps {
  threats: UnifiedThreat[];
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

type SortKey = 'name' | 'relativeEO' | 'points' | 'effectivePointsLost' | 'priceProgress';
type SortDir = 'asc' | 'desc';
type StatusFilter = 'all' | 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';

import { statusColors } from '@/components/common/PlayerShirtWithPoints';

// Status labels for display
// statusLabels moved to use t() inline

export function MainThreats({ threats }: MainThreatsProps) {
  const { t } = useLanguage();
  // Sort by most effective points lost first (most dangerous)
  const [sortKey, setSortKey] = useState<SortKey>('effectivePointsLost');
  const [sortDir, setSortDir] = useState<SortDir>('desc'); // desc for highest points lost first
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  
  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };
  
  // Filter by status (bench = isOwned && myMul === 0)
  const filteredThreats = statusFilter === 'all' 
    ? threats 
    : statusFilter === 'bench'
      ? threats.filter(t => t.isOwned && t.myMul === 0)
      : threats.filter(t => t.status === statusFilter);
  
  const sortedThreats = [...filteredThreats].sort((a, b) => {
    const mult = sortDir === 'asc' ? 1 : -1;
    if (sortKey === 'name') return mult * a.name.localeCompare(b.name);
    if (sortKey === 'priceProgress') {
      const va = a.priceProgress ?? -Infinity;
      const vb = b.priceProgress ?? -Infinity;
      return mult * (va - vb);
    }
    const diff = mult * ((a[sortKey] as number) - (b[sortKey] as number));
    // Tiebreaker: sort by EO (more negative relativeEO = bigger threat, always)
    if (sortKey === 'effectivePointsLost' && Math.abs(diff) < 0.001) {
      return a.relativeEO - b.relativeEO;
    }
    return diff;
  });
  
  const SortHeader = ({ label, keyName, className }: { label: string; keyName: SortKey; className?: string }) => (
    <button 
      onClick={() => handleSort(keyName)}
      className={cn(
        "flex items-center gap-0.5 hover:text-foreground transition-colors",
        sortKey === keyName ? "text-foreground font-semibold" : "text-muted-foreground font-medium",
        className
      )}
    >
      {label}
      <ArrowUpDown className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
    </button>
  );

  // Get unique statuses present in the data for the legend
  const presentStatuses = new Set(threats.map(t => t.status));

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden min-w-0 w-full max-w-full">
      <div className="flex items-center gap-2 px-2 sm:px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-base">⚠️</span>
        <h3 className="font-display font-bold text-sm md:text-base">{t('threats.mainTitle')}</h3>
        <span className="text-[10px] text-primary font-medium ml-auto">👆 {t('legend.tapForDetails')}</span>
      </div>
      <p className="px-2 sm:px-4 py-2 text-[11px] sm:text-xs text-muted-foreground border-b border-border">
        <a href="https://www.livefpl.net/prices" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium">
          {t('gains.pricePredictorLink')} →
        </a>
      </p>

      {/* Status color legend - clickable filters */}
      <div className="flex flex-wrap gap-2 px-2 sm:px-4 py-2 border-b border-border bg-muted/20 text-[10px]">
        {/* All filter */}
        <button 
          onClick={() => setStatusFilter('all')}
          className={cn(
            "flex items-center gap-1 px-2 py-1 rounded-full border transition-all cursor-pointer",
            statusFilter === 'all' 
              ? "border-primary bg-primary/10 ring-1 ring-primary" 
              : "border-muted-foreground/30 hover:border-muted-foreground/50"
          )}
        >
          <span className="text-muted-foreground">{t('threats.all')}</span>
        </button>
        
        {/* Played */}
        <button 
          onClick={() => setStatusFilter('played')}
          className={cn(
            "flex items-center gap-1 px-2 py-1 rounded-full border transition-all cursor-pointer",
            statusFilter === 'played' 
              ? "border-primary bg-primary/10 ring-1 ring-primary" 
              : "border-muted-foreground/30 hover:border-muted-foreground/50"
          )}
        >
          <span className="w-3 h-3 rounded-sm bg-slate-200 dark:bg-slate-600" />
          <span className="text-muted-foreground">{t('threats.played')}</span>
        </button>
        
        {/* Playing */}
        <button 
          onClick={() => setStatusFilter('playing')}
          className={cn(
            "flex items-center gap-1 px-2 py-1 rounded-full border transition-all cursor-pointer",
            statusFilter === 'playing' 
              ? "border-primary bg-primary/10 ring-1 ring-primary" 
              : "border-muted-foreground/30 hover:border-muted-foreground/50"
          )}
        >
          <span className="w-3 h-3 rounded-sm bg-amber-400 dark:bg-amber-500" />
          <span className="text-muted-foreground">{t('threats.playing')}</span>
        </button>
        
        {/* To Play */}
        <button 
          onClick={() => setStatusFilter('to-play')}
          className={cn(
            "flex items-center gap-1 px-2 py-1 rounded-full border transition-all cursor-pointer",
            statusFilter === 'to-play' 
              ? "border-primary bg-primary/10 ring-1 ring-primary" 
              : "border-muted-foreground/30 hover:border-muted-foreground/50"
          )}
        >
          <span className="w-3 h-3 rounded-sm bg-emerald-500 dark:bg-emerald-600" />
          <span className="text-muted-foreground">{t('threats.toPlay')}</span>
        </button>
        
        {/* Didn't Play (not-playing) */}
        <button 
          onClick={() => setStatusFilter('not-playing')}
          className={cn(
            "flex items-center gap-1 px-2 py-1 rounded-full border transition-all cursor-pointer",
            statusFilter === 'not-playing' 
              ? "border-primary bg-primary/10 ring-1 ring-primary" 
              : "border-muted-foreground/30 hover:border-muted-foreground/50"
          )}
        >
          <span className="w-3 h-3 rounded-sm bg-red-500 dark:bg-red-600" />
          <span className="text-muted-foreground">{t('threats.didntPlay')}</span>
        </button>
        
        {/* In Your Bench */}
        <button 
          onClick={() => setStatusFilter('bench')}
          className={cn(
            "flex items-center gap-1 px-2 py-1 rounded-full border transition-all cursor-pointer",
            statusFilter === 'bench' 
              ? "border-primary bg-primary/10 ring-1 ring-primary" 
              : "border-muted-foreground/30 hover:border-muted-foreground/50"
          )}
        >
          <span className="w-3 h-3 rounded-sm bg-slate-400 dark:bg-slate-500" />
          <span className="text-muted-foreground">{t('threats.inBench')}</span>
        </button>
      </div>

      <div className="overflow-auto max-h-[650px]" style={{ WebkitOverflowScrolling: 'touch' }}>
        <table className="w-full text-[11px] sm:text-xs min-w-[420px]">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-2 sm:px-4 py-1.5">
                <SortHeader label={t('threats.player')} keyName="name" />
              </th>
              <th className="text-center px-2 sm:px-3 py-1.5">
                <SortHeader label={t('threats.eoDelta')} keyName="relativeEO" className="justify-center" />
              </th>
              <th className="text-center px-2 sm:px-3 py-1.5">
                <SortHeader label={t('threats.score')} keyName="points" className="justify-center" />
              </th>
              <th className="text-center px-2 sm:px-3 py-1.5">
                <SortHeader label={t('threats.ptsLost')} keyName="effectivePointsLost" className="justify-center" />
              </th>
              <th className="text-center px-2 sm:px-3 py-1.5 min-w-[90px]">
                <SortHeader label={t('gains.priceProgressHeader')} keyName="priceProgress" className="justify-center" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sortedThreats.map((threat) => {
              const emoji = getThreatEmoji(threat);
              const extras: { label: string; value: React.ReactNode }[] = [];
              if (typeof threat.priceProgress === 'number') {
                extras.push({
                  label: t('magnify.labelPrice'),
                  value: (
                    <span className={threat.priceProgress > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                      {Math.abs(threat.priceProgress).toFixed(0)}% {threat.priceProgress > 0 ? t('magnify.priceToRise') : t('magnify.priceToFall')}
                    </span>
                  ),
                });
              }
              extras.push({
                label: t('magnify.labelPtsLost'),
                value: (
                  <span className="text-red-600 dark:text-red-400">
                    {threat.effectivePointsLost.toFixed(1)} pts
                    {threat.relativeEO != null && ` · ${threat.relativeEO.toFixed(0)}%`}
                  </span>
                ),
              });
              const magnifyContent = () => (
                <MagnifyWithCorners extras={extras}>
                  <div className={cn(magnifyScaleClass, 'origin-center drop-shadow-md flex flex-col items-center')}>
                    <ThreatCardContent threat={threat} />
                    <EventEmojisRow events={threat.events} />
                  </div>
                </MagnifyWithCorners>
              );
              return (
                <tr key={threat.id} className="hover:bg-muted/20">
                  <td className="px-2 sm:px-4 py-1.5">
                    <div className="relative group inline-block">
                      <ThreatDetailsPopover threat={threat} renderMagnifyContent={magnifyContent}>
                        <button type="button" className="flex items-center gap-1.5 sm:gap-2 text-left hover:opacity-80 cursor-pointer w-full">
                          <img 
                            src={getShirtUrl(threat.clubId)} 
                            alt={threat.name}
                            crossOrigin="anonymous"
                            className="h-4 w-4 sm:h-5 sm:w-5 object-contain"
                          />
                          <span className={cn(
                            "inline-block px-1.5 py-0.5 rounded font-medium leading-tight",
                            statusColors[threat.status || 'played']
                          )}>{threat.name}</span>
                          {emoji && <span className="text-xs">{emoji}</span>}
                          {threat.isOwned && (
                            <span className="text-[10px] px-1 py-0.5 rounded bg-muted text-muted-foreground">{t('threats.owned')}</span>
                          )}
                        </button>
                      </ThreatDetailsPopover>
                      <MagnifyButton renderModalContent={magnifyContent} />
                    </div>
                  </td>
                  <td className="px-2 sm:px-3 py-1.5 text-center text-destructive font-medium">
                    {threat.relativeEO.toFixed(1)}%
                  </td>
                  <td className="px-2 sm:px-3 py-1.5 text-center">
                    <span className={cn(
                      "inline-block px-1.5 py-0.5 rounded font-bold",
                      statusColors[threat.status || 'played']
                    )}>
                      {threat.points}
                    </span>
                  </td>
                  <td className="px-2 sm:px-3 py-1.5 text-center font-bold text-destructive">
                    {threat.effectivePointsLost.toFixed(1)}
                  </td>
                  <td className="px-2 sm:px-3 py-1.5 text-center">
                    {typeof threat.priceProgress === 'number' ? (
                      <span className={cn(
                        "text-[10px] font-medium",
                        threat.priceProgress > 0 ? "text-emerald-600" : "text-red-600"
                      )}>
                        {Math.abs(threat.priceProgress).toFixed(1)}% {threat.priceProgress > 0 ? '⬆' : '⬇'}
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
