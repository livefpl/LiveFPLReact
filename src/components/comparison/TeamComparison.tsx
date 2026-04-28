import { cn } from '@/lib/utils';
import { useLanguage } from '@/contexts/LanguageContext';

interface ComparisonData {
  stat: string;
  yourTeam: string | number;
  top10k: string | number;
  overall: string | number;
  legendary: string | number;
}

interface TeamComparisonProps {
  data: ComparisonData[];
}

export function TeamComparison({ data }: TeamComparisonProps) {
  const { t } = useLanguage();

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden min-w-0 w-full max-w-full">
      <div className="flex items-center gap-2 px-3 sm:px-4 py-2 sm:py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">📊</span>
        <h3 className="font-display font-bold text-sm sm:text-base">{t('comparison.title')}</h3>
      </div>

      <div className="overflow-x-auto max-w-full">
        <table className="w-full text-xs sm:text-sm table-fixed">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-2 sm:px-4 py-1.5 sm:py-2 font-medium">{t('comparison.stat')}</th>
              <th className="text-center px-2 sm:px-4 py-1.5 sm:py-2 font-medium">{t('comparison.you')}</th>
              <th className="text-center px-2 sm:px-4 py-1.5 sm:py-2 font-medium">{t('comparison.top10k')}</th>
              <th className="text-center px-2 sm:px-4 py-1.5 sm:py-2 font-medium">{t('comparison.overall')}</th>
              <th className="text-center px-2 sm:px-4 py-1.5 sm:py-2 font-medium">{t('comparison.legendary')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.map((row, idx) => {
              const statLabel = row.stat.startsWith('comparison.') ? t(row.stat as `comparison.${string}`) : row.stat;
              const cellClass = "px-2 sm:px-4 py-1.5 sm:py-2 text-[9px] sm:text-xs";
              return (
                <tr key={idx} className="hover:bg-muted/20">
                  <td className={cn(cellClass, "text-muted-foreground truncate")}>{statLabel}</td>
                  <td className={cn(cellClass, "text-center font-medium truncate")}>{row.yourTeam}</td>
                  <td className={cn(cellClass, "text-center truncate")}>{row.top10k}</td>
                  <td className={cn(cellClass, "text-center truncate")}>{row.overall}</td>
                  <td className={cn(cellClass, "text-center truncate")}>{row.legendary}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="px-4 py-2 text-[10px] text-muted-foreground border-t border-border">
        {t('comparison.legendaryLink')} <span className="underline cursor-pointer">{t('comparison.here')}</span>
      </p>
    </div>
  );
}
