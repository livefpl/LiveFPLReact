import { useEffect, useMemo, useState } from 'react';
import { ListOrdered } from 'lucide-react';
import { clubCrestUri, displayMoney, POS_NAME } from '@/services/planner-engine';
import { formatXEoPct } from '@/services/planner-gw-fixtures';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface Props {
  planner: UsePlannerReturn;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  showTrigger?: boolean;
  triggerClassName?: string;
  onOpenPlayerInfo?: (pid: number) => void;
  /** When set, only show that team's players (match by team name from all_player_info). */
  teamFilter?: string | null;
  /** Called when the global “xEO list” trigger is used (clears any team filter). */
  onOpenAll?: () => void;
}

export function PredictedEoListDialog({
  planner: p,
  open,
  onOpenChange,
  showTrigger = true,
  triggerClassName,
  onOpenPlayerInfo,
  teamFilter = null,
  onOpenAll,
}: Props) {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (open && teamFilter) setSearch('');
  }, [open, teamFilter]);

  const rows = useMemo(() => {
    const eos = p.predictedEos;
    if (!eos) return [];
    const q = search.trim().toLowerCase();
    const teamQ = teamFilter?.trim().toLowerCase() || '';
    return Object.entries(eos)
      .map(([pidStr, raw]) => {
        const pid = Number(pidStr);
        const frac = Number(raw);
        if (!Number.isFinite(pid) || !Number.isFinite(frac)) return null;
        const name = String(p.players?.[pid] || p.players?.[pidStr] || pid);
        const team = p.teamOf(pid) || '';
        const pos = Number(p.types?.[pid] || 0);
        if (teamQ && team.toLowerCase() !== teamQ) return null;
        if (q && !name.toLowerCase().includes(q) && !team.toLowerCase().includes(q)) return null;
        return {
          pid,
          name,
          team,
          pos,
          frac,
          price: Number(p.costs?.[pid] || p.costs?.[pidStr] || 0),
          teamId: Number(p.teamNumsMap?.[pid] || p.teamNumsMap?.[pidStr] || 1),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x != null)
      .sort((a, b) => b.frac - a.frac || a.name.localeCompare(b.name));
  }, [p, search, teamFilter]);

  const title = teamFilter
    ? t('planner.xEoListTeamTitle')
        .replace('{{team}}', teamFilter)
        .replace('{{gw}}', String(p.gw ?? '—'))
    : t('planner.xEoListTitle').replace('{{gw}}', String(p.gw ?? '—'));

  return (
    <>
      {showTrigger && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn('h-8 gap-1.5 text-xs', triggerClassName)}
          onClick={() => {
            onOpenAll?.();
            onOpenChange(true);
          }}
          disabled={!p.predictedEos}
          title={!p.predictedEos ? t('planner.noPredictedEo') : undefined}
        >
          <ListOrdered className="h-3.5 w-3.5 shrink-0" />
          {t('planner.xEoList')}
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) setSearch('');
          onOpenChange(v);
        }}
      >
        <DialogContent className="max-w-md max-h-[85vh] flex flex-col gap-2 overflow-hidden">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          {!teamFilter && (
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('planner.searchPlayers')}
              className="h-8 text-xs shrink-0"
            />
          )}
          {!p.predictedEos ? (
            <p className="text-sm text-muted-foreground py-6 text-center">{t('planner.noPredictedEo')}</p>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1">
              {rows.map((r, i) => (
                <button
                  key={r.pid}
                  type="button"
                  className="w-full flex items-center gap-2 px-1.5 py-1.5 border-b border-border/40 last:border-0 text-left hover:bg-muted/40 active:bg-muted/60 focus:bg-transparent focus-visible:outline-none"
                  onClick={() => {
                    onOpenPlayerInfo?.(r.pid);
                    onOpenChange(false);
                  }}
                >
                  <span className="w-6 shrink-0 text-[10px] tabular-nums text-muted-foreground font-semibold">
                    {i + 1}
                  </span>
                  <img
                    src={clubCrestUri(r.teamId)}
                    alt=""
                    className="h-5 w-5 object-contain shrink-0"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block truncate text-xs font-semibold">{r.name}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">
                      {POS_NAME[r.pos] || '—'}
                      {!teamFilter ? ` · ${r.team || '—'}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground font-medium">
                    {displayMoney(r.price)}
                  </span>
                  <span className="shrink-0 w-12 text-right text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatXEoPct(r.frac)}
                  </span>
                </button>
              ))}
              {!rows.length && (
                <p className="text-xs text-muted-foreground py-6 text-center">{t('planner.noMatch')}</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
