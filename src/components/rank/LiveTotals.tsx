import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

interface RankTotal {
  rank: string;
  points: number;
  pointsPostAutoSubs: number;
  howFarAhead: number;
}

interface LiveTotalsProps {
  totals: RankTotal[];
  yourPoints: number;
}

export function LiveTotals({ totals, yourPoints }: LiveTotalsProps) {
  const { t } = useLanguage();

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">🎯</span>
        <h3 className="font-display font-bold">{t('liveTotals.title')}</h3>
      </div>

      <div className="overflow-x-auto max-h-[400px]">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-4 py-2 font-medium">{t('liveTotals.liveRank')}</th>
              <th className="text-center px-3 py-2 font-medium">{t('liveTotals.points')}</th>
              <th className="text-center px-3 py-2 font-medium">{t('liveTotals.postAutoSubs')}</th>
              <th className="text-center px-3 py-2 font-medium">{t('liveTotals.howFarAhead')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {totals.map((total, idx) => (
              <tr key={idx} className={cn(
                "hover:bg-muted/20",
                total.howFarAhead <= 0 && "bg-emerald-50 dark:bg-emerald-900/10"
              )}>
                <td className="px-4 py-2 font-medium">{total.rank}</td>
                <td className="px-3 py-2 text-center">{total.points.toLocaleString()}</td>
                <td className="px-3 py-2 text-center">{total.pointsPostAutoSubs.toLocaleString()}</td>
                <td className={cn(
                  "px-3 py-2 text-center font-bold",
                  total.howFarAhead > 0 ? "text-muted-foreground" : "text-emerald-600 dark:text-emerald-400"
                )}>
                  {total.howFarAhead > 0 ? '+' : ''}{total.howFarAhead}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
