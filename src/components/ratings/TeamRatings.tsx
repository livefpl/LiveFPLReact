import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';
import type { PositionRating } from '@/types/fpl-data';

export interface TeamRatingsProps {
  templateRating: string;
  templatePercentage: number;
  positions: PositionRating[];
}

function safePct(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function TeamRatings({ templateRating, templatePercentage, positions }: TeamRatingsProps) {
  const { t } = useLanguage();
  const templatePct = safePct(templatePercentage);

  const getRatingColor = (rating: string) => {
    switch (rating) {
      case 'Light': return 'text-blue-600 dark:text-blue-400';
      case 'Average': return 'text-amber-600 dark:text-amber-400';
      case 'Heavy': return 'text-emerald-600 dark:text-emerald-400';
      default: return 'text-muted-foreground';
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">⚖️</span>
        <h3 className="font-display font-bold">{t('ratings.title')}</h3>
      </div>

      <div className="p-4 space-y-4">
        <p className="text-xs text-muted-foreground">
          {t('ratings.description')}
        </p>

        {/* Template Rating */}
        <div className="p-3 bg-muted/30 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">{t('ratings.templateRating')}</span>
            <span className="font-bold text-primary">{templateRating}</span>
          </div>
          <Progress value={templatePct} className="h-2" />
          <span className="text-xs text-muted-foreground mt-1 block">{templatePct.toFixed(1)}%</span>
        </div>

        {/* Position Ratings */}
        <div className="space-y-2">
          {positions.map((pos, idx) => {
            const pct = safePct(pos.percentage);
            return (
              <div key={idx} className="flex items-center gap-3">
                <span className="w-20 text-sm text-muted-foreground">{pos.position}</span>
                <div className="flex-1">
                  <Progress value={pct} className="h-1.5" />
                </div>
                <span className={cn("w-16 text-xs font-medium text-right", getRatingColor(pos.rating))}>
                  {pos.rating === 'Light' ? t('ratings.light') : pos.rating === 'Average' ? t('ratings.average') : pos.rating === 'Heavy' ? t('ratings.heavy') : pos.rating}
                </span>
                <span className="w-12 text-xs text-muted-foreground text-right">{pct.toFixed(1)}%</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
