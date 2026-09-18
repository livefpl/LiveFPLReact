import { useState, useEffect, useMemo } from 'react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { StoryDivider } from '@/components/navigation/StoryDivider';
import {
  DollarSign,
  Clock,
  Info,
  Search,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  PRICE_PLAYERS,
  TOP_TRANSFERS,
  SUMMARY_RISES_ALREADY,
  SUMMARY_RISES_PROJECTED,
  SUMMARY_FALLS_ALREADY,
  SUMMARY_FALLS_PROJECTED,
  TEAMS,
  TEAM_IDS,
  type SummaryPlayer,
} from '@/data/prices-data';

const LOGO_BASE = 'https://livefpl.us/figures/new_logos2';
const PAGESIZE = 10;
const PRICE_CHANGE_TZ = 'Europe/London';

type SortKey = 'name' | 'team' | 'progressNow' | 'prediction' | 'progressPerHr';
type SortDir = 'asc' | 'desc';

function zonedParts(date: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(date)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value])
  );
  let hour = Number(parts.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function zonedLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string
): Date {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  const asZone = zonedParts(utcGuess, timeZone);
  const asLocalMs = Date.UTC(
    asZone.year,
    asZone.month - 1,
    asZone.day,
    asZone.hour,
    asZone.minute,
    asZone.second
  );
  return new Date(utcGuess.getTime() - (asLocalMs - utcGuess.getTime()));
}

function nextUkMidnight(now: Date): Date {
  const { year, month, day } = zonedParts(now, PRICE_CHANGE_TZ);
  let midnight = zonedLocalToUtc(year, month, day, 0, 0, 0, PRICE_CHANGE_TZ);
  if (now.getTime() >= midnight.getTime()) {
    const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
    midnight = zonedLocalToUtc(
      nextDay.getUTCFullYear(),
      nextDay.getUTCMonth() + 1,
      nextDay.getUTCDate(),
      0,
      0,
      0,
      PRICE_CHANGE_TZ
    );
  }
  return midnight;
}

function useCountdown() {
  const [left, setLeft] = useState({ h: 0, m: 0, s: 0 });

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const target = nextUkMidnight(now);
      const ms = Math.max(0, target.getTime() - now.getTime());
      const total = Math.floor(ms / 1000);
      setLeft({
        h: Math.floor(total / 3600),
        m: Math.floor((total % 3600) / 60),
        s: total % 60,
      });
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return left;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function PlayerCard({ p, compact = false }: { p: SummaryPlayer; compact?: boolean }) {
  const predStr = p.prediction >= 0 ? `${p.prediction.toFixed(2)}%` : `${p.prediction.toFixed(2)}%`;
  const priceStr = `£${(p.price / 10).toFixed(1)}`;
  return (
    <div
      className={`flex flex-col items-center shrink-0 ${compact ? 'mx-1 mb-2' : 'mx-2 mb-3'}`}
      style={{ minWidth: compact ? 64 : 90 }}
    >
      <img
        src={`${LOGO_BASE}/${p.teamId}.png`}
        alt=""
        className={compact ? 'h-8 w-8 object-contain' : 'h-12 w-12 object-contain'}
      />
      <p className="font-medium text-center text-xs truncate w-full mt-0.5">{p.name}</p>
      <p className="text-[10px] text-muted-foreground">{p.pos} {priceStr}</p>
      <p
        className={`text-xs font-bold mt-0.5 ${
          p.isRiser ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
        }`}
      >
        {predStr}
      </p>
    </div>
  );
}

function SortHeader({
  label,
  sortKey,
  currentKey,
  dir,
  onSort,
  className = '',
}: {
  label: string;
  sortKey: SortKey;
  currentKey: SortKey | null;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const isActive = currentKey === sortKey;
  return (
    <th
      className={`text-left p-3 font-medium cursor-pointer hover:bg-muted/70 select-none ${className}`}
      onClick={() => onSort(sortKey)}
    >
      <span className="flex items-center gap-1">
        {label}
        {isActive ? (
          dir === 'asc' ? (
            <ChevronUp className="h-3.5 w-3" />
          ) : (
            <ChevronDown className="h-3.5 w-3" />
          )
        ) : (
          <ArrowUpDown className="h-3.5 w-3 opacity-40" />
        )}
      </span>
    </th>
  );
}

const PricesContent = () => {
  const { t } = useLanguage();
  const countdown = useCountdown();
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<string>('__all__');
  const [teamFilter, setTeamFilter] = useState<string>('__all__');
  const [view, setView] = useState<'risers' | 'fallers'>('risers');
  const [page, setPage] = useState(0);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'team' ? 'asc' : 'desc');
    }
    setPage(0);
  };

  const filtered = useMemo(() => {
    let list = [...PRICE_PLAYERS];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q));
    }
    if (posFilter && posFilter !== '__all__') {
      list = list.filter((p) => p.pos === posFilter);
    }
    if (teamFilter && teamFilter !== '__all__') {
      list = list.filter((p) => p.team === teamFilter);
    }
    if (view === 'risers') {
      list = list.filter((p) => p.prediction > 0);
    } else {
      list = list.filter((p) => p.prediction < 0);
    }

    if (sortKey) {
      const mult = sortDir === 'asc' ? 1 : -1;
      list.sort((a, b) => {
        let cmp = 0;
        if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
        else if (sortKey === 'team') cmp = a.team.localeCompare(b.team);
        else if (sortKey === 'progressNow') cmp = a.progressNow - b.progressNow;
        else if (sortKey === 'prediction') cmp = a.prediction - b.prediction;
        else if (sortKey === 'progressPerHr') cmp = a.progressPerHr - b.progressPerHr;
        return mult * cmp;
      });
    } else if (view === 'risers') {
      list.sort((a, b) => b.prediction - a.prediction);
    } else {
      list.sort((a, b) => a.prediction - b.prediction);
    }

    return list;
  }, [search, posFilter, teamFilter, view, sortKey, sortDir]);

  const paginated = useMemo(() => {
    const start = page * PAGESIZE;
    return filtered.slice(start, start + PAGESIZE);
  }, [filtered, page]);

  const totalPages = Math.ceil(filtered.length / PAGESIZE);

  const timeframeKey = (tf: string) =>
    tf === 'Tonight' ? 'prices.tonight' : tf === 'Tomorrow' ? 'prices.tomorrow' : tf === '2 days' ? 'prices.in2Days' : 'prices.days2';

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 pt-24 md:pt-16 pb-12">
        <div className="container max-w-6xl px-4 sm:px-6">
          {/* Hero / Title */}
          <div className="py-6 md:py-10 animate-fade-in">
            <div className="flex items-center gap-3 mb-2">
              <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 text-primary">
                <DollarSign className="h-6 w-6" />
              </div>
              <h1 className="text-2xl md:text-4xl font-display font-bold text-foreground">
                {t('prices.title')}
              </h1>
            </div>
            <p className="text-muted-foreground text-sm md:text-base mt-1 max-w-2xl">
              {t('prices.legend')}{' '}
              <a href="https://www.livefpl.net/price_changes" className="text-primary hover:underline">{t('prices.checkPast')} {t('prices.here')}</a>
              {' '}{t('prices.and')}{' '}
              <a href="https://www.whatthef.pl/" className="text-primary hover:underline">{t('prices.checkAccuracy')} {t('prices.here')}</a>.
            </p>
          </div>

          {/* Countdown */}
          <section className="animate-fade-in mb-6" style={{ animationDelay: '50ms' }}>
            <div className="glass-card rounded-xl p-4 md:p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-primary shrink-0" />
                <span className="font-display font-bold text-sm md:text-base">{t('prices.countdown')}</span>
              </div>
              <span className="text-xl md:text-3xl font-bold tabular-nums">
                {pad(countdown.h)} hr {pad(countdown.m)} min {pad(countdown.s)} sec
              </span>
            </div>
          </section>

          {/* Summary - Mobile-friendly */}
          <StoryDivider title={t('prices.summary')} subtitle={t('prices.summarySub')} />

          <section className="animate-fade-in mb-10" style={{ animationDelay: '80ms' }}>
            <div className="space-y-4 md:space-y-0">
              {/* Mobile: stacked cards. Desktop: grid */}
              <div className="flex flex-col md:grid md:grid-cols-2 gap-4">
                {/* Rises card */}
                <div className="bg-card rounded-xl border border-border overflow-hidden">
                  <div className="p-3 border-b border-border font-bold text-sm bg-emerald-500/10 dark:bg-emerald-500/20">
                    {t('prices.rises')}
                  </div>
                  <div className="p-3">
                    <p className="text-xs text-muted-foreground mb-2">{t('prices.alreadyReached')}</p>
                    <div className="flex flex-wrap gap-1 min-h-[2rem]">
                      {SUMMARY_RISES_ALREADY.length === 0 && <span className="text-muted-foreground text-sm">—</span>}
                      {SUMMARY_RISES_ALREADY.map((p) => (
                        <PlayerCard key={p.id} p={p} compact />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-3 mb-2">{t('prices.projected')}</p>
                    <div className="flex flex-wrap gap-1">
                      {SUMMARY_RISES_PROJECTED.map((p) => (
                        <PlayerCard key={p.id} p={p} compact />
                      ))}
                    </div>
                  </div>
                </div>
                {/* Falls card */}
                <div className="bg-card rounded-xl border border-border overflow-hidden">
                  <div className="p-3 border-b border-border font-bold text-sm bg-red-500/10 dark:bg-red-500/20">
                    {t('prices.falls')}
                  </div>
                  <div className="p-3">
                    <p className="text-xs text-muted-foreground mb-2">{t('prices.alreadyReached')}</p>
                    <div className="flex flex-wrap gap-1">
                      {SUMMARY_FALLS_ALREADY.map((p) => (
                        <PlayerCard key={p.id} p={p} compact />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-3 mb-2">{t('prices.projected')}</p>
                    <div className="flex flex-wrap gap-1 min-h-[2rem]">
                      {SUMMARY_FALLS_PROJECTED.length === 0 && <span className="text-muted-foreground text-sm">—</span>}
                      {SUMMARY_FALLS_PROJECTED.map((p) => (
                        <PlayerCard key={p.id} p={p} compact />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Filters & Table */}
          <StoryDivider title={t('prices.allPlayers')} subtitle={t('prices.searchFilter')} />

          <div className="animate-fade-in mb-6 space-y-4" style={{ animationDelay: '100ms' }}>
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[140px] max-w-xs">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t('prices.searchPlaceholder')}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  className="pl-9 h-11"
                />
              </div>
              <Select value={posFilter} onValueChange={(v) => { setPosFilter(v ?? '__all__'); setPage(0); }}>
                <SelectTrigger className="w-[130px] h-11">
                  <SelectValue placeholder={t('prices.allPositions')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{t('prices.allPositions')}</SelectItem>
                  <SelectItem value="GK">GK</SelectItem>
                  <SelectItem value="DEF">DEF</SelectItem>
                  <SelectItem value="MID">MID</SelectItem>
                  <SelectItem value="FW">FW</SelectItem>
                </SelectContent>
              </Select>
              <Select value={teamFilter} onValueChange={(v) => { setTeamFilter(v ?? '__all__'); setPage(0); }}>
                <SelectTrigger className="w-[150px] h-11">
                  <SelectValue placeholder={t('prices.allTeams')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{t('prices.allTeams')}</SelectItem>
                  {TEAM_IDS.filter((id) => TEAMS[id]).map((id) => (
                    <SelectItem key={id} value={TEAMS[id]!}>{TEAMS[id]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex rounded-lg border border-border overflow-hidden">
                <button
                  onClick={() => { setView('risers'); setPage(0); }}
                  className={`px-4 py-2 text-sm font-medium transition-colors ${
                    view === 'risers' ? 'bg-primary text-primary-foreground' : 'bg-muted/50 hover:bg-muted'
                  }`}
                >
                  {t('prices.risers')}
                </button>
                <button
                  onClick={() => { setView('fallers'); setPage(0); }}
                  className={`px-4 py-2 text-sm font-medium transition-colors ${
                    view === 'fallers' ? 'bg-primary text-primary-foreground' : 'bg-muted/50 hover:bg-muted'
                  }`}
                >
                  {t('prices.fallers')}
                </button>
              </div>
            </div>

            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <SortHeader label={t('prices.player')} sortKey="name" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                      <SortHeader label={t('prices.team')} sortKey="team" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="hidden sm:table-cell" />
                      <SortHeader label={t('prices.progressNow')} sortKey="progressNow" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                      <SortHeader label={t('prices.prediction')} sortKey="prediction" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                      <SortHeader label={t('prices.perHr')} sortKey="progressPerHr" currentKey={sortKey} dir={sortDir} onSort={handleSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map((p) => (
                      <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <img src={`${LOGO_BASE}/${p.teamId}.png`} alt="" className="h-8 w-8 object-contain shrink-0" />
                            <div className="min-w-0">
                              <p className="font-medium truncate">{p.name}</p>
                              <p className="text-xs text-muted-foreground">{p.pos} £{(p.price / 10).toFixed(1)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 hidden sm:table-cell">{p.team}</td>
                        <td className="p-3">
                          <div className="space-y-1">
                            <span className="tabular-nums">{p.progressNow.toFixed(2)}%</span>
                            <div className="h-1.5 w-16 md:w-20 bg-muted rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, Math.abs(p.progressNow))}%`,
                                  backgroundColor: p.isRiser ? 'hsl(var(--primary))' : 'hsl(var(--destructive))',
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td
                          className={`p-3 text-center ${
                            p.timeframe === 'Tonight'
                              ? p.isRiser
                                ? 'bg-emerald-500/20 dark:bg-emerald-500/45 text-emerald-800 dark:text-emerald-100'
                                : 'bg-red-500/20 dark:bg-red-500/45 text-red-800 dark:text-red-100'
                              : ''
                          }`}
                        >
                          <span
                            className={`font-bold tabular-nums ${
                              p.timeframe === 'Tonight'
                                ? 'text-inherit'
                                : p.isRiser
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {p.prediction.toFixed(2)}%
                          </span>
                          <p className={`text-xs ${p.timeframe === 'Tonight' ? 'text-inherit opacity-90' : 'text-muted-foreground'}`}>{t(timeframeKey(p.timeframe))}</p>
                        </td>
                        <td className="p-3">
                          <span
                            className={`tabular-nums flex items-center gap-0.5 ${
                              p.progressPerHr >= 0 ? 'text-emerald-600' : 'text-red-600'
                            }`}
                          >
                            {p.progressPerHr >= 0 ? '+' : ''}{p.progressPerHr.toFixed(2)}%
                            {p.progressPerHr >= 0 ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-t border-border">
                  <p className="text-xs text-muted-foreground">
                    {t('prices.showing')} {page * PAGESIZE + 1}–{Math.min((page + 1) * PAGESIZE, filtered.length)} {t('prices.of')} {filtered.length}
                  </p>
                  <div className="flex gap-1">
                    <button
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                      className="px-3 py-1 text-sm rounded border border-border disabled:opacity-50 hover:bg-muted"
                    >
                      {t('prices.prev')}
                    </button>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      disabled={page >= totalPages - 1}
                      className="px-3 py-1 text-sm rounded border border-border disabled:opacity-50 hover:bg-muted"
                    >
                      {t('prices.next')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Top Transfers */}
          <StoryDivider title={t('prices.topTransfers')} />

          <section className="animate-fade-in mb-10" style={{ animationDelay: '120ms' }}>
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="text-left p-3 font-medium w-12">#</th>
                      <th className="text-left p-3 font-medium">{t('prices.playerIn')}</th>
                      <th className="text-left p-3 font-medium">{t('prices.playerOut')}</th>
                      <th className="text-right p-3 font-medium">{t('prices.count')}</th>
                      <th className="text-right p-3 font-medium">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TOP_TRANSFERS.map((trow) => (
                      <tr key={trow.rank} className="border-b border-border last:border-0 hover:bg-muted/30">
                        <td className="p-3 font-medium">{trow.rank}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <img src={`${LOGO_BASE}/${trow.playerInTeamId}.png`} alt="" className="h-6 w-6 object-contain shrink-0" />
                            <span className="truncate">{trow.playerIn}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <img src={`${LOGO_BASE}/${trow.playerOutTeamId}.png`} alt="" className="h-6 w-6 object-contain shrink-0" />
                            <span className="truncate">{trow.playerOut}</span>
                          </div>
                        </td>
                        <td className="p-3 text-right tabular-nums">{trow.count}</td>
                        <td className="p-3 text-right tabular-nums">{trow.pct}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Understanding FPL Price Changes */}
          <StoryDivider title={t('prices.understanding')} />

          <section className="animate-fade-in prose prose-sm dark:prose-invert max-w-none mb-10" style={{ animationDelay: '140ms' }}>
            <div className="bg-card rounded-xl border border-border p-4 md:p-6 text-foreground text-sm">
              <p className="mb-4">
                In principle, FPL price changes are caused by the number of transfers in/out for players. When the player's
                net transfers exceed a positive fixed threshold, he should rise by +£0.1. That rise threshold decreases every
                gameweek to account for dead teams. Price falls (-£0.1 at a time) require the net transfers to be below a
                certain percentage of the player's ownership. Wildcard and Freehit transfers don't count towards either price
                change. That's the FPL algorithm, as we know it, in a nutshell.
              </p>
              <p className="mb-4">
                However, predicting FPL price changes involves several challenges. Even with accurate data on wildcard
                percentages and transfer volumes, the exact workings of the FPL price change algorithm are not all clear.
              </p>
              <h3 className="text-base font-bold mt-6 mb-2">Key Areas of Uncertainty</h3>
              <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                <li><strong>Predicting Live Wildcard Usage</strong> — Chip transfers don't affect price changes; predictors must estimate which transfers count.</li>
                <li><strong>Transfers Across Game Weeks</strong> — After deadline, FPL discards a percentage of valid transfers; exact figures are uncertain.</li>
                <li><strong>Impact of Flag Changes</strong> — Red/yellow/no-flag transitions affect locking periods and thresholds in complex ways.</li>
                <li><strong>Special Players</strong> — Some players (e.g. Solanke, Haaland) have shown resistance to predictions.</li>
              </ul>
              <p className="mt-4 text-muted-foreground">
                LiveFPL uses data-driven approaches and machine learning to improve predictions. Check our full predictor on{' '}
                <a href="https://www.livefpl.net/prices" className="text-primary hover:underline">LiveFPL</a> for live data.
              </p>
            </div>
          </section>

          {/* DGW notice */}
          <section className="animate-fade-in" style={{ animationDelay: '160ms' }}>
            <div className="flex gap-3 p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-900/10">
              <Info className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800 dark:text-amber-200 min-w-0">
                <p className="font-medium mb-1">{t('prices.dgwNote')}</p>
                <p>{t('prices.dgwText')}</p>
              </div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};

const Prices = () => (
  <ThemeProvider>
    <LanguageProvider>
      <PricesContent />
    </LanguageProvider>
  </ThemeProvider>
);

export default Prices;
