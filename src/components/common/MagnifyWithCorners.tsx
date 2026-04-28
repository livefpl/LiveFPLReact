import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface MagnifyExtraRow {
  label: string;
  value: ReactNode;
}

/** Optional extras table at top-left of the magnify modal (price, impact, pts lost, etc.). */
interface MagnifyWithCornersProps {
  /** Rows for a compact info table at top-left. Each row has label + value. */
  extras?: MagnifyExtraRow[];
  children: ReactNode;
  className?: string;
}

export function MagnifyWithCorners({ extras, children, className }: MagnifyWithCornersProps) {
  return (
    <div className={cn('relative w-full flex flex-col items-center justify-center', className)}>
      {extras != null && extras.length > 0 && (
        <div className="absolute top-0 left-0 z-10 text-left rounded-br-lg border border-border border-t-0 border-l-0 w-max max-w-[min(85vw,260px)] bg-white dark:bg-slate-900 shadow-none">
          <table className="text-[9px] sm:text-xs border-0 border-t-0 border-l-0 w-full bg-transparent">
            <tbody>
              {extras.map((row, i) => (
                <tr
                  key={i}
                  className={cn(
                    'border-b border-border/60 last:border-b-0',
                    i % 2 === 0 ? 'bg-slate-100 dark:bg-slate-800' : 'bg-white dark:bg-slate-900'
                  )}
                >
                  <td className="px-1.5 py-1 pr-1 sm:px-2.5 sm:py-1.5 sm:pr-2 text-muted-foreground font-medium whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="pl-0 pr-1.5 py-1 sm:pr-2.5 sm:py-1.5 font-semibold tabular-nums whitespace-normal break-words">
                    {row.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {children}
    </div>
  );
}

/** Format eventsBreakdown as a short line for corner, e.g. "Goals 1, Assists 1, CS" */
export function formatBreakdownShort(breakdown: { label: string; count: number; points: number }[] | undefined): string {
  if (!breakdown?.length) return '';
  return breakdown
    .map((r) => {
      const label = r.label.trim();
      if (!label) return '';
      const short = label.toLowerCase().includes('clean') ? 'CS' : label.replace(/\s+game\s*2$/i, ' 2').trim();
      return `${short} ${r.count}`;
    })
    .filter(Boolean)
    .slice(0, 5)
    .join(', ');
}
