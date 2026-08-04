import { useEffect, useState } from 'react';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import type { WeekState, WeeksMap } from '@/services/planner-engine';
import { chipLabel, clubCrestUri, displayMoney } from '@/services/planner-engine';
import { fixtureLabelForGw, nextFixtures } from '@/services/planner-fixtures';
import { loadPlannerState } from '@/services/planner-storage';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useLanguage } from '@/contexts/LanguageContext';

interface Props {
  planner: UsePlannerReturn;
  managerId: number;
  open: boolean;
  onClose: () => void;
  fixtureOpts: Parameters<typeof nextFixtures>[2];
}

function weekForGw(weeks: WeeksMap | undefined, targetGw: number): WeekState | null {
  if (!weeks) return null;
  if (weeks[targetGw]) return weeks[targetGw];
  const keys = Object.keys(weeks).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  const prior = keys.filter((g) => g <= targetGw);
  const useGw = prior.length ? Math.max(...prior) : keys[0];
  return useGw != null ? weeks[useGw] || null : null;
}

export function ComparePlansModal({ planner: p, managerId, open, onClose, fixtureOpts }: Props) {
  const { t } = useLanguage();
  const [planAId, setPlanAId] = useState<string | null>(null);
  const [planBId, setPlanBId] = useState<string | null>(null);
  const [selectedGw, setSelectedGw] = useState(p.gw || p.minGw);

  useEffect(() => {
    if (!open || p.plans.length < 2) return;
    setPlanAId((id) => id && p.plans.some((x) => x.id === id) ? id : p.plans[0].id);
    setPlanBId((id) => id && p.plans.some((x) => x.id === id) ? id : p.plans[1].id);
    setSelectedGw(p.gw || p.minGw);
  }, [open, p.plans, p.gw, p.minGw]);

  const savedA = planAId === p.activePlanId ? { weeks: p.weeks } : planAId ? loadPlannerState(managerId, planAId) : null;
  const savedB = planBId === p.activePlanId ? { weeks: p.weeks } : planBId ? loadPlannerState(managerId, planBId) : null;
  const weekA = weekForGw(savedA?.weeks, selectedGw);
  const weekB = weekForGw(savedB?.weeks, selectedGw);
  const picksA = weekA?.picks || [];
  const picksB = weekB?.picks || [];

  const slotOrder = (() => {
    const max = Math.max(picksA.length, picksB.length);
    const diff: number[] = [];
    const same: number[] = [];
    for (let i = 0; i < max; i += 1) {
      const a = picksA[i] ?? null;
      const b = picksB[i] ?? null;
      const rowSame =
        a === b &&
        (weekA?.cap === a) === (weekB?.cap === b) &&
        (weekA?.vice === a) === (weekB?.vice === b);
      (rowSame ? same : diff).push(i);
    }
    return [...diff, ...same];
  })();

  const renderPlayer = (
    pid: number | null,
    week: WeekState | null,
    isSame: boolean,
    isBench: boolean,
  ) => {
    if (pid == null) return <div className="text-xs text-muted-foreground p-2">—</div>;
    const suffix = [
      week?.cap === pid ? ' (C)' : '',
      week?.vice === pid ? ' (V)' : '',
      isBench ? ' (B)' : '',
    ].join('');
    return (
      <div className={isSame || isBench ? 'flex items-center gap-2 p-1.5 opacity-55' : 'flex items-center gap-2 p-1.5'}>
        <img src={clubCrestUri(p.teamNumsMap?.[pid] || 1)} alt="" className="h-6 w-6 shrink-0 object-contain" />
        <div className="min-w-0">
          <div className="text-xs font-bold truncate">{p.players?.[pid] || pid}{suffix}</div>
          <div className="text-[10px] text-muted-foreground truncate">
            {fixtureLabelForGw(pid, selectedGw, fixtureOpts)}
          </div>
        </div>
      </div>
    );
  };

  const Summary = ({ week }: { week: WeekState | null }) => (
    <div className="flex flex-wrap gap-x-2 gap-y-0.5 rounded-md bg-primary/10 px-2 py-1.5 text-[10px] font-bold">
      <span>Chip: {chipLabel(week?.chip || null)}</span>
      <span>H: {week?.hits || 0}</span>
      <span>ITB: {displayMoney(week?.bank || 0)}</span>
      <span>C: {week?.cap ? p.players?.[week.cap] || week.cap : '—'}</span>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader><DialogTitle>{t('planner.comparePlans')}</DialogTitle></DialogHeader>

        {(['A', 'B'] as const).map((side) => {
          const selected = side === 'A' ? planAId : planBId;
          const setSelected = side === 'A' ? setPlanAId : setPlanBId;
          return (
            <div key={side} className="flex items-center gap-2">
              <span className="text-xs font-bold min-w-[42px]">Plan {side === 'A' ? '1' : '2'}:</span>
              <div className="flex gap-1 overflow-x-auto pb-1">
                {p.plans.map((plan) => (
                  <Button
                    key={plan.id}
                    size="sm"
                    variant={selected === plan.id ? 'default' : 'outline'}
                    className="h-7 rounded-full text-xs whitespace-nowrap"
                    onClick={() => setSelected(plan.id)}
                  >
                    {plan.name}
                  </Button>
                ))}
              </div>
            </div>
          );
        })}

        {planAId === planBId ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t('planner.selectDifferentPlans')}</p>
        ) : (
          <>
            <div className="flex items-center justify-between rounded-lg border p-1.5">
              <Button size="sm" variant="outline" disabled={selectedGw <= p.minGw} onClick={() => setSelectedGw((g) => g - 1)}>
                {t('planner.previousGw')}
              </Button>
              <span className="rounded-md border px-3 py-1 text-sm font-extrabold">{selectedGw}</span>
              <Button size="sm" variant="outline" disabled={selectedGw >= 38} onClick={() => setSelectedGw((g) => g + 1)}>
                {t('planner.nextGw')}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border p-2 min-w-0">
                <p className="text-xs font-extrabold truncate mb-1">
                  {p.plans.find((x) => x.id === planAId)?.name || 'Plan 1'}
                </p>
                <Summary week={weekA} />
              </div>
              <div className="rounded-lg border p-2 min-w-0">
                <p className="text-xs font-extrabold truncate mb-1">
                  {p.plans.find((x) => x.id === planBId)?.name || 'Plan 2'}
                </p>
                <Summary week={weekB} />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto">
              {slotOrder.map((idx) => {
                const a = picksA[idx] ?? null;
                const b = picksB[idx] ?? null;
                const same =
                  a === b &&
                  (weekA?.cap === a) === (weekB?.cap === b) &&
                  (weekA?.vice === a) === (weekB?.vice === b);
                const bench = idx >= 11;
                return (
                  <div key={idx} className="grid grid-cols-2 border-b min-h-11">
                    <div className="border-r min-w-0">{renderPlayer(a, weekA, same, bench)}</div>
                    <div className="min-w-0">{renderPlayer(b, weekB, same, bench)}</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
