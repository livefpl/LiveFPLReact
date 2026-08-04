/**
 * Single-player stat sheet — opened from the "i" button in the transfer market,
 * the all-players stats table and the xDangers list.
 */

import { useMemo } from 'react';
import {
  POS_NAME,
  buildStatDefs,
  clubCrestUri,
  displayMoney,
  formatStatCell,
  prettyStatName,
  statusMeta,
} from '@/services/planner-engine';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Scale } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

interface Props {
  planner: UsePlannerReturn;
  pid: number | null;
  onClose: () => void;
  onCompare?: (pid: number) => void;
}

export function PlayerStatsDialog({ planner: p, pid, onClose, onCompare }: Props) {
  const { t } = useLanguage();
  const statDefs = useMemo(() => buildStatDefs(p.extendedInfo), [p.extendedInfo]);

  const row = useMemo(() => {
    if (pid == null) return null;
    return ((p.extendedInfo?.[String(pid)] ?? p.extendedInfo?.[pid]) || null) as Record<
      string,
      unknown
    > | null;
  }, [p.extendedInfo, pid]);

  if (pid == null) return null;

  const st = statusMeta(pid, p.extendedInfo);
  const news = String(row?.news || '').trim();
  const eoRaw = Number(p.predictedEos?.[String(pid)] ?? NaN);
  const eoPct = Number.isFinite(eoRaw) ? eoRaw * 100 : null;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <img src={clubCrestUri(p.teamNumsMap?.[pid] || 1)} alt="" className="h-6 w-6" />
            <span className="truncate">{p.players?.[pid] || String(pid)}</span>
            {st.flag && (
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ background: st.flag.color }}
                title={st.flag.label ? `${st.flag.label}%` : 'Unavailable'}
              />
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>{POS_NAME[p.types?.[pid] || 0] || '—'}</span>
          <span>·</span>
          <span>{p.teamOf(pid) || '—'}</span>
          <span>·</span>
          <span className="font-semibold text-foreground">
            {displayMoney(Number(p.costs?.[pid] || 0))}
          </span>
          {eoPct != null && (
            <>
              <span>·</span>
              <span className="font-semibold text-foreground">
                xEO {eoPct > 0 ? Math.round(eoPct) : eoPct.toFixed(1)}%
              </span>
            </>
          )}
        </div>

        {onCompare && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              onClose();
              onCompare(pid);
            }}
          >
            <Scale className="h-4 w-4" /> {t('planner.comparePlayer')}
          </Button>
        )}

        {!!news && (
          <p className="text-[11px] rounded-md bg-muted/60 px-2 py-1.5 leading-snug">{news}</p>
        )}

        {!row ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No stats available.</p>
        ) : (
          <ScrollArea className="max-h-[55vh] -mx-1">
            <div className="grid grid-cols-2 gap-1.5 px-1">
              {statDefs
                .filter((s) => s.key !== 'predicted_eo')
                .map((s) => {
                  const raw = row[s.key];
                  if (raw == null) return null;
                  return (
                    <div key={s.key} className="rounded-lg border bg-card/50 px-2 py-1.5">
                      <div className="text-[10px] text-muted-foreground truncate">
                        {prettyStatName(s.key)}
                      </div>
                      <div className="text-sm font-semibold tabular-nums">
                        {formatStatCell(s.key, raw)}
                      </div>
                    </div>
                  );
                })}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}
