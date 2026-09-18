import { useEffect, useMemo, useState } from 'react';
import { clubCrestUri } from '@/services/planner-engine';
import {
  buildGwFixtureRows,
  formatKickoffTime,
  formatXEoPct,
  groupFixturesByDate,
  loadFixtureKickoffs,
  sortGwFixtures,
  type GwFixtureRow,
  type GwFixtureSort,
  type KickoffsFile,
} from '@/services/planner-gw-fixtures';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

const SORT_PREF_KEY = 'planner_gw_fx_sort_v1';

interface Props {
  gw: number | null;
  fixturesNames: unknown;
  fdr: unknown;
  getColor: (label: string) => { color: string; text: string; d: number };
  predictedEos: Record<string, number> | null | undefined;
  teamNameByPid: Record<string | number, string> | null | undefined;
  teamNums: Record<string | number, number> | null | undefined;
  canPrev?: boolean;
  canNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  /** Open team xEO list when a side / collective EO is clicked */
  onTeamClick?: (teamName: string) => void;
  className?: string;
}

function loadSortPref(): GwFixtureSort {
  try {
    const v = localStorage.getItem(SORT_PREF_KEY);
    if (v === 'xeo' || v === 'time') return v;
  } catch {
    /* ignore */
  }
  return 'time';
}

function FdrTeamName({
  name,
  label,
  getColor,
  align,
  onClick,
}: {
  name: string;
  label: string | null;
  getColor: Props['getColor'];
  align: 'left' | 'right';
  onClick?: () => void;
}) {
  const c = label ? getColor(label) : null;
  const Comp = onClick ? 'button' : 'span';
  return (
    <Comp
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'block truncate text-[11px] sm:text-[12px] leading-tight rounded-sm px-1 py-0.5 max-w-full',
        align === 'right' ? 'text-right' : 'text-left',
        !c && 'font-normal text-foreground',
        onClick && 'cursor-pointer hover:opacity-90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'
      )}
      style={
        c
          ? { background: c.color, color: c.text, fontWeight: 600 }
          : undefined
      }
      title={c ? `FDR ${c.d}` : name}
    >
      {name}
    </Comp>
  );
}

function FixtureRow({
  row,
  predictedEos,
  getColor,
  onTeamClick,
}: {
  row: GwFixtureRow;
  predictedEos: Props['predictedEos'];
  getColor: Props['getColor'];
  onTeamClick?: (teamName: string) => void;
}) {
  const clickHome = onTeamClick && predictedEos ? () => onTeamClick(row.home) : undefined;
  const clickAway = onTeamClick && predictedEos ? () => onTeamClick(row.away) : undefined;

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-1.5 py-1.5 border-b border-border/60 last:border-0">
      {/* Home */}
      <div className="min-w-0 flex flex-col items-end gap-0.5">
        <div className="flex items-center justify-end gap-1.5 min-w-0 w-full">
          <FdrTeamName
            name={row.home}
            label={row.homeFdrLabel}
            getColor={getColor}
            align="right"
            onClick={clickHome}
          />
          <img
            src={clubCrestUri(row.homeId)}
            alt=""
            className={cn('h-5 w-5 object-contain shrink-0', clickHome && 'cursor-pointer')}
            onClick={clickHome}
          />
        </div>
        {predictedEos && (
          <button
            type="button"
            className={cn(
              'text-[9px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400 pr-6',
              clickHome && 'cursor-pointer hover:underline'
            )}
            onClick={clickHome}
          >
            {formatXEoPct(row.homeXEoFrac)}
          </button>
        )}
      </div>

      {/* Time */}
      <div className="shrink-0 w-12 text-center font-bold tabular-nums text-sm text-foreground">
        {formatKickoffTime(row.kickoffMs ?? row.kickoffIso)}
      </div>

      {/* Away */}
      <div className="min-w-0 flex flex-col items-start gap-0.5">
        <div className="flex items-center justify-start gap-1.5 min-w-0 w-full">
          <img
            src={clubCrestUri(row.awayId)}
            alt=""
            className={cn('h-5 w-5 object-contain shrink-0', clickAway && 'cursor-pointer')}
            onClick={clickAway}
          />
          <FdrTeamName
            name={row.away}
            label={row.awayFdrLabel}
            getColor={getColor}
            align="left"
            onClick={clickAway}
          />
        </div>
        {predictedEos && (
          <button
            type="button"
            className={cn(
              'text-[9px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400 pl-6',
              clickAway && 'cursor-pointer hover:underline'
            )}
            onClick={clickAway}
          >
            {formatXEoPct(row.awayXEoFrac)}
          </button>
        )}
      </div>
    </div>
  );
}

export function GwFixturesPanel({
  gw,
  fixturesNames,
  fdr,
  getColor,
  predictedEos,
  teamNameByPid,
  teamNums,
  canPrev = false,
  canNext = false,
  onPrev,
  onNext,
  onTeamClick,
  className,
}: Props) {
  const { t } = useLanguage();
  const [sort, setSort] = useState<GwFixtureSort>(loadSortPref);
  const [kickoffs, setKickoffs] = useState<KickoffsFile | null>(null);

  useEffect(() => {
    let cancelled = false;
    const apply = (data: KickoffsFile) => {
      if (!cancelled) setKickoffs(data);
    };
    loadFixtureKickoffs(apply).then(apply);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_PREF_KEY, sort);
    } catch {
      /* ignore */
    }
  }, [sort]);

  const rows = useMemo(() => {
    if (gw == null) return [];
    const built = buildGwFixtureRows({
      gw,
      fixturesNames,
      fdr,
      kickoffs,
      predictedEos,
      teamNameByPid,
      teamNums,
    });
    return sortGwFixtures(built, sort);
  }, [gw, fixturesNames, fdr, kickoffs, predictedEos, teamNameByPid, teamNums, sort]);

  const groups = useMemo(() => {
    if (sort === 'xeo') {
      return [{ dateKey: 'all', dateLabel: '', rows }];
    }
    return groupFixturesByDate(rows);
  }, [rows, sort]);

  if (gw == null) return null;

  return (
    <div
      className={cn(
        'rounded-xl border bg-card flex flex-col',
        className
      )}
    >
      <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 py-2 border-b">
        <div className="min-w-0">
          <p className="text-xs font-bold truncate">
            {t('planner.gwFixtures').replace('{{gw}}', String(gw))}
          </p>
          <p className="text-[10px] text-muted-foreground">{t('planner.sideXEo')}</p>
        </div>
        <select
          className="h-7 shrink-0 rounded-md border bg-background px-1.5 text-[10px] font-semibold max-w-[42%]"
          value={sort}
          onChange={(e) => setSort(e.target.value as GwFixtureSort)}
          aria-label={t('planner.sortFixtures')}
        >
          <option value="time">{t('planner.sortByTime')}</option>
          <option value="xeo">{t('planner.sortByXEo')}</option>
        </select>
      </div>

      {(onPrev || onNext) && (
        <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 border-b">
          <button
            type="button"
            className="flex-1 h-7 rounded-md border bg-background text-[10px] font-semibold disabled:opacity-40"
            disabled={!canPrev}
            onClick={onPrev}
          >
            {t('planner.previous')}
          </button>
          <button
            type="button"
            className="flex-1 h-7 rounded-md border bg-background text-[10px] font-semibold disabled:opacity-40"
            disabled={!canNext}
            onClick={onNext}
          >
            {t('planner.next')}
          </button>
        </div>
      )}

      {!rows.length ? (
        <p className="px-3 py-6 text-center text-xs text-muted-foreground">
          {t('planner.noGwFixtures')}
        </p>
      ) : (
        <div className="px-2 pb-2">
          {groups.map((g) => (
            <div key={g.dateKey} className="pt-1.5 first:pt-1">
              {g.dateLabel ? (
                <p className="px-0.5 pb-0.5 text-[11px] font-bold text-foreground/90">
                  {g.dateLabel}
                </p>
              ) : null}
              <div className="min-w-0">
                {g.rows.map((row) => (
                  <FixtureRow
                    key={row.id}
                    row={row}
                    predictedEos={predictedEos}
                    getColor={getColor}
                    onTeamClick={onTeamClick}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
