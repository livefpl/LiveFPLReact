import { useEffect, useMemo, useState } from 'react';
import { Crown, Scale } from 'lucide-react';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import {
  POS_NAME,
  buildStatDefs,
  clubCrestUri,
  formatStatCell,
  isPer90Key,
  isRankableExtKey,
  prettyStatName,
  shortFixture,
} from '@/services/planner-engine';
import { nextFixtures } from '@/services/planner-fixtures';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/contexts/LanguageContext';

interface Props {
  planner: UsePlannerReturn;
  fixtureOpts: Parameters<typeof nextFixtures>[2];
  getDifficulty: (label: string) => number;
  open: boolean;
  initialA?: number | null;
  initialB?: number | null;
  onClose: () => void;
}

const RADAR_PREF_KEY = 'compare_radar_keys_v4';
const MAX_AXES = 7;
const DEFAULT_RADAR_KEYS = [
  'goals_scored',
  'assists',
  'now_cost',
  'total_points',
  'form',
  'expected_goals_per_90',
  'defensive_contribution_per_90',
];

/** Stats where a lower raw value is better when crowning a winner. */
const LOWER_IS_BETTER = /^(now_?cost|costs?|price|goals_conceded|expected_goals_conceded|xgc|yellow_cards|red_cards|own_goals|penalties_missed)/i;

function loadRadarKeys(catalog: string[]): string[] {
  try {
    const raw = localStorage.getItem(RADAR_PREF_KEY);
    if (!raw) return DEFAULT_RADAR_KEYS.filter((k) => catalog.includes(k)).slice(0, MAX_AXES);
    const saved = JSON.parse(raw) as string[];
    const filtered = saved.filter((k) => catalog.includes(k));
    return (filtered.length ? filtered : DEFAULT_RADAR_KEYS.filter((k) => catalog.includes(k))).slice(0, MAX_AXES);
  } catch {
    return DEFAULT_RADAR_KEYS.filter((k) => catalog.includes(k)).slice(0, MAX_AXES);
  }
}

function minutesOf(row: Record<string, unknown> | null | undefined): number {
  const n = Number(row?.minutes ?? row?.mins ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function resolveKey(friendly: string, rowA: Record<string, unknown> | null, rowB: Record<string, unknown> | null): string {
  const aliases: Record<string, string[]> = {
    goals_scored: ['goals_scored', 'goals', 'npg'],
    assists: ['assists'],
    now_cost: ['now_cost', 'price', 'costs'],
    total_points: ['total_points', 'points'],
    form: ['form', 'forms'],
    expected_goals_per_90: ['expected_goals_per_90', 'xg_per_90', 'xg_per90', 'npxg_per_90'],
    defensive_contribution_per_90: ['defensive_contribution_per_90', 'defcon_per_90', 'defcon_per90'],
  };
  const cands = aliases[friendly] || [friendly];
  for (const k of cands) {
    if (rowA && k in rowA) return k;
    if (rowB && k in rowB) return k;
  }
  return cands[0];
}

function winnerOf(key: string, a: unknown, b: unknown): 'a' | 'b' | null {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isFinite(na) || !Number.isFinite(nb) || na === nb) return null;
  const lowerBetter = LOWER_IS_BETTER.test(key);
  if (lowerBetter) return na < nb ? 'a' : 'b';
  return na > nb ? 'a' : 'b';
}

export function PlayerCompareModal({
  planner: p,
  fixtureOpts,
  getDifficulty,
  open,
  initialA,
  initialB,
  onClose,
}: Props) {
  const { t } = useLanguage();
  const [pidA, setPidA] = useState<number | null>(null);
  const [pidB, setPidB] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<number | null>(null);
  const [teamFilter, setTeamFilter] = useState<string | null>(null);
  const [radarKeys, setRadarKeys] = useState<string[]>(DEFAULT_RADAR_KEYS);
  const [radarHydrated, setRadarHydrated] = useState(false);
  const [radarPickerOpen, setRadarPickerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPidA(initialA ?? null);
    setPidB(initialB ?? null);
    setSearch('');
    setTeamFilter(null);
    setPosFilter(initialA != null ? Number(p.types?.[initialA] || 0) || null : null);
  }, [open, initialA, initialB, p.types]);

  useEffect(() => {
    if (pidA == null || pidB == null) return;
    setSearch('');
    setPosFilter(null);
    setTeamFilter(null);
  }, [pidA, pidB]);

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.entries(p.players || {})
      .map(([id, name]) => {
        const pid = Number(id);
        const row = p.extendedInfo?.[id] as Record<string, unknown> | undefined;
        return {
          pid,
          name: String(name),
          pos: Number(p.types?.[pid] || 0),
          team: p.teamOf(pid) || '',
          points: Number(row?.total_points || 0),
        };
      })
      .filter(
        (x) =>
          x.pid !== pidA &&
          x.pid !== pidB &&
          (posFilter == null || x.pos === posFilter) &&
          (teamFilter == null || x.team === teamFilter) &&
          (!q || x.name.toLowerCase().includes(q) || x.team.toLowerCase().includes(q))
      )
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
      .slice(0, 100);
  }, [p, pidA, pidB, posFilter, teamFilter, search]);

  const teams = useMemo(
    () =>
      Array.from(
        new Set(
          Object.keys(p.players || {})
            .map((id) => p.teamOf(Number(id)))
            .filter(Boolean) as string[]
        )
      ).sort(),
    [p]
  );

  const rowA = (pidA != null ? p.extendedInfo?.[String(pidA)] : null) as Record<string, unknown> | null;
  const rowB = (pidB != null ? p.extendedInfo?.[String(pidB)] : null) as Record<string, unknown> | null;

  const radarCatalog = useMemo(() => {
    const set = new Set<string>();
    for (const row of Object.values(p.extendedInfo || {})) {
      if (!row || typeof row !== 'object') continue;
      for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
        if (isRankableExtKey(k, v)) set.add(k);
      }
    }
    return Array.from(set).sort((a, b) => prettyStatName(a).localeCompare(prettyStatName(b)));
  }, [p.extendedInfo]);

  useEffect(() => {
    if (!radarCatalog.length) return;
    setRadarKeys(loadRadarKeys(radarCatalog));
    setRadarHydrated(true);
  }, [radarCatalog]);

  useEffect(() => {
    if (!radarHydrated) return;
    try {
      localStorage.setItem(RADAR_PREF_KEY, JSON.stringify(radarKeys));
    } catch {
      /* ignore */
    }
  }, [radarKeys, radarHydrated]);

  const statDefs = useMemo(() => buildStatDefs(p.extendedInfo), [p.extendedInfo]);
  const comparisonRows = useMemo(() => {
    if (!rowA || !rowB) return [];
    return statDefs
      .filter(({ key }) => key !== 'predicted_eo' && !/known.?name/i.test(key))
      .map(({ key }) => ({ key, a: rowA[key], b: rowB[key] }))
      .filter(({ key, a, b }) => {
        if (a == null && b == null) return false;
        if (Number(a) === 0 && Number(b) === 0) return false;
        // Drop non-numeric name-like leftovers
        if (!Number.isFinite(Number(a)) && !Number.isFinite(Number(b))) return false;
        if (/name/i.test(key) && !/goals|assists|form|points/i.test(key)) return false;
        return true;
      });
  }, [rowA, rowB, statDefs]);

  const fixturesFor = (pid: number | null) => {
    if (pid == null || p.gw == null) return [];
    return nextFixtures(pid, p.gw, fixtureOpts)
      .flatMap((g) => (g.isBlank ? [] : g.fixtures.map((f) => ({ ...f, gw: g.gw }))))
      .slice(0, 5);
  };
  const fixturesA = fixturesFor(pidA);
  const fixturesB = fixturesFor(pidB);
  const easeA = fixturesA.reduce((sum, f) => sum + getDifficulty(f.label), 0);
  const easeB = fixturesB.reduce((sum, f) => sum + getDifficulty(f.label), 0);

  const globalMaxByMetric = useMemo(() => {
    const overall: Record<string, number> = {};
    for (const row of Object.values(p.extendedInfo || {})) {
      if (!row || typeof row !== 'object') continue;
      const mins = minutesOf(row as Record<string, unknown>);
      for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
        if (isPer90Key(k) && mins < 180) continue;
        const num = Number(v);
        if (!Number.isFinite(num)) continue;
        overall[k] = Math.max(overall[k] || 0, num);
      }
    }
    return overall;
  }, [p.extendedInfo]);

  const radar = useMemo(() => {
    if (!rowA || !rowB || !radarKeys.length) return null;
    const concrete = radarKeys.map((friendly) => ({
      friendly,
      metric: resolveKey(friendly, rowA, rowB),
    }));
    const cx = 120;
    const cy = 105;
    const radius = 72;
    const n = Math.max(3, concrete.length);
    const vals = (row: Record<string, unknown>) =>
      concrete.map(({ metric }, i) => {
        const raw = Math.max(0, Number(row[metric] || 0));
        const maxv = Math.max(globalMaxByMetric[metric] || 0, 1e-9);
        const value = Math.max(0.08, Math.min(1, raw / maxv));
        const angle = -Math.PI / 2 + (i * Math.PI * 2) / n;
        return `${cx + Math.cos(angle) * radius * value},${cy + Math.sin(angle) * radius * value}`;
      }).join(' ');
    const axes = concrete.map(({ friendly, metric }, i) => {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / n;
      return {
        key: metric,
        label: prettyStatName(friendly).replace('Expected ', 'x').slice(0, 14),
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        lx: cx + Math.cos(angle) * (radius + 22),
        ly: cy + Math.sin(angle) * (radius + 22),
      };
    });
    return { cx, cy, axes, a: vals(rowA), b: vals(rowB) };
  }, [rowA, rowB, radarKeys, globalMaxByMetric]);

  const removeRadarKey = (key: string) => setRadarKeys((keys) => keys.filter((k) => k !== key));
  const addRadarKey = (key: string) => {
    setRadarKeys((keys) => {
      if (keys.includes(key)) return keys;
      if (keys.length < MAX_AXES) return [...keys, key];
      return [...keys.slice(1), key];
    });
    setRadarPickerOpen(false);
  };

  const choose = (pid: number) => {
    if (pidA == null) setPidA(pid);
    else setPidB(pid);
  };

  return (
    <>
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-3xl h-[86vh] max-h-[86vh] flex flex-col overflow-hidden gap-2">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Scale className="h-5 w-5" /> {t('planner.comparePlayers')}
          </DialogTitle>
        </DialogHeader>

        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('planner.searchCompare')}
          className="h-9"
        />
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[null, 1, 2, 3, 4].map((pos) => (
            <Button
              key={pos ?? 'all'}
              size="sm"
              variant={posFilter === pos ? 'default' : 'outline'}
              className="h-7 rounded-full"
              onClick={() => setPosFilter(pos)}
            >
              {pos == null ? 'All' : POS_NAME[pos]}
            </Button>
          ))}
          <select
            className="h-7 rounded-full border bg-background px-2 text-xs"
            value={teamFilter || ''}
            onChange={(e) => setTeamFilter(e.target.value || null)}
          >
            <option value="">{t('planner.allTeams')}</option>
            {teams.map((team) => (
              <option key={team}>{team}</option>
            ))}
          </select>
        </div>

        {(pidA == null || pidB == null || search || posFilter != null || teamFilter != null) && (
          <div className="max-h-40 overflow-y-auto rounded-lg border">
            {candidates.map((x) => (
              <div key={x.pid} className="flex items-center gap-2 border-b px-2 py-1.5 last:border-0">
                <img
                  src={clubCrestUri(p.teamNumsMap?.[x.pid] || 1)}
                  alt=""
                  className="h-5 w-5 object-contain"
                />
                <span className="flex-1 truncate text-xs font-semibold">
                  {x.name} · {POS_NAME[x.pos]} · {x.team}
                </span>
                <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setPidA(x.pid)}>
                  {t('planner.setA')}
                </Button>
                <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setPidB(x.pid)}>
                  {t('planner.setB')}
                </Button>
                <button type="button" className="sr-only" onClick={() => choose(x.pid)}>
                  Choose
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-[1fr_auto_1fr] items-center border-y py-2">
          <button type="button" className="text-right pr-3 min-w-0" onClick={() => setPidA(null)}>
            <span className="block truncate font-black">
              {pidA ? p.players?.[pidA] : t('planner.pickPlayer')}
            </span>
            <span className="text-[10px] text-muted-foreground">{t('planner.playerA')}</span>
          </button>
          <span className="text-xs text-muted-foreground">VS</span>
          <button type="button" className="text-left pl-3 min-w-0" onClick={() => setPidB(null)}>
            <span className="block truncate font-black">
              {pidB ? p.players?.[pidB] : t('planner.pickPlayer')}
            </span>
            <span className="text-[10px] text-muted-foreground">{t('planner.playerB')}</span>
          </button>
        </div>

        {pidA && pidB ? (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pb-2">
            {radar && (
              <div className="flex flex-col items-center rounded-xl border bg-card py-2 px-2">
                <div className="w-full flex items-center justify-between px-1 mb-1">
                  <span className="text-[11px] text-muted-foreground">{t('planner.normalizedStats')}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-primary"
                    onClick={() => setRadarPickerOpen(true)}
                  >
                    {t('planner.editStats')}
                  </Button>
                </div>
                <svg viewBox="0 0 240 210" className="w-full max-w-[330px]">
                  {radar.axes.map((axis) => (
                    <line
                      key={axis.key}
                      x1={radar.cx}
                      y1={radar.cy}
                      x2={axis.x}
                      y2={axis.y}
                      stroke="currentColor"
                      opacity=".2"
                    />
                  ))}
                  {[0.33, 0.66, 1].map((scale) => (
                    <polygon
                      key={scale}
                      points={radar.axes
                        .map(
                          (a) =>
                            `${radar.cx + (a.x - radar.cx) * scale},${radar.cy + (a.y - radar.cy) * scale}`
                        )
                        .join(' ')}
                      fill="none"
                      stroke="currentColor"
                      opacity=".14"
                    />
                  ))}
                  <polygon points={radar.a} fill="rgba(34,197,94,.22)" stroke="#22c55e" strokeWidth="2" />
                  <polygon points={radar.b} fill="rgba(59,130,246,.18)" stroke="#3b82f6" strokeWidth="2" />
                  {radar.axes.map((axis) => (
                    <text
                      key={`l-${axis.key}`}
                      x={axis.lx}
                      y={axis.ly}
                      textAnchor="middle"
                      fontSize="8"
                      fill="currentColor"
                    >
                      {axis.label}
                    </text>
                  ))}
                </svg>
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-2 text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-emerald-500" />
                    <span className="truncate">{p.players?.[pidA]}</span>
                  </span>
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-blue-500" />
                    <span className="truncate">{p.players?.[pidB]}</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 justify-center mt-2 px-1">
                  {radarKeys.map((k) => (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold bg-background"
                    >
                      {prettyStatName(k)}
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground leading-none"
                        onClick={() => removeRadarKey(k)}
                        aria-label={`Remove ${prettyStatName(k)}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {radarKeys.length < MAX_AXES && (
                    <button
                      type="button"
                      className="rounded-full border px-2 py-0.5 text-[10px] font-bold text-primary"
                      onClick={() => setRadarPickerOpen(true)}
                    >
                      {t('planner.addStat')}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="rounded-xl border p-3">
              <p className="text-center text-xs font-bold text-muted-foreground mb-2">
                {t('planner.fixturesNextFive')}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { pid: pidA, fixtures: fixturesA, ease: easeA },
                  { pid: pidB, fixtures: fixturesB, ease: easeB },
                ].map((side) => (
                  <div key={side.pid}>
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                      <span className="truncate">{p.players?.[side.pid]}</span>
                      {side.ease === Math.min(easeA, easeB) && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[9px]">{t('planner.easier')}</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {side.fixtures.map((f, i) => {
                        const difficulty = getDifficulty(f.label);
                        return (
                          <span
                            key={`${f.gw}-${i}`}
                            className="flex items-center gap-1 rounded-full border px-2 py-1 text-[10px]"
                          >
                            {shortFixture(f.label)}
                            <b
                              className="rounded-full px-1"
                              style={{ background: f.color, color: f.textColor }}
                            >
                              {difficulty}
                            </b>
                          </span>
                        );
                      })}
                    </div>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {t('planner.easeScore')}: {side.ease} ({t('planner.lowerEasier')})
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border">
              <table className="w-full table-fixed text-[11px]">
                <colgroup>
                  <col className="w-[42%]" />
                  <col className="w-[29%]" />
                  <col className="w-[29%]" />
                </colgroup>
                <thead className="sticky top-0 z-10 bg-background shadow-[0_1px_0_hsl(var(--border))]">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-bold">Stat</th>
                    <th className="px-1.5 py-1.5 text-right font-bold text-emerald-500">
                      <span className="block truncate">{p.players?.[pidA]}</span>
                    </th>
                    <th className="px-1.5 py-1.5 text-right font-bold text-blue-500">
                      <span className="block truncate">{p.players?.[pidB]}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map(({ key, a, b }) => {
                    const win = winnerOf(key, a, b);
                    return (
                      <tr key={key} className="border-t">
                        <td className="px-2 py-1 font-semibold">
                          <span className="block truncate" title={prettyStatName(key)}>
                            {prettyStatName(key)}
                          </span>
                        </td>
                        <td
                          className={
                            win === 'a'
                              ? 'px-1.5 py-1 text-right tabular-nums font-extrabold text-emerald-600 dark:text-emerald-400'
                              : 'px-1.5 py-1 text-right tabular-nums text-muted-foreground'
                          }
                        >
                          <span className="inline-flex items-center justify-end gap-0.5 max-w-full">
                            {win === 'a' && <Crown className="h-3 w-3 shrink-0 text-amber-500" />}
                            <span className="truncate">{formatStatCell(key, a)}</span>
                          </span>
                        </td>
                        <td
                          className={
                            win === 'b'
                              ? 'px-1.5 py-1 text-right tabular-nums font-extrabold text-blue-600 dark:text-blue-400'
                              : 'px-1.5 py-1 text-right tabular-nums text-muted-foreground'
                          }
                        >
                          <span className="inline-flex items-center justify-end gap-0.5 max-w-full">
                            {win === 'b' && <Crown className="h-3 w-3 shrink-0 text-amber-500" />}
                            <span className="truncate">{formatStatCell(key, b)}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('planner.pickBoth')}</p>
        )}
      </DialogContent>
    </Dialog>

    <Dialog open={radarPickerOpen} onOpenChange={setRadarPickerOpen}>
      <DialogContent className="max-w-sm max-h-[70vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-base">{t('planner.chooseStat')}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1">
          {radarCatalog.map((k) => {
            const active = radarKeys.includes(k);
            return (
              <button
                key={k}
                type="button"
                disabled={active}
                className={
                  active
                    ? 'w-full text-left px-2 py-2 text-sm text-muted-foreground'
                    : 'w-full text-left px-2 py-2 text-sm hover:bg-accent/50 rounded'
                }
                onClick={() => addRadarKey(k)}
              >
                {prettyStatName(k)}
              </button>
            );
          })}
        </div>
        <Button variant="outline" onClick={() => setRadarPickerOpen(false)}>
          {t('planner.done')}
        </Button>
      </DialogContent>
    </Dialog>
    </>
  );
}
