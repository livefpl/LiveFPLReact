/**
 * All-players stats table — port of the mobile AllPlayersStatsModal.
 * Sortable columns, editable/orderable column set (persisted), position pills,
 * team filter and search, with a sticky player column.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  POS_NAME,
  clubCrestUri,
  formatStatCell,
  isRankableExtKey,
  prettyStatName,
  shortHeaderFor,
} from '@/services/planner-engine';
import { lsGet, lsSet } from '@/services/planner-storage';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import { ChevronDown, ChevronUp, Columns3, Search, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const COLS_KEY = 'planner_allstats_columns_v1';
const DEFAULT_COLS = [
  'now_cost',
  'total_points',
  'selected_by_percent',
  'goals_scored',
  'assists',
  'form',
  'minutes',
  'xg_per90',
  'defcon_per90',
];

interface StatRow {
  pid: number;
  type: number | null;
  name: string;
  teamNum: number | null;
  teamName: string;
  r: Record<string, unknown>;
}

interface Props {
  planner: UsePlannerReturn;
  open: boolean;
  onClose: () => void;
  onOpenPlayerInfo: (pid: number) => void;
}

export function AllPlayersStatsModal({ planner: p, open, onClose, onOpenPlayerInfo }: Props) {
  const [columns, setColumns] = useState<string[]>(DEFAULT_COLS);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sortKey, setSortKey] = useState('total_points');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [posFilter, setPosFilter] = useState<number | null>(null);
  const [teamFilter, setTeamFilter] = useState<number | null>(null);
  const [q, setQ] = useState('');

  const catalog = useMemo(() => {
    const out = new Set<string>();
    for (const row of Object.values(p.extendedInfo || {})) {
      if (!row || typeof row !== 'object') continue;
      for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
        if (isRankableExtKey(k, v)) out.add(k);
      }
    }
    out.add('now_cost');
    return Array.from(out).sort();
  }, [p.extendedInfo]);

  useEffect(() => {
    if (!catalog.length) return;
    const defaults = DEFAULT_COLS.filter((k) => catalog.includes(k));
    let wanted: string[] = [];
    try {
      const raw = lsGet(COLS_KEY);
      if (raw) wanted = (JSON.parse(raw) as string[]).filter((k) => catalog.includes(k));
    } catch {
      /* ignore */
    }
    if (!wanted.length) {
      if (defaults.length) setColumns(defaults);
      return;
    }
    if (wanted.length >= defaults.length) {
      setColumns(wanted);
      return;
    }
    const merged = wanted.slice();
    for (const k of defaults) if (!merged.includes(k)) merged.push(k);
    setColumns(merged);
  }, [catalog]);

  useEffect(() => {
    if (!columns.length) return;
    lsSet(COLS_KEY, JSON.stringify(columns));
  }, [columns]);

  const toggleCol = useCallback((k: string) => {
    setColumns((cols) => (cols.includes(k) ? cols.filter((x) => x !== k) : [...cols, k]));
  }, []);
  const removeCol = useCallback((k: string) => {
    setColumns((cols) => (cols.length <= 1 ? cols : cols.filter((x) => x !== k)));
  }, []);
  const moveCol = useCallback((k: string, dir: -1 | 1) => {
    setColumns((cols) => {
      const idx = cols.indexOf(k);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= cols.length) return cols;
      const next = cols.slice();
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  }, []);
  const setSort = useCallback((k: string) => {
    setSortKey((prev) => {
      if (k === prev) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        return prev;
      }
      setSortDir('desc');
      return k;
    });
  }, []);

  const allRows = useMemo<StatRow[]>(() => {
    const rows: StatRow[] = [];
    for (const [pidStr, raw] of Object.entries(p.extendedInfo || {})) {
      const pid = Number(pidStr);
      if (!Number.isFinite(pid) || !raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      if (String(r.status || '') === 'u') continue;
      rows.push({
        pid,
        type: Number(p.types?.[pid]) || Number(r.element_type) || null,
        name: p.players?.[pid] || String(r.web_name || pid),
        teamNum: Number(p.teamNumsMap?.[pid] ?? r.team ?? 0) || null,
        teamName: p.teamOf(pid) || '',
        r,
      });
    }
    return rows;
  }, [p]);

  const teamOptions = useMemo(() => {
    const m = new Map<number, string>();
    for (const r of allRows) if (r.teamNum != null && !m.has(r.teamNum)) m.set(r.teamNum, r.teamName);
    return Array.from(m.entries()).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  }, [allRows]);

  const valueFor = useCallback((row: StatRow, key: string) => {
    let v = row.r?.[key];
    if (v == null) {
      const lower = key.toLowerCase();
      const alt = Object.keys(row.r || {}).find((k) => k.toLowerCase() === lower);
      if (alt) v = row.r[alt];
    }
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }, []);

  const sorted = useMemo(() => {
    const qn = q.trim().toLowerCase();
    const filtered = allRows.filter((x) => {
      if (posFilter != null && x.type !== posFilter) return false;
      if (teamFilter != null && x.teamNum !== teamFilter) return false;
      if (qn && !x.name.toLowerCase().includes(qn)) return false;
      return true;
    });
    filtered.sort((a, b) => {
      const va = valueFor(a, sortKey);
      const vb = valueFor(b, sortKey);
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return filtered.slice(0, 500);
  }, [allRows, posFilter, teamFilter, q, sortKey, sortDir, valueFor]);

  const teamLabel =
    teamFilter == null ? 'All teams' : teamOptions.find(([n]) => n === teamFilter)?.[1] || 'All teams';

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-4xl h-[88vh] max-h-[88vh] flex flex-col gap-2 overflow-hidden">
          <DialogHeader className="space-y-0">
            <DialogTitle className="flex items-center justify-between gap-2 pr-6">
              <span className="text-base">Stats</span>
              <div className="flex items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                      <Shield className="h-3.5 w-3.5" />
                      <span className="truncate max-w-[110px]">{teamLabel}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
                    <DropdownMenuItem onSelect={() => setTeamFilter(null)}>All teams</DropdownMenuItem>
                    {teamOptions.map(([num, label]) => (
                      <DropdownMenuItem key={num} onSelect={() => setTeamFilter(num)}>
                        {label || `Team ${num}`}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  onClick={() => setPickerOpen(true)}
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  Columns
                </Button>
              </div>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-1.5">
            {([null, 1, 2, 3, 4] as (number | null)[]).map((pos) => (
              <Button
                key={pos == null ? 'all' : pos}
                size="sm"
                variant={posFilter === pos ? 'default' : 'outline'}
                className="h-7 px-3 text-xs rounded-full"
                onClick={() => setPosFilter(pos)}
              >
                {pos == null ? 'All' : POS_NAME[pos]}
              </Button>
            ))}
            <div className="relative flex-1 min-w-[140px]">
              <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                className="pl-7 h-8 text-xs"
                placeholder="Search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 min-w-0 overflow-auto overscroll-contain border rounded-lg">
            <table className="text-xs border-collapse min-w-max">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="sticky left-0 z-30 bg-background border-b border-r px-2 py-1.5 text-left w-[130px] min-w-[130px] text-[10px] font-bold text-muted-foreground">
                    Player
                  </th>
                  {columns.map((k) => {
                    const active = k === sortKey;
                    return (
                      <th
                        key={k}
                        className="bg-background border-b px-1 py-1.5 min-w-[52px] text-center align-middle"
                        title={prettyStatName(k)}
                      >
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            className={cn(
                              'truncate hover:underline',
                              active ? 'font-extrabold' : 'font-bold'
                            )}
                            onClick={() => setSort(k)}
                          >
                            {shortHeaderFor(k)}
                            {active ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                          </button>
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-foreground leading-none"
                            title="Remove column"
                            onClick={() => removeCol(k)}
                          >
                            ×
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sorted.map((row) => (
                  <tr key={row.pid} className="border-b border-border/40">
                    <td className="sticky left-0 z-10 bg-background border-r px-2 py-1 w-[130px] min-w-[130px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <img
                          src={clubCrestUri(row.teamNum || 1)}
                          alt=""
                          className="h-4 w-4 shrink-0 object-contain"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{row.name}</div>
                          <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                            <span>{POS_NAME[row.type || 0] || '?'}</span>
                            <button
                              type="button"
                              className="h-4 w-4 rounded-full border text-[9px] font-serif italic leading-none hover:bg-accent"
                              title="Player info"
                              onClick={() => onOpenPlayerInfo(row.pid)}
                            >
                              i
                            </button>
                          </div>
                        </div>
                      </div>
                    </td>
                    {columns.map((k) => (
                      <td key={k} className="px-1 py-1 text-center tabular-nums min-w-[52px]">
                        {formatStatCell(k, valueFor(row, k))}
                      </td>
                    ))}
                  </tr>
                ))}
                {!sorted.length && (
                  <tr>
                    <td
                      colSpan={columns.length + 1}
                      className="py-8 text-center text-muted-foreground"
                    >
                      No players match your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-sm max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base">Active columns (order)</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[30vh] -mx-1">
            <div className="px-1">
              {columns.map((k, idx) => (
                <div key={`active-${k}`} className="flex items-center gap-1 py-1">
                  <span className="flex-1 truncate text-sm">{prettyStatName(k)}</span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6"
                    disabled={idx === 0}
                    onClick={() => moveCol(k, -1)}
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6"
                    disabled={idx === columns.length - 1}
                    onClick={() => moveCol(k, 1)}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px] text-destructive"
                    disabled={columns.length <= 1}
                    onClick={() => removeCol(k)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          </ScrollArea>
          <p className="text-sm font-semibold">Add more columns</p>
          <ScrollArea className="max-h-[30vh] -mx-1">
            <div className="px-1">
              {catalog
                .filter((k) => !columns.includes(k))
                .map((k) => (
                  <button
                    key={`avail-${k}`}
                    type="button"
                    className="w-full flex items-center gap-2 py-1 text-left hover:bg-accent/50 rounded px-1"
                    onClick={() => toggleCol(k)}
                  >
                    <span className="flex-1 truncate text-sm">{prettyStatName(k)}</span>
                    <span className="text-primary font-bold">+</span>
                  </button>
                ))}
            </div>
          </ScrollArea>
          <Button variant="outline" onClick={() => setPickerOpen(false)}>
            Done
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
