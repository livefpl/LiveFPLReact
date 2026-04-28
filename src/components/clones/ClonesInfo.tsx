import { useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface ClonesInfoProps {
  cloneCount: number;
  averageClonesPerManager: number;
  mostDuplicatedTeam: number;
  sharedPlayers: number;
  cloneRating: number;
  overlapDistribution: { players: number; percentage: number }[];
}

export function ClonesInfo({ 
  cloneCount, 
  averageClonesPerManager, 
  mostDuplicatedTeam,
  sharedPlayers,
  cloneRating,
  overlapDistribution 
}: ClonesInfoProps) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-muted/50 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-lg">🤖</span>
          <h3 className="font-display font-bold text-sm md:text-base">{t('section.clones')} {t('clone.inTop9m')}</h3>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setExpanded(!expanded)}
          className="text-xs"
        >
          {expanded ? t('action.showLess') : t('action.showMore')}
          {expanded ? <ChevronUp className="ml-1 h-4 w-4" /> : <ChevronDown className="ml-1 h-4 w-4" />}
        </Button>
      </div>

      {/* Summary line */}
      <div className="px-4 py-3 text-sm text-muted-foreground">
        {t('clone.definition')}
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="px-4 pb-4 space-y-4 animate-fade-in">
          <div className="grid md:grid-cols-2 gap-4">
            {/* Left column */}
            <div className="space-y-3">
              <p className={cloneCount === 0 ? 'text-lg font-bold text-destructive' : 'text-sm'}>
                {cloneCount === 0 ? t('clone.foundZero') : t('clone.found').replace('{n}', String(cloneCount))}
              </p>
              
              <div className="bg-muted/50 rounded-lg p-3 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t('clone.avgPerManager')}</span>
                  <span className="font-bold">{Number(averageClonesPerManager).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{t('clone.mostDuplicated')}</span>
                  <span className="font-bold">{mostDuplicatedTeam >= 0 ? String(mostDuplicatedTeam) : '—'}</span>
                </div>
              </div>
            </div>

            {/* Right column */}
            <div className="space-y-3">
              <p className="text-sm">
                {t('clone.shares').replace('{n}', Number(sharedPlayers).toFixed(1))}
              </p>
              
              <div className="bg-muted/50 rounded-lg p-3">
                <p className="text-lg font-bold text-destructive">
                  {t('clone.rating').replace('{n}', ((sharedPlayers / 11) * 100).toFixed(1))}
                </p>
              </div>
            </div>
          </div>

          {/* Distribution table - horizontal scroll on mobile */}
          <div className="bg-muted/30 rounded-lg p-3">
            <p className="text-xs text-muted-foreground mb-2">
              {t('clone.distribution')}
            </p>
            <div className="overflow-x-auto -mx-1 px-1">
              <div className="flex gap-1 min-w-max">
                {overlapDistribution.map(({ players, percentage }) => (
                  <div key={players} className="flex-1 min-w-[2.5rem] text-center">
                    <div className="bg-foreground text-background text-xs font-bold py-1 rounded-t">
                      {players}
                    </div>
                    <div className="bg-card text-xs py-1 rounded-b border border-border border-t-0">
                      {Number(percentage).toFixed(1)}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
