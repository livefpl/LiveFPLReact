/**
 * Transfer market — port of the mobile TransferMarketModal.
 * Same filters (search / affordable / team / stat sort / direction), same row anatomy
 * (actions, crest, flag, name, pos, price, 5 GW fixture chips, xEO chip, sorted-stat value).
 */

import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  POS_NAME,
  buildStatDefs,
  clubCrestUri,
  displayMoney,
  getMinutesExt,
  isPer90Key,
  sellPrice,
  statusMeta,
} from '@/services/planner-engine';
import { nextFixtures, tinyFixture, type GwFixtures } from '@/services/planner-fixtures';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import { ArrowDown, ArrowUp, Plus, Scale, Search, Shield, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface MarketRow {
  id: number;
  name: string;
  pos: number;
  price: number;
  teamName: string;
  status: string;
  flag: { color: string; label: string | null } | null;
  fixtureGWs: GwFixtures[];
  predictedEo: number;
  limitHit: boolean;
  stats: Record<string, number>;
}

interface Props {
  planner: UsePlannerReturn;
  fixtureOpts: Parameters<typeof nextFixtures>[2];
  onOpenPlayerInfo: (pid: number) => void;
  onComparePlayers: (pidA: number, pidB: number) => void;
}

const formatEo = (v: number) => (v > 0 ? Math.round(v) : v.toFixed(1));

export function TransferMarketSheet({
  planner: p,
  fixtureOpts,
  onOpenPlayerInfo,
  onComparePlayers,
}: Props) {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState('total_points');
  const [sortDesc, setSortDesc] = useState(true);

  const current = p.current;
  const outId = p.transferMode?.outId ?? null;

  useEffect(() => {
    if (!p.marketOpen) {
      setSearch('');
      setTeamFilter(null);
    }
  }, [p.marketOpen]);

  const statDefs = useMemo(() => buildStatDefs(p.extendedInfo), [p.extendedInfo]);

  useEffect(() => {
    if (!statDefs.length) return;
    if (!statDefs.some((s) => s.key === sortKey)) setSortKey(statDefs[0].key);
  }, [statDefs, sortKey]);

  const sortLabel = statDefs.find((s) => s.key === sortKey)?.label ?? sortKey;

  const maxBudget = useMemo(() => {
    if (outId == null || !current) return 0;
    const override = current.sellOverrides?.[outId];
    const sell =
      typeof override === 'number'
        ? override
        : sellPrice(Number(p.costs?.[outId] || 0), Number(current.bought?.[outId] || 0));
    return Number(current.bank || 0) + sell;
  }, [outId, current, p.costs]);

  // Team counts excluding the outgoing player — used for the "3 per club" rule.
  const baseCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!current) return m;
    const picks = (current.picks || []).slice();
    const idx = outId == null ? -1 : picks.indexOf(outId);
    if (idx >= 0) picks.splice(idx, 1);
    for (const pid of picks) {
      const t = p.teamOf(pid);
      if (t) m.set(t, (m.get(t) || 0) + 1);
    }
    return m;
  }, [current, outId, p]);

  const baseList = useMemo<MarketRow[]>(() => {
    if (!p.marketOpen || !p.playersInfo || !current || outId == null || p.gw == null) return [];
    const effectivePos = Number(p.types?.[outId] ?? 0) || null;
    const owned = new Set(current.picks || []);
    const per90 = isPer90Key(sortKey);

    const rows: MarketRow[] = [];
    for (const [pidStr, name] of Object.entries(p.players || {})) {
      const pid = Number(pidStr);
      if (!Number.isFinite(pid)) continue;
      if (effectivePos && Number(p.types?.[pid]) !== effectivePos) continue;
      if (owned.has(pid)) continue;
      if (per90 && getMinutesExt(pid, p.extendedInfo) < 180) continue;

      const st = statusMeta(pid, p.extendedInfo);
      const extRow = (p.extendedInfo?.[pidStr] ?? p.extendedInfo?.[pid]) as
        Record<string, unknown> | undefined;

      const stats: Record<string, number> = {};
      for (const { key } of statDefs) {
        if (key === 'predicted_eo') continue;
        if (extRow && Object.prototype.hasOwnProperty.call(extRow, key)) {
          const v = Number(extRow[key]);
          stats[key] = Number.isFinite(v) ? v : 0;
        } else if (/^now_?cost$/i.test(key) || /price/i.test(key)) {
          stats[key] = Number(p.costs?.[pid] ?? 0);
        }
      }

      const eoRaw = Number(p.predictedEos?.[pidStr] ?? NaN);
      const teamName = p.teamOf(pid) || '';
      rows.push({
        id: pid,
        name: String(name),
        pos: Number(p.types?.[pid] || 0),
        price: Number(p.costs?.[pid] || 0),
        teamName,
        status: st.status,
        flag: st.flag,
        fixtureGWs: nextFixtures(pid, p.gw, fixtureOpts),
        predictedEo: Number.isFinite(eoRaw) ? eoRaw * 100 : -1,
        limitHit: !!teamName && (baseCounts.get(teamName) || 0) >= 3,
        stats,
      });
    }
    return rows;
  }, [p, current, outId, sortKey, statDefs, fixtureOpts, baseCounts]);

  const availableTeams = useMemo(
    () => Array.from(new Set(baseList.map((r) => r.teamName).filter(Boolean))).sort(),
    [baseList],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = baseList.filter((e) => {
      if (e.status === 'u') return false;
      if (p.affordableOnly && e.price > maxBudget) return false;
      if (teamFilter && e.teamName !== teamFilter) return false;
      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.teamName.toLowerCase().includes(q);
    });
    const valueOf = (r: MarketRow) =>
      sortKey === 'predicted_eo' ? r.predictedEo : Number(r.stats[sortKey] || 0);
    filtered.sort((a, b) => (sortDesc ? valueOf(b) - valueOf(a) : valueOf(a) - valueOf(b)));
    return filtered.slice(0, 400);
  }, [baseList, search, p.affordableOnly, maxBudget, teamFilter, sortKey, sortDesc]);

  const sortedValueText = (r: MarketRow) => {
    if (sortKey === 'predicted_eo') return r.predictedEo >= 0 ? `${formatEo(r.predictedEo)}%` : '—';
    const v = Number(r.stats[sortKey]);
    if (!Number.isFinite(v)) return '';
    if (/^now_?cost$/i.test(sortKey) || /price/i.test(sortKey)) return (v / 10).toFixed(1);
    return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, '');
  };

  return (
    <Sheet open={p.marketOpen} onOpenChange={(o) => !o && p.closeMarket()}>
      <SheetContent side="bottom" className="rounded-t-2xl h-[85vh] p-0">
        <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-0 p-4">
          <SheetHeader className="space-y-0">
            <SheetTitle className="text-base">Transfer in</SheetTitle>
          </SheetHeader>

          {outId != null && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Replacing {p.players?.[outId] || outId} — Budget {displayMoney(maxBudget)}
            </p>
          )}

          <div className="flex items-center gap-2 pt-2">
            <div className="relative flex-1">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8 h-9"
                placeholder="Search players…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-1.5 text-xs whitespace-nowrap">
              <Switch checked={p.affordableOnly} onCheckedChange={p.setAffordableOnly} />
              Affordable
            </label>
          </div>

          <div className="flex items-center justify-end gap-1.5 py-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-1 text-xs max-w-[45%]">
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{teamFilter ?? 'All teams'}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
                <DropdownMenuItem onSelect={() => setTeamFilter(null)}>All teams</DropdownMenuItem>
                {availableTeams.map((t) => (
                  <DropdownMenuItem key={t} onSelect={() => setTeamFilter(t)}>
                    {t}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-1 text-xs max-w-[45%]">
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{sortLabel}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
                {statDefs.map((s) => (
                  <DropdownMenuItem key={s.key} onSelect={() => setSortKey(s.key)}>
                    {s.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 shrink-0"
              title={sortDesc ? 'Descending' : 'Ascending'}
              onClick={() => setSortDesc((d) => !d)}
            >
              {sortDesc ? (
                <ArrowDown className="h-3.5 w-3.5" />
              ) : (
                <ArrowUp className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-3 -mx-1">
            <div className="px-1 pb-8">
              {rows.map((r) => (
                <div
                  key={r.id}
                  className={cn(
                    'flex items-start gap-2 border-b border-border/40 py-1.5 pr-1',
                    r.limitHit && 'opacity-45',
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        className="h-6 w-6 shrink-0 rounded-full border text-[11px] font-serif italic hover:bg-accent"
                        title="Player info"
                        onClick={() => onOpenPlayerInfo(r.id)}
                      >
                        i
                      </button>
                      <button
                        type="button"
                        className="h-6 w-6 shrink-0 rounded-full border hover:bg-accent flex items-center justify-center"
                        title={t('planner.comparePlayer')}
                        onClick={() => outId != null && onComparePlayers(outId, r.id)}
                      >
                        <Scale className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="h-6 w-6 shrink-0 rounded-full border hover:bg-accent disabled:opacity-40 flex items-center justify-center"
                        title="Transfer in"
                        disabled={r.limitHit}
                        onClick={() => !r.limitHit && p.doTransfer(r.id)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <img
                        src={clubCrestUri(p.teamNumsMap?.[r.id] || 1)}
                        alt=""
                        className="h-[18px] w-[18px] shrink-0 object-contain"
                      />
                      {r.flag && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: r.flag.color }}
                          title={r.flag.label ? `${r.flag.label}%` : 'Unavailable'}
                        />
                      )}
                      <button
                        type="button"
                        className="text-[13px] font-semibold truncate text-left hover:underline"
                        disabled={r.limitHit}
                        onClick={() => !r.limitHit && p.doTransfer(r.id)}
                      >
                        {r.name}
                      </button>
                      <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                        {` • ${POS_NAME[r.pos] || '—'} • ${displayMoney(r.price)}`}
                      </span>
                    </div>

                    {(!!r.fixtureGWs.length || r.predictedEo >= 0) && (
                    <div className="flex items-start gap-1.5 mt-1 pl-[82px]">
                        {r.fixtureGWs.slice(0, 5).map((g, gi) =>
                          g.isBlank ? (
                            <span
                              key={`${r.id}-g${gi}`}
                              className="min-w-[32px] rounded-md px-1 py-0.5 text-[8px] font-bold text-center bg-muted text-muted-foreground"
                            >
                              —
                            </span>
                          ) : (
                            <span
                              key={`${r.id}-g${gi}`}
                              className="flex flex-col gap-0.5 min-w-[32px]"
                            >
                              {g.fixtures.map((f, fi) => (
                                <span
                                  key={`${r.id}-g${gi}-f${fi}`}
                                  className="rounded-md px-1 py-0.5 text-[8px] font-bold text-center truncate"
                                  style={{
                                    background: f.color,
                                    color: f.textColor,
                                  }}
                                  title={f.label}
                                >
                                  {tinyFixture(f.label)}
                                </span>
                              ))}
                            </span>
                          ),
                        )}
                        {r.predictedEo >= 0 && (
                          <span className="rounded-md px-1 py-0.5 text-[8px] font-extrabold bg-emerald-500/20 self-start whitespace-nowrap">
                            {`xEO ${formatEo(r.predictedEo)}%`}
                          </span>
                        )}
                      </div>
                    )}

                    {r.limitHit && (
                    <p className="text-[10px] text-muted-foreground mt-1 pl-[82px]">
                        Limit reached: 3 from {r.teamName}
                      </p>
                    )}
                  </div>

                  <span className="text-[13px] font-semibold tabular-nums pt-1 min-w-[44px] text-right">
                    {sortedValueText(r)}
                  </span>
                </div>
              ))}
              {!rows.length && (
                <p className="text-sm text-muted-foreground text-center py-8">No players match</p>
              )}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
