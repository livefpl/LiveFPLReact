import { useState, useEffect, useMemo, useRef } from 'react';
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
  ArrowLeftRight,
  Star,
  HelpCircle,
  AlertTriangle,
  Filter,
  Pencil,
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
  TOP_TRANSFERS,
  TEAMS,
  TEAM_IDS,
  type PricePlayer,
  type SummaryPlayer,
} from '@/data/prices-data';
import { fetchPrices, getPredictionBucketHybrid, bucketToTimeframe } from '@/services/prices-api';
import { fetchTopTransfers } from '@/services/top-transfers-api';
import { fetchMyTeamElementIds, fetchMyTeamSnapshotForManagerId, getCachedMyTeamIds, getStoredManagerId, setCachedMyTeamIds, setStoredManagerId } from '@/services/prices-my-team';
import { fetchPlannerSnapshot, getSellNoteForFaller, type BoughtValuesMap, type SellHintData } from '@/services/prices-snapshot';
import { useIsPremium } from '@/hooks/useIsPremium';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { MedRectBtf } from '@/components/ads/MedRectBtf';
import { InContentAd } from '@/components/ads/InContentAd';
import { LeaderboardAtf } from '@/components/ads/LeaderboardAtf';
import { TransferFlowGraph } from '@/components/prices/TransferFlowGraph';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

const LOGO_BASE = 'https://livefpl.us/figures/new_logos2';
const TABLE_PAGE_SIZES = [10, 20, 30, 40] as const;
const TARGET_H = 1;
const TARGET_M = 30;
const WATCHLIST_KEY = 'livefpl_prices_watchlist';
const SUMMARY_SHOW_PERCENTAGES_KEY = 'livefpl_prices_summary_show_percentages';
const EO_CUTOFF = 0.1; // percent ownership threshold for "low owned" in summary (mobile parity)
const ELITE_EO_URL = 'https://livefpl.us/elite.json';

type MainTab = 'table' | 'summary' | 'top-transfers' | 'past-changes' | 'accuracy';
type TableSubTab = 'all' | 'watchlist' | 'my-team';

type SortKey = 'name' | 'team' | 'progressNow' | 'prediction' | 'progressPerHr';
type SortDir = 'asc' | 'desc';

type TransferSortKey = 'rank' | 'playerIn' | 'playerOut' | 'count' | 'pct';

/** Normalize for search: lowercase, strip accents, ignore apostrophes/hyphens so special chars don't block matches */
function normalizeForSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replace(/[''\-]/g, '');
}

function useCountdown() {
  const [left, setLeft] = useState({ h: 0, m: 0, s: 0 });

  useEffect(() => {
    const nextTargetUTC = (now: Date) => {
      const t = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), TARGET_H, TARGET_M, 0, 0)
      );
      return now >= t ? new Date(t.getTime() + 86400e3) : t;
    };

    const tick = () => {
      const now = new Date();
      const target = nextTargetUTC(now);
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

/** Hours until next price-change deadline (from countdown h, m, s). */
function countdownToHours(h: number, m: number, s: number): number {
  return h + m / 60 + s / 3600;
}

/** Timeframe: tonight from API prediction; tomorrow/2 days from countdown + 24/48h * perHour. */
function getTimeframeForPlayer(
  p: { progressNow: number; progressPerHr: number; prediction: number },
  hoursUntilDeadline: number
): string {
  const progressTonight = p.prediction / 100;
  const progress = p.progressNow / 100;
  const perHour = p.progressPerHr / 100;
  const bucket = getPredictionBucketHybrid(progressTonight, progress, perHour, hoursUntilDeadline);
  return bucketToTimeframe(bucket);
}

function PlayerCard({ p, compact = false }: { p: SummaryPlayer; compact?: boolean }) {
  const predStr = p.prediction >= 0 ? `${p.prediction.toFixed(2)}%` : `${p.prediction.toFixed(2)}%`;
  const priceStr = `£${Number(p.price).toFixed(1)}`;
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

const FIGURES_BASE = 'https://livefpl.us/figures';

/** One player per line (mobile summary format): crest, name, £price, up/down.png. Optional sell-hint icon for my-team fallers. */
function SummaryRow({
  p,
  sellHintData,
  onOpenSellHint,
  showPercentages = true,
}: {
  p: SummaryPlayer;
  sellHintData?: SellHintData | null;
  onOpenSellHint?: () => void;
  showPercentages?: boolean;
}) {
  const { t } = useLanguage();
  const priceStr = `£${Number(p.price).toFixed(1)}`;
  const showSellHint = sellHintData != null && onOpenSellHint != null;
  const pctStr = `${(p.progressNow ?? p.prediction) >= 0 ? '+' : ''}${(p.progressNow ?? p.prediction).toFixed(2)}%`;
  return (
    <div className="flex items-center gap-2 py-2 px-2 sm:px-3 border-t border-border first:border-t-0 min-w-0">
      <img src={`${LOGO_BASE}/${p.teamId}.png`} alt="" className="h-5 w-5 sm:h-6 sm:w-6 object-contain shrink-0" />
      <span className="flex-1 min-w-0 truncate text-[11px] sm:text-sm font-medium text-foreground">{p.name}</span>
      {showSellHint && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpenSellHint}
              className={`p-0.5 rounded hover:bg-muted shrink-0 ${sellHintData.affects ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}
              aria-label={t('prices.sellingPrice')}
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {sellHintData.affects ? t('prices.dropAffectsSellPrice') : t('prices.dropWontAffectSellPrice')}
          </TooltipContent>
        </Tooltip>
      )}
      <div className={cn('shrink-0 flex items-center gap-0.5', showPercentages && 'flex-col items-end')}>
        <span className="text-xs text-muted-foreground">{priceStr}</span>
        {showPercentages ? (
          <span className="flex items-center gap-0.5">
            <span
              className={`text-[10px] sm:text-[11px] tabular-nums font-medium ${
                p.isRiser ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {pctStr}
            </span>
            <img
              src={p.isRiser ? `${FIGURES_BASE}/up.png` : `${FIGURES_BASE}/down.png`}
              alt={p.isRiser ? 'up' : 'down'}
              className="h-3 w-3 sm:h-3.5 sm:w-3.5 object-contain"
            />
          </span>
        ) : (
          <img
            src={p.isRiser ? `${FIGURES_BASE}/up.png` : `${FIGURES_BASE}/down.png`}
            alt={p.isRiser ? 'up' : 'down'}
            className="h-3 w-3 sm:h-3.5 sm:w-3.5 object-contain"
          />
        )}
      </div>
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
  stackLabelAndIcon,
}: {
  label: string;
  sortKey: SortKey;
  currentKey: SortKey | null;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  className?: string;
  stackLabelAndIcon?: boolean;
}) {
  const isActive = currentKey === sortKey;
  return (
    <th
      className={`text-center p-3 font-medium cursor-pointer hover:bg-muted/70 select-none ${className}`}
      onClick={() => onSort(sortKey)}
    >
      <span className={`flex items-center justify-center gap-1 ${stackLabelAndIcon ? 'flex-col' : ''}`}>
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

function TransferSortHeader({
  label,
  sortKey,
  currentKey,
  dir,
  onSort,
  align = 'left',
  className,
}: {
  label: string;
  sortKey: TransferSortKey;
  currentKey: TransferSortKey | null;
  dir: SortDir;
  onSort: (k: TransferSortKey) => void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const isActive = currentKey === sortKey;
  return (
    <th
      className={cn('p-3 font-medium cursor-pointer hover:bg-muted/70 select-none', align === 'right' ? 'text-right' : 'text-left', className)}
      onClick={() => onSort(sortKey)}
    >
      <span className={`inline-flex items-center gap-1 ${align === 'right' ? 'justify-end' : ''}`}>
        {label}
        {isActive ? (
          dir === 'asc' ? (
            <ChevronUp className="h-3.5 w-3 shrink-0" />
          ) : (
            <ChevronDown className="h-3.5 w-3 shrink-0" />
          )
        ) : (
          <ArrowUpDown className="h-3.5 w-3 opacity-40 shrink-0" />
        )}
      </span>
    </th>
  );
}

const PRICES_PAGE_TITLE = 'LiveFPL Price Predictor';
const PRICES_PAGE_DESCRIPTION = 'LiveFPL forecasts the upcoming FPL price changes with high accuracy helping FPL managers maintain a high team value.';

const Prices2Content = () => {
  const { t } = useLanguage();
  const isPremium = useIsPremium();
  const countdown = useCountdown();
  const [players, setPlayers] = useState<PricePlayer[]>([]);

  useEffect(() => {
    const prevTitle = document.title;
    const prevMeta = document.querySelector('meta[name="description"]')?.getAttribute('content');
    document.title = PRICES_PAGE_TITLE;
    let metaEl = document.querySelector('meta[name="description"]');
    if (metaEl) metaEl.setAttribute('content', PRICES_PAGE_DESCRIPTION);
    return () => {
      document.title = prevTitle;
      if (metaEl && prevMeta != null) metaEl.setAttribute('content', prevMeta);
    };
  }, []);

  // Scroll to top on mount (after paint so we win over browser scroll restoration)
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const [summaryRisesAlready, setSummaryRisesAlready] = useState<SummaryPlayer[]>([]);
  const [summaryRisesProjected, setSummaryRisesProjected] = useState<SummaryPlayer[]>([]);
  const [summaryFallsAlready, setSummaryFallsAlready] = useState<SummaryPlayer[]>([]);
  const [summaryFallsProjected, setSummaryFallsProjected] = useState<SummaryPlayer[]>([]);
  const [summaryPredictedRises, setSummaryPredictedRises] = useState<SummaryPlayer[]>([]);
  const [summaryPredictedFalls, setSummaryPredictedFalls] = useState<SummaryPlayer[]>([]);
  const [summaryMaybeRises, setSummaryMaybeRises] = useState<SummaryPlayer[]>([]);
  const [summaryMaybeFalls, setSummaryMaybeFalls] = useState<SummaryPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // When data finishes loading, scroll to top so we don't end up at bottom after layout/paint
  useEffect(() => {
    if (loading) return;
    const id = requestAnimationFrame(() => {
      window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [loading]);

  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<string>('__all__');
  const [teamFilter, setTeamFilter] = useState<string>('__all__');
  const [view, setView] = useState<'risers' | 'fallers'>('risers');
  const [page, setPage] = useState(0);
  const [tablePageSize, setTablePageSize] = useState<number>(10);
  const [sortKey, setSortKey] = useState<SortKey | null>('prediction');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const [mainTab, setMainTab] = useState<MainTab>('table');
  const [tableSubTab, setTableSubTab] = useState<TableSubTab>('all');
  const tabContentRef = useRef<HTMLDivElement>(null);
  const [watchlist, setWatchlist] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(WATCHLIST_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === 'number') : [];
    } catch {
      return [];
    }
  });
  const [myTeamIds, setMyTeamIds] = useState<number[]>([]);
  const [myTeamLoading, setMyTeamLoading] = useState(false);
  const [topTransfers, setTopTransfers] = useState<typeof TOP_TRANSFERS>(TOP_TRANSFERS);
  const [transferSearch, setTransferSearch] = useState('');
  const [transferSortKey, setTransferSortKey] = useState<TransferSortKey>('rank');
  const [transferSortDir, setTransferSortDir] = useState<SortDir>('asc');
  const [transferPage, setTransferPage] = useState(0);
  const [myTeamModalOpen, setMyTeamModalOpen] = useState(false);
  const [myTeamModalInput, setMyTeamModalInput] = useState('');
  const [myTeamModalError, setMyTeamModalError] = useState('');
  const [myTeamModalSubmitting, setMyTeamModalSubmitting] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [founderDialogOpen, setFounderDialogOpen] = useState(false);
  const [boughtValuesMap, setBoughtValuesMap] = useState<BoughtValuesMap>({});
  const [sellHintModalOpen, setSellHintModalOpen] = useState(false);
  const [sellHintModalPlayer, setSellHintModalPlayer] = useState<PricePlayer | SummaryPlayer | null>(null);
  const [sellHintModalData, setSellHintModalData] = useState<SellHintData | null>(null);
  const [eoMap, setEoMap] = useState<Record<string, number>>({});
  const [showLowOwnedFalls, setShowLowOwnedFalls] = useState({ main: false, maybe: false });
  const [showSummaryPercentages, setShowSummaryPercentages] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const v = localStorage.getItem(SUMMARY_SHOW_PERCENTAGES_KEY);
      if (v === null) return true;
      return v !== '0' && v !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      /* ignore */
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem(SUMMARY_SHOW_PERCENTAGES_KEY, showSummaryPercentages ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [showSummaryPercentages]);

  useEffect(() => {
    if (tableSubTab !== 'my-team') return;
    const managerId = getStoredManagerId();
    if (!managerId) {
      setMyTeamIds([]);
      return;
    }
    const cached = getCachedMyTeamIds();
    if (cached && cached.managerId === managerId) {
      setMyTeamIds(cached.ids);
    }
    setMyTeamLoading(true);
    fetchMyTeamElementIds()
      .then((ids) => setMyTeamIds(ids))
      .finally(() => setMyTeamLoading(false));
  }, [tableSubTab]);

  useEffect(() => {
    const managerId = getStoredManagerId();
    if (!managerId) return;
    const cached = getCachedMyTeamIds();
    if (cached && cached.managerId === managerId) {
      setMyTeamIds(cached.ids);
    }
    fetchMyTeamElementIds().then(setMyTeamIds);
  }, []);

  useEffect(() => {
    const managerId = getStoredManagerId();
    if (!managerId) {
      setBoughtValuesMap({});
      return;
    }
    fetchPlannerSnapshot(managerId)
      .then(setBoughtValuesMap)
      .catch(() => setBoughtValuesMap({}));
  }, []);

  useEffect(() => {
    fetch(ELITE_EO_URL, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('EO fetch failed'))))
      .then((json: Record<string, number>) => {
        const map: Record<string, number> = {};
        for (const [id, v] of Object.entries(json)) {
          const n = Number(v);
          if (!Number.isFinite(n) || id === '') continue;
          const percent = n >= 0 && n <= 1 ? n * 100 : n;
          map[id] = percent;
        }
        setEoMap(map);
      })
      .catch(() => setEoMap({}));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchPrices()
      .then((data) => {
        if (cancelled) return;
        setPlayers(data.players);
        setSummaryRisesAlready(data.summaryRisesAlready);
        setSummaryRisesProjected(data.summaryRisesProjected);
        setSummaryFallsAlready(data.summaryFallsAlready);
        setSummaryFallsProjected(data.summaryFallsProjected);
        setSummaryPredictedRises(data.summaryPredictedRises);
        setSummaryPredictedFalls(data.summaryPredictedFalls);
        setSummaryMaybeRises(data.summaryMaybeRises);
        setSummaryMaybeFalls(data.summaryMaybeFalls);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (players.length === 0) return;
    const playerMap = new Map(players.map((p) => [p.id, { name: p.name, teamId: p.teamId }]));
    fetchTopTransfers(playerMap)
      .then(setTopTransfers)
      .catch(() => { /* keep existing topTransfers (e.g. static fallback) */ });
  }, [players]);

  const handleSort = (key: SortKey) => {
    if (key === 'prediction') {
      if (sortKey === 'prediction') {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        setView((v) => (v === 'risers' ? 'fallers' : 'risers'));
      } else {
        setSortKey('prediction');
        setSortDir('desc');
        setView('risers');
      }
    } else {
      if (sortKey === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortKey(key);
        setSortDir(key === 'name' || key === 'team' ? 'asc' : 'desc');
      }
    }
    setPage(0);
  };

  const toggleWatchlist = (elementId: number) => {
    setWatchlist((prev) => {
      const set = new Set(prev);
      if (set.has(elementId)) set.delete(elementId);
      else set.add(elementId);
      return Array.from(set);
    });
  };

  const progressMap = useMemo(() => new Map(players.map((p) => [p.id, p.progressNow])), [players]);
  const getEO = (p: SummaryPlayer) => eoMap[String(p.id)] ?? eoMap[p.id] ?? 0;
  const getProgressForSummary = (p: SummaryPlayer) => p.progressNow ?? progressMap.get(p.id) ?? 0;
  const sortByAbsProgressNowDesc = (a: SummaryPlayer, b: SummaryPlayer) =>
    Math.abs(getProgressForSummary(b)) - Math.abs(getProgressForSummary(a));
  const { fallsHighEO, fallsLowEO, maybeHighEO, maybeLowEO } = useMemo(() => {
    const high: SummaryPlayer[] = [];
    const low: SummaryPlayer[] = [];
    for (const p of summaryPredictedFalls) {
      (getEO(p) >= EO_CUTOFF ? high : low).push(p);
    }
    high.sort(sortByAbsProgressNowDesc);
    low.sort(sortByAbsProgressNowDesc);
    const maybeHigh: SummaryPlayer[] = [];
    const maybeLow: SummaryPlayer[] = [];
    for (const p of summaryMaybeFalls) {
      (getEO(p) >= EO_CUTOFF ? maybeHigh : maybeLow).push(p);
    }
    maybeHigh.sort(sortByAbsProgressNowDesc);
    maybeLow.sort(sortByAbsProgressNowDesc);
    return { fallsHighEO: high, fallsLowEO: low, maybeHighEO: maybeHigh, maybeLowEO: maybeLow };
  }, [summaryPredictedFalls, summaryMaybeFalls, eoMap, progressMap]);

  const { risesAlreadyAt100, risesProjected, fallsHighEOAlready, fallsHighEOProjected, fallsLowEOAlready, fallsLowEOProjected } = useMemo(() => {
    const getProgress = (p: SummaryPlayer) => p.progressNow ?? progressMap.get(p.id) ?? 0;
    const risesAlready = summaryPredictedRises.filter((p) => getProgress(p) >= 100);
    const risesProj = summaryPredictedRises.filter((p) => getProgress(p) < 100);
    risesAlready.sort((a, b) => Math.abs(getProgress(b)) - Math.abs(getProgress(a)));
    risesProj.sort((a, b) => Math.abs(getProgress(b)) - Math.abs(getProgress(a)));
    const highAlready = fallsHighEO.filter((p) => getProgress(p) <= -100);
    const highProj = fallsHighEO.filter((p) => getProgress(p) > -100);
    const lowAlready = fallsLowEO.filter((p) => getProgress(p) <= -100);
    const lowProj = fallsLowEO.filter((p) => getProgress(p) > -100);
    highAlready.sort((a, b) => Math.abs(getProgress(b)) - Math.abs(getProgress(a)));
    highProj.sort((a, b) => Math.abs(getProgress(b)) - Math.abs(getProgress(a)));
    lowAlready.sort((a, b) => Math.abs(getProgress(b)) - Math.abs(getProgress(a)));
    lowProj.sort((a, b) => Math.abs(getProgress(b)) - Math.abs(getProgress(a)));
    return {
      risesAlreadyAt100: risesAlready,
      risesProjected: risesProj,
      fallsHighEOAlready: highAlready,
      fallsHighEOProjected: highProj,
      fallsLowEOAlready: lowAlready,
      fallsLowEOProjected: lowProj,
    };
  }, [summaryPredictedRises, fallsHighEO, fallsLowEO, progressMap]);

  const sortedSummaryMaybeRises = useMemo(
    () => [...summaryMaybeRises].sort(sortByAbsProgressNowDesc),
    [summaryMaybeRises, progressMap]
  );

  const filtered = useMemo(() => {
    let list = [...players];
    if (tableSubTab === 'watchlist' && watchlist.length > 0) {
      const set = new Set(watchlist);
      list = list.filter((p) => set.has(p.id));
    } else if (tableSubTab === 'my-team' && myTeamIds.length > 0) {
      const set = new Set(myTeamIds);
      list = list.filter((p) => set.has(p.id));
    }
    if (search.trim()) {
      const q = normalizeForSearch(search);
      list = list.filter((p) => normalizeForSearch(p.name).includes(q));
    }
    if (posFilter && posFilter !== '__all__') {
      list = list.filter((p) => p.pos === posFilter);
    }
    if (teamFilter && teamFilter !== '__all__') {
      list = list.filter((p) => p.team === teamFilter);
    }

    if (sortKey) {
      const mult = sortDir === 'asc' ? 1 : -1;
      list.sort((a, b) => {
        let cmp = 0;
        if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
        else if (sortKey === 'team') cmp = a.team.localeCompare(b.team);
        else if (sortKey === 'progressNow') {
          const va = Number(a.progressNow);
          const vb = Number(b.progressNow);
          cmp = va - vb;
        } else if (sortKey === 'prediction') {
          const va = Number(a.prediction);
          const vb = Number(b.prediction);
          cmp = va - vb;
        } else if (sortKey === 'progressPerHr') {
          const va = Number(a.progressPerHr);
          const vb = Number(b.progressPerHr);
          cmp = va - vb;
        }
        if (cmp !== 0) return mult * cmp;
        return a.id - b.id;
      });
    } else if (view === 'risers') {
      list.sort((a, b) => b.prediction - a.prediction);
    } else {
      list.sort((a, b) => a.prediction - b.prediction);
    }

    return list;
  }, [players, tableSubTab, watchlist, myTeamIds, search, posFilter, teamFilter, view, sortKey, sortDir]);

  const pageSize = tableSubTab === 'my-team' ? 15 : tablePageSize;

  const paginated = useMemo(() => {
    const start = page * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const totalPages = Math.ceil(filtered.length / pageSize);

  const filteredAndSortedTransfers = useMemo(() => {
    const q = normalizeForSearch(transferSearch.trim());
    let list = topTransfers;
    if (q) {
      list = list.filter(
        (t) =>
          normalizeForSearch(t.playerIn).includes(q) || normalizeForSearch(t.playerOut).includes(q)
      );
    }
    const mult = transferSortDir === 'asc' ? 1 : -1;
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (transferSortKey === 'rank') cmp = a.rank - b.rank;
      else if (transferSortKey === 'playerIn') cmp = a.playerIn.localeCompare(b.playerIn);
      else if (transferSortKey === 'playerOut') cmp = a.playerOut.localeCompare(b.playerOut);
      else if (transferSortKey === 'count') cmp = a.count - b.count;
      else if (transferSortKey === 'pct') {
        const pa = parseFloat(a.pct) || 0;
        const pb = parseFloat(b.pct) || 0;
        cmp = pa - pb;
      }
      return mult * cmp;
    });
    return list;
  }, [topTransfers, transferSearch, transferSortKey, transferSortDir]);

  const TRANSFER_PAGE_SIZE = 10;
  const paginatedTransfers = useMemo(() => {
    const start = transferPage * TRANSFER_PAGE_SIZE;
    return filteredAndSortedTransfers.slice(start, start + TRANSFER_PAGE_SIZE);
  }, [filteredAndSortedTransfers, transferPage]);
  const totalTransferPages = Math.ceil(filteredAndSortedTransfers.length / TRANSFER_PAGE_SIZE);

  useEffect(() => {
    setTransferPage(0);
  }, [transferSearch, transferSortKey, transferSortDir]);

  useEffect(() => {
    if (totalTransferPages > 0 && transferPage >= totalTransferPages) {
      setTransferPage(Math.max(0, totalTransferPages - 1));
    }
  }, [totalTransferPages, transferPage]);

  const handleTransferSort = (key: TransferSortKey) => {
    if (transferSortKey === key) {
      setTransferSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setTransferSortKey(key);
      setTransferSortDir(key === 'rank' ? 'asc' : key === 'playerIn' || key === 'playerOut' ? 'asc' : 'desc');
    }
  };

  const hoursUntilDeadline = countdownToHours(countdown.h, countdown.m, countdown.s);
  const timeframeKey = (tf: string) =>
    tf === 'Tonight' ? 'prices.tonight' : tf === 'Tomorrow' ? 'prices.tomorrow' : tf === '2 days' ? 'prices.in2Days' : 'prices.days2';

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 pt-[5.25rem] md:pt-16 pb-12 flex items-center justify-center">
          <div className="text-muted-foreground">{t('prices.loading') ?? 'Loading…'}</div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 pt-[5.25rem] md:pt-16 pb-12 flex items-center justify-center">
          <div className="text-center space-y-3">
            <p className="text-destructive">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg border border-border hover:bg-muted"
            >
              {t('prices.retry') ?? 'Retry'}
            </button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 pt-[5.25rem] md:pt-16 pb-12">
        {/* Sticky block: countdown + tabs — theme-consistent with rest of page */}
        <div className="sticky top-[5.25rem] md:top-16 z-40 bg-card border-b border-border">
          <section
            role="region"
            aria-label={t('prices.countdown')}
            aria-live="polite"
          >
            <div className="container max-w-6xl mx-auto px-3 sm:px-6 py-1.5 md:py-3 space-y-0.5 md:space-y-1">
              <div className="flex flex-wrap items-center justify-center gap-1.5 md:gap-3 font-semibold text-xs md:text-base text-foreground">
                <Clock className="h-3.5 w-3.5 md:h-5 md:w-5 text-primary shrink-0" />
                <span>{t('prices.countdown')}</span>
                <span className="font-bold tabular-nums text-base md:text-2xl">
                  {pad(countdown.h)} hr {pad(countdown.m)} min {pad(countdown.s)} sec
                </span>
              </div>
              <p className="text-center text-[10px] md:text-xs text-muted-foreground">
                {t('prices.stickyTaglineBefore')}
                <button
                  type="button"
                  onClick={() => setFounderDialogOpen(true)}
                  className="underline underline-offset-2 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 rounded text-muted-foreground"
                  aria-label={t('prices.founderTitle')}
                >
                  {t('prices.stickyTaglineRagabolly')}
                </button>
                {t('prices.stickyTaglineAfter')}
              </p>
            </div>
          </section>

          {/* Tabs: Table | Summary | Trends | Past | Accuracy — one line, scrollable */}
          <nav
            className="flex flex-nowrap overflow-x-auto scrollbar-hide border-t border-border bg-background text-foreground px-3 sm:px-6 py-1.5 md:py-0"
            aria-label="Price sections"
          >
            {(
              [
                ['table', t('prices.tableTab')],
                ['summary', t('prices.summary')],
                ['top-transfers', t('prices.tabTrends')],
                ['past-changes', t('prices.tabPast')],
                ['accuracy', t('prices.accuracy')],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMainTab(tab);
                  tabContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className={`shrink-0 px-3 py-2 md:px-4 md:py-2.5 text-xs md:text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  mainTab === tab
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        {/* Founder info dialog */}
        <Dialog open={founderDialogOpen} onOpenChange={setFounderDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t('prices.founderTitle')}</DialogTitle>
              <DialogDescription asChild>
                <div className="text-muted-foreground text-sm space-y-2">
                  <p>{t('prices.founderDescription')}</p>
                  <p>
                    {t('prices.founderReachOut')}
                    <a href="mailto:livefpl@gmail.com" className="text-primary underline underline-offset-2 hover:no-underline">
                      livefpl@gmail.com
                    </a>
                    .
                  </p>
                </div>
              </DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>

        <div ref={tabContentRef} className="container max-w-6xl px-4 sm:px-6 scroll-mt-28 md:scroll-mt-24">

          {mainTab === 'summary' && (
            <>
          <StoryDivider title={t('prices.summary')} subtitle={t('prices.summarySub')} />
          <section id="summary" className="scroll-mt-24 animate-fade-in mb-10" style={{ animationDelay: '80ms' }}>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <label className="flex items-center gap-2 cursor-pointer text-sm text-muted-foreground">
                <Switch
                  checked={showSummaryPercentages}
                  onCheckedChange={setShowSummaryPercentages}
                  aria-label={t('prices.summaryShowPercentages')}
                />
                <span>{t('prices.summaryShowPercentages')}</span>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-4">
              {/* Rises: predicted tonight + maybe (left column); At 100%+ vs Projected to 100% */}
              <div className="min-w-0 flex flex-col bg-card rounded-xl border border-border overflow-hidden">
                <div className="p-2 sm:p-3 border-b border-border font-bold text-xs sm:text-sm bg-emerald-500/10 dark:bg-emerald-500/20 shrink-0">
                  {t('prices.predictedRisesTonight')} ({summaryPredictedRises.length})
                </div>
                <div className="min-h-0 overflow-auto">
                  {summaryPredictedRises.length === 0 ? (
                    <p className="p-3 text-muted-foreground text-xs sm:text-sm">{t('prices.none')}</p>
                  ) : (
                    <>
                      {risesAlreadyAt100.length > 0 && (
                        <>
                          <p className="px-2 sm:px-3 pt-2 pb-0.5 text-[10px] sm:text-xs font-semibold text-muted-foreground">{t('prices.at100Percent')}</p>
                          {risesAlreadyAt100.map((p) => <SummaryRow key={p.id} p={p} showPercentages={showSummaryPercentages} />)}
                        </>
                      )}
                      {risesProjected.length > 0 && (
                        <>
                          <p className={`px-2 sm:px-3 text-[10px] sm:text-xs font-semibold text-muted-foreground ${risesAlreadyAt100.length > 0 ? 'pt-2 pb-0.5 border-t border-border mt-0.5' : 'pt-2 pb-0.5'}`}>{t('prices.projectedTo100')}</p>
                          {risesProjected.map((p) => <SummaryRow key={p.id} p={p} showPercentages={showSummaryPercentages} />)}
                        </>
                      )}
                    </>
                  )}
                </div>
                <div className="h-px bg-border shrink-0" />
                <div className="shrink-0">
                  <p className="p-2 sm:px-3 pt-2 text-[10px] sm:text-xs font-semibold text-foreground">
                    {t('prices.maybe95')}{summaryMaybeRises.length ? ` (${summaryMaybeRises.length})` : ''}
                  </p>
                  {summaryMaybeRises.length === 0 ? (
                    <p className="px-2 sm:px-3 pb-2 text-muted-foreground text-xs sm:text-sm">{t('prices.none')}</p>
                  ) : (
                    sortedSummaryMaybeRises.map((p) => <SummaryRow key={p.id} p={p} showPercentages={showSummaryPercentages} />)
                  )}
                </div>
              </div>
              {/* Falls: predicted tonight + maybe (right column); low-owned hide/show like mobile */}
              <div className="min-w-0 flex flex-col bg-card rounded-xl border border-border overflow-hidden">
                <div className="p-2 sm:p-3 border-b border-border font-bold text-xs sm:text-sm bg-red-500/10 dark:bg-red-500/20 shrink-0">
                  {t('prices.predictedFallsTonight')} ({summaryPredictedFalls.length})
                </div>
                <div className="min-h-0 overflow-auto">
                  {summaryPredictedFalls.length === 0 ? (
                    <p className="p-3 text-muted-foreground text-xs sm:text-sm">{t('prices.none')}</p>
                  ) : fallsHighEO.length === 0 ? (
                    <p className="p-3 text-muted-foreground text-xs sm:text-sm">{t('prices.noneHighlyOwned')}</p>
                  ) : (
                    <>
                      {fallsHighEOAlready.length > 0 && (
                        <>
                          <p className="px-2 sm:px-3 pt-2 pb-0.5 text-[10px] sm:text-xs font-semibold text-muted-foreground">{t('prices.at100Percent')}</p>
                          {fallsHighEOAlready.map((p) => {
                            const isMyTeamFaller = myTeamIds.includes(p.id) && !p.isRiser;
                            const buyTenths = boughtValuesMap[String(p.id)] ?? boughtValuesMap[p.id];
                            const sellHint = isMyTeamFaller && buyTenths != null ? getSellNoteForFaller(p.price, p.price, buyTenths) : null;
                            return (
                              <SummaryRow
                                key={p.id}
                                p={p}
                                sellHintData={sellHint}
                                onOpenSellHint={sellHint ? () => { setSellHintModalPlayer(p); setSellHintModalData(sellHint); setSellHintModalOpen(true); } : undefined}
                                showPercentages={showSummaryPercentages}
                              />
                            );
                          })}
                        </>
                      )}
                      {fallsHighEOProjected.length > 0 && (
                        <>
                          <p className={`px-2 sm:px-3 text-[10px] sm:text-xs font-semibold text-muted-foreground ${fallsHighEOAlready.length > 0 ? 'pt-2 pb-0.5 border-t border-border mt-0.5' : 'pt-2 pb-0.5'}`}>{t('prices.projectedTo100')}</p>
                          {fallsHighEOProjected.map((p) => {
                            const isMyTeamFaller = myTeamIds.includes(p.id) && !p.isRiser;
                            const buyTenths = boughtValuesMap[String(p.id)] ?? boughtValuesMap[p.id];
                            const sellHint = isMyTeamFaller && buyTenths != null ? getSellNoteForFaller(p.price, p.price, buyTenths) : null;
                            return (
                              <SummaryRow
                                key={p.id}
                                p={p}
                                sellHintData={sellHint}
                                onOpenSellHint={sellHint ? () => { setSellHintModalPlayer(p); setSellHintModalData(sellHint); setSellHintModalOpen(true); } : undefined}
                                showPercentages={showSummaryPercentages}
                              />
                            );
                          })}
                        </>
                      )}
                    </>
                  )}
                  {showLowOwnedFalls.main && (
                    <>
                      {fallsLowEOAlready.length > 0 && (
                        <>
                          <p className="px-2 sm:px-3 pt-2 pb-0.5 text-[10px] sm:text-xs font-semibold text-muted-foreground border-t border-border">{t('prices.at100Percent')}</p>
                          {fallsLowEOAlready.map((p) => {
                            const isMyTeamFaller = myTeamIds.includes(p.id) && !p.isRiser;
                            const buyTenths = boughtValuesMap[String(p.id)] ?? boughtValuesMap[p.id];
                            const sellHint = isMyTeamFaller && buyTenths != null ? getSellNoteForFaller(p.price, p.price, buyTenths) : null;
                            return (
                              <SummaryRow
                                key={p.id}
                                p={p}
                                sellHintData={sellHint}
                                onOpenSellHint={sellHint ? () => { setSellHintModalPlayer(p); setSellHintModalData(sellHint); setSellHintModalOpen(true); } : undefined}
                                showPercentages={showSummaryPercentages}
                              />
                            );
                          })}
                        </>
                      )}
                      {fallsLowEOProjected.length > 0 && (
                        <>
                          <p className="px-2 sm:px-3 pt-2 pb-0.5 text-[10px] sm:text-xs font-semibold text-muted-foreground border-t border-border">{t('prices.projectedTo100')}</p>
                          {fallsLowEOProjected.map((p) => {
                            const isMyTeamFaller = myTeamIds.includes(p.id) && !p.isRiser;
                            const buyTenths = boughtValuesMap[String(p.id)] ?? boughtValuesMap[p.id];
                            const sellHint = isMyTeamFaller && buyTenths != null ? getSellNoteForFaller(p.price, p.price, buyTenths) : null;
                            return (
                              <SummaryRow
                                key={p.id}
                                p={p}
                                sellHintData={sellHint}
                                onOpenSellHint={sellHint ? () => { setSellHintModalPlayer(p); setSellHintModalData(sellHint); setSellHintModalOpen(true); } : undefined}
                                showPercentages={showSummaryPercentages}
                              />
                            );
                          })}
                        </>
                      )}
                    </>
                  )}
                  {fallsLowEO.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowLowOwnedFalls((s) => ({ ...s, main: !s.main }))}
                      className="w-full py-2 text-center text-xs sm:text-sm font-medium text-foreground hover:bg-muted/50 border-t border-border"
                    >
                      {showLowOwnedFalls.main ? t('prices.hideLowOwned') : t('prices.showLowOwned').replace('{{count}}', String(fallsLowEO.length))}
                    </button>
                  )}
                </div>
                <div className="h-px bg-border shrink-0" />
                <div className="shrink-0">
                  <p className="p-2 sm:px-3 pt-2 text-[10px] sm:text-xs font-semibold text-foreground">
                    {t('prices.maybe95')}{summaryMaybeFalls.length ? ` (${summaryMaybeFalls.length})` : ''}
                  </p>
                  {summaryMaybeFalls.length === 0 ? (
                    <p className="px-2 sm:px-3 pb-2 text-muted-foreground text-xs sm:text-sm">{t('prices.none')}</p>
                  ) : maybeHighEO.length === 0 ? (
                    <p className="px-2 sm:px-3 pb-2 text-muted-foreground text-xs sm:text-sm">{t('prices.noneHighlyOwned')}</p>
                  ) : (
                    maybeHighEO.map((p) => {
                      const isMyTeamFaller = myTeamIds.includes(p.id) && !p.isRiser;
                      const buyTenths = boughtValuesMap[String(p.id)] ?? boughtValuesMap[p.id];
                      const sellHint = isMyTeamFaller && buyTenths != null ? getSellNoteForFaller(p.price, p.price, buyTenths) : null;
                      return (
                        <SummaryRow
                          key={p.id}
                          p={p}
                          sellHintData={sellHint}
                          onOpenSellHint={sellHint ? () => { setSellHintModalPlayer(p); setSellHintModalData(sellHint); setSellHintModalOpen(true); } : undefined}
                          showPercentages={showSummaryPercentages}
                        />
                      );
                    })
                  )}
                  {showLowOwnedFalls.maybe && maybeLowEO.map((p) => {
                    const isMyTeamFaller = myTeamIds.includes(p.id) && !p.isRiser;
                    const buyTenths = boughtValuesMap[String(p.id)] ?? boughtValuesMap[p.id];
                    const sellHint = isMyTeamFaller && buyTenths != null ? getSellNoteForFaller(p.price, p.price, buyTenths) : null;
                    return (
                      <SummaryRow
                        key={p.id}
                        p={p}
                        sellHintData={sellHint}
                        onOpenSellHint={sellHint ? () => { setSellHintModalPlayer(p); setSellHintModalData(sellHint); setSellHintModalOpen(true); } : undefined}
                      />
                    );
                  })}
                  {maybeLowEO.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowLowOwnedFalls((s) => ({ ...s, maybe: !s.maybe }))}
                      className="w-full py-2 text-center text-xs sm:text-sm font-medium text-foreground hover:bg-muted/50 border-t border-border"
                    >
                      {showLowOwnedFalls.maybe ? t('prices.hideLowOwned') : t('prices.showLowOwned').replace('{{count}}', String(maybeLowEO.length))}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
            </>
          )}

          {(mainTab === 'table' || mainTab === 'summary') && (
            <>
              {/* Filters row: Search; on mobile Filter button, on sm+ Positions dropdown; Risers/Fallers */}
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 py-2 sm:py-4">
                <div className="relative w-full max-w-[200px] sm:max-w-sm flex-1 min-w-0">
                  <Search className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground" />
                  <Input
                    placeholder={t('prices.searchForPlayer')}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                    className="pl-7 sm:pl-9 h-8 sm:h-11 text-xs sm:text-sm"
                  />
                </div>
                {/* Mobile: Filter button opens sheet with Position + Team. Desktop: Positions dropdown, Team in table header */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFilterSheetOpen(true)}
                    className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 h-8 rounded-lg border border-border bg-muted/50 hover:bg-muted text-xs font-medium"
                  >
                    <Filter className="h-3.5 w-3.5" />
                    {t('prices.filter')}
                    {(posFilter !== '__all__' || teamFilter !== '__all__') && (
                      <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/20 text-primary text-[10px]" aria-hidden>
                        {(posFilter !== '__all__' ? 1 : 0) + (teamFilter !== '__all__' ? 1 : 0)}
                      </span>
                    )}
                  </button>
                  <div className="hidden sm:block">
                    <Select value={posFilter} onValueChange={(v) => { setPosFilter(v ?? '__all__'); setPage(0); }}>
                      <SelectTrigger className="w-[140px] h-8 sm:h-11 text-xs sm:text-sm">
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
                  </div>
                  {(posFilter !== '__all__' || teamFilter !== '__all__') && (
                    <button
                      type="button"
                      onClick={() => { setPosFilter('__all__'); setTeamFilter('__all__'); setPage(0); }}
                      className="hidden sm:inline-flex text-xs font-medium text-muted-foreground hover:text-foreground shrink-0"
                    >
                      {t('prices.clearFilters')}
                    </button>
                  )}
                </div>
                <div className="flex rounded-lg border border-border overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => { setView('risers'); setSortKey('prediction'); setSortDir('desc'); setPage(0); }}
                    className={`px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium transition-colors ${
                      view === 'risers' ? 'bg-primary text-primary-foreground' : 'bg-muted/50 hover:bg-muted'
                    }`}
                  >
                    {t('prices.risers')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setView('fallers'); setSortKey('prediction'); setSortDir('asc'); setPage(0); }}
                    className={`px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium transition-colors ${
                      view === 'fallers' ? 'bg-primary text-primary-foreground' : 'bg-muted/50 hover:bg-muted'
                    }`}
                  >
                    {t('prices.fallers')}
                  </button>
                </div>
              </div>

              {/* Leaderboard ATF: between filters and table; space only if ad loads */}
              {!isPremium && <LeaderboardAtf />}

              {/* Mobile filter sheet: Position + Team */}
              <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
                <SheetContent side="right" className="w-full max-w-[280px] sm:max-w-sm">
                  <SheetHeader>
                    <SheetTitle>{t('prices.filterTitle')}</SheetTitle>
                  </SheetHeader>
                  <div className="mt-6 space-y-6">
                    <div className="space-y-2">
                      <label htmlFor="filter-position" className="text-sm font-medium">
                        {t('prices.position')}
                      </label>
                      <Select value={posFilter} onValueChange={(v) => { setPosFilter(v ?? '__all__'); setPage(0); }}>
                        <SelectTrigger id="filter-position" className="w-full">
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
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="filter-team" className="text-sm font-medium">
                        {t('prices.team')}
                      </label>
                      <Select value={teamFilter} onValueChange={(v) => { setTeamFilter(v ?? '__all__'); setPage(0); }}>
                        <SelectTrigger id="filter-team" className="w-full">
                          <SelectValue placeholder={t('prices.allTeams')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__all__">{t('prices.allTeams')}</SelectItem>
                          {TEAM_IDS.filter((id) => TEAMS[id]).map((id) => (
                            <SelectItem key={id} value={TEAMS[id]!}>{TEAMS[id]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {(posFilter !== '__all__' || teamFilter !== '__all__') && (
                      <div className="pt-2 border-t border-border">
                        <button
                          type="button"
                          onClick={() => {
                            setPosFilter('__all__');
                            setTeamFilter('__all__');
                            setPage(0);
                            setFilterSheetOpen(false);
                          }}
                          className="w-full py-2 text-sm font-medium text-muted-foreground hover:text-foreground border border-border rounded-md hover:bg-muted/50"
                        >
                          {t('prices.clearFilters')}
                        </button>
                      </div>
                    )}
                  </div>
                </SheetContent>
              </Sheet>

              {tableSubTab === 'my-team' && !getStoredManagerId() && (
                <div className="mb-4 p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-900/10 text-sm text-amber-800 dark:text-amber-200">
                  <p className="mb-3">{t('prices.enterIdForMyTeam')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setMyTeamModalInput('');
                      setMyTeamModalError('');
                      setMyTeamModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-sm font-medium rounded-md bg-amber-200 dark:bg-amber-800/50 text-amber-900 dark:text-amber-100 hover:bg-amber-300 dark:hover:bg-amber-800"
                  >
                    {t('prices.myTeamSetId')}
                  </button>
                </div>
              )}

              {tableSubTab === 'my-team' && getStoredManagerId() && myTeamLoading && (
                <div className="mb-4 text-sm text-muted-foreground">{t('prices.loading') ?? 'Loading…'}</div>
              )}

          <div className="mb-4 sm:mb-6">
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              {/* Tabs as thead to table – same width as table; compact on mobile */}
              <div className="flex items-center gap-3 sm:gap-6 md:gap-8 border-b border-border px-2 sm:px-4 pt-2 sm:pt-3 pb-0 bg-muted/20">
                {(
                  [
                    ['all', t('prices.allPlayers'), null],
                    ['my-team', t('prices.myTeam'), 'change'],
                    ['watchlist', t('prices.watchlist'), 'info'],
                  ] as const
                ).map(([sub, label, extra]) => (
                  <div key={sub} className="flex items-center gap-1 sm:gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setTableSubTab(sub); setPage(0); }}
                      className={`py-2 sm:py-3 px-0.5 sm:px-1 text-xs sm:text-sm font-medium transition-colors border-b-2 -mb-px ${
                        tableSubTab === sub
                          ? 'border-slate-900 dark:border-slate-200 text-foreground'
                          : 'border-transparent text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {label}
                    </button>
                    {extra === 'change' && tableSubTab === 'my-team' && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => {
                              setMyTeamModalInput(String(getStoredManagerId() ?? ''));
                              setMyTeamModalError('');
                              setMyTeamModalOpen(true);
                            }}
                            className="text-muted-foreground hover:text-primary cursor-pointer inline-flex p-0.5 rounded focus:outline-none focus:ring-2 focus:ring-ring"
                            aria-label={t('prices.change')}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="max-w-xs">
                          {t('prices.change')}
                        </TooltipContent>
                      </Tooltip>
                    )}
                    {extra === 'info' && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-foreground cursor-help inline-flex p-0.5 rounded focus:outline-none focus:ring-2 focus:ring-ring"
                            aria-label={t('prices.watchlistInfo')}
                          >
                            <HelpCircle className="h-4 w-4" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent side="bottom" align="start" className="max-w-xs w-auto bg-slate-700 text-white border-slate-600 text-center px-4 py-3">
                          <p className="mb-1.5">{t('prices.watchlistInfoLine1')}</p>
                          <p className="text-slate-300 text-xs">{t('prices.watchlistInfoLine2')}</p>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto -mx-1 sm:mx-0">
                <table className="w-full text-xs sm:text-sm min-w-0 table-fixed">
                  <colgroup>
                    <col className="w-[35%] sm:w-[28%] min-w-0 sm:min-w-[140px] md:min-w-[200px] md:w-[28%]" />
                    <col className="hidden sm:table-cell w-0 sm:w-[12%] min-w-[80px]" />
                    <col className="w-[26%] min-w-0 sm:min-w-[120px] md:min-w-[180px] md:w-[22%]" />
                    <col className="w-[22%] min-w-0 sm:min-w-[88px] md:w-[18%]" />
                    <col className="w-[17%] sm:w-[24%] min-w-0 sm:min-w-[72px] md:w-[20%]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-slate-700 bg-slate-900 text-white dark:bg-slate-800">
                      <SortHeader label={t('prices.player')} sortKey="name" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-white hover:bg-slate-700/80 [&_.opacity-40]:opacity-60 p-1.5 sm:p-2 md:p-3 text-left sm:text-center" />
                      <th className="hidden sm:table-cell p-1.5 sm:p-2 align-middle text-center">
                        <div className="flex justify-center">
                          <Select value={teamFilter} onValueChange={(v) => { setTeamFilter(v ?? '__all__'); setPage(0); }}>
                            <SelectTrigger className="h-8 sm:h-9 min-w-[80px] max-w-[120px] sm:max-w-[140px] border-slate-600 bg-slate-800 text-white text-[10px] sm:text-xs [&>span]:truncate">
                              <SelectValue placeholder={t('prices.allTeams')} />
                            </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__all__">{t('prices.allTeams')}</SelectItem>
                            {TEAM_IDS.filter((id) => TEAMS[id]).map((id) => (
                              <SelectItem key={id} value={TEAMS[id]!}>{TEAMS[id]}</SelectItem>
                            ))}
                          </SelectContent>
                          </Select>
                        </div>
                      </th>
                      <SortHeader label={t('prices.progressNow')} sortKey="progressNow" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-white hover:bg-slate-700/80 [&_.opacity-40]:opacity-60 p-1.5 sm:p-2 md:p-3 min-w-0 sm:min-w-[120px] md:min-w-[180px]" />
                      <SortHeader label={t('prices.prediction')} sortKey="prediction" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-white hover:bg-slate-700/80 [&_.opacity-40]:opacity-60 p-1.5 sm:p-2 md:p-3" />
                      <SortHeader label={t('prices.perHr')} sortKey="progressPerHr" currentKey={sortKey} dir={sortDir} onSort={handleSort} className="text-white hover:bg-slate-700/80 [&_.opacity-40]:opacity-60 p-1.5 sm:p-2 md:p-3" stackLabelAndIcon />
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map((p, idx) => (
                      <tr
                        key={p.id}
                        className={`border-b border-border last:border-0 hover:bg-muted/40 ${idx % 2 === 1 ? 'bg-muted/20' : ''}`}
                      >
                        <td className="p-1.5 sm:p-2 md:p-3 text-left sm:text-center min-w-0">
                          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                            <img src={`${LOGO_BASE}/${p.teamId}.png`} alt="" className="h-6 w-6 sm:h-8 sm:w-8 object-contain shrink-0" aria-hidden />
                            <div className="min-w-0 flex-1 truncate">
                              <p className="font-medium truncate text-foreground text-xs sm:text-sm">{p.name}</p>
                              <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{p.pos} £{Number(p.price).toFixed(1)}</p>
                            </div>
                            {(() => {
                              const isMyTeamFaller = myTeamIds.includes(p.id) && !p.isRiser;
                              const buyTenths = boughtValuesMap[String(p.id)] ?? boughtValuesMap[p.id];
                              const sellHint = isMyTeamFaller && buyTenths != null ? getSellNoteForFaller(p.price, p.price, buyTenths) : null;
                              if (!sellHint) return null;
                              return (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSellHintModalPlayer(p);
                                        setSellHintModalData(sellHint);
                                        setSellHintModalOpen(true);
                                      }}
                                      className={`p-0.5 sm:p-1 rounded hover:bg-muted shrink-0 ${sellHint.affects ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}
                                      aria-label={t('prices.sellingPrice')}
                                    >
                                      <Info className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {sellHint.affects ? t('prices.dropAffectsSellPrice') : t('prices.dropWontAffectSellPrice')}
                                  </TooltipContent>
                                </Tooltip>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => toggleWatchlist(p.id)}
                              className="p-0.5 sm:p-1 rounded hover:bg-muted shrink-0"
                              aria-label={watchlist.includes(p.id) ? t('prices.watchlist') : ''}
                              title={t('prices.watchlistInfo')}
                            >
                              <Star
                                className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${watchlist.includes(p.id) ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground'}`}
                              />
                            </button>
                          </div>
                        </td>
                        <td className="p-1.5 sm:p-2 md:p-3 hidden sm:table-cell text-center text-xs">{p.team}</td>
                        <td className="p-1.5 sm:p-2 md:p-3 text-center min-w-0">
                          <div className="space-y-0.5 sm:space-y-1 flex flex-col items-center">
                            <span className="tabular-nums text-[10px] sm:text-xs">{p.progressNow.toFixed(1)}%</span>
                            <div className="h-2.5 sm:h-3.5 w-full min-w-[60px] max-w-[100px] sm:min-w-[100px] sm:max-w-[160px] md:min-w-[140px] md:max-w-[200px] rounded-full overflow-hidden bg-slate-200 dark:bg-slate-600">
                              <div
                                className="h-full rounded-full transition-[width]"
                                style={{
                                  width: `${Math.min(100, Math.abs(p.progressNow))}%`,
                                  backgroundColor: p.isRiser ? 'hsl(var(--primary))' : 'hsl(var(--destructive))',
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        {(() => {
                            const tf = getTimeframeForPlayer(p, hoursUntilDeadline);
                            const isTonight = tf === 'Tonight';
                            const cellClass = isTonight
                              ? p.isRiser
                                ? 'bg-emerald-500/20 dark:bg-emerald-500/45 text-emerald-800 dark:text-emerald-100'
                                : 'bg-red-500/20 dark:bg-red-500/45 text-red-800 dark:text-red-100'
                              : '';
                            return (
                        <td className={`p-1.5 sm:p-2 md:p-3 text-center min-w-0 ${cellClass}`}>
                          <span className={`font-bold tabular-nums block text-[10px] sm:text-xs ${isTonight ? 'text-inherit' : p.isRiser ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                            {p.prediction.toFixed(2)}%
                          </span>
                          <p className={`text-[10px] leading-tight inline-flex items-center justify-center gap-0.5 ${isTonight ? 'text-inherit opacity-90' : 'text-muted-foreground'}`}>
                            {isTonight && (
                              <AlertTriangle className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                            )}
                            {t(timeframeKey(tf))}
                          </p>
                        </td>
                            );
                          })()}
                        <td className="p-1.5 sm:p-2 md:p-3 text-center min-w-0">
                          <div className={`tabular-nums flex flex-col sm:flex-row items-center justify-center gap-0 sm:gap-0.5 text-[10px] sm:text-xs ${p.progressPerHr >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            <span className="leading-tight">
                              {p.progressPerHr >= 0 ? '+' : ''}{p.progressPerHr.toFixed(2)}%
                            </span>
                            <span className="flex items-center justify-center sm:flex-initial">
                              {(() => {
                                const abs = Math.abs(p.progressPerHr);
                                const n = abs < 0.1 ? 1 : abs < 0.3 ? 2 : 3;
                                const Up = ChevronUp;
                                const Down = ChevronDown;
                                return p.progressPerHr >= 0
                                  ? Array.from({ length: n }, (_, i) => <Up key={i} className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0" />)
                                  : Array.from({ length: n }, (_, i) => <Down key={i} className="h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0" />);
                              })()}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(totalPages > 1 || (tableSubTab !== 'my-team' && filtered.length > 0)) && (
                <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 p-2 sm:p-3 border-t border-border">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
                    <p className="text-[10px] sm:text-xs text-muted-foreground">
                      {t('prices.showing')} {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filtered.length)} {t('prices.of')} {filtered.length}
                    </p>
                    {tableSubTab !== 'my-team' && (
                      <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs text-muted-foreground">
                        <span className="whitespace-nowrap">{t('prices.rowsPerPage')}</span>
                        <Select
                          value={String(tablePageSize)}
                          onValueChange={(v) => {
                            setTablePageSize(Number(v));
                            setPage(0);
                          }}
                        >
                          <SelectTrigger className="h-7 w-[64px] text-[10px] sm:text-xs border-border">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TABLE_PAGE_SIZES.map((n) => (
                              <SelectItem key={n} value={String(n)}>
                                {n}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </span>
                    )}
                  </div>
                  <div className="flex gap-0.5 sm:gap-1">
                    <button
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                      className="px-2 sm:px-3 py-0.5 sm:py-1 text-xs sm:text-sm rounded border border-border disabled:opacity-50 hover:bg-muted"
                    >
                      {t('prices.prev')}
                    </button>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      disabled={page >= totalPages - 1}
                      className="px-2 sm:px-3 py-0.5 sm:py-1 text-xs sm:text-sm rounded border border-border disabled:opacity-50 hover:bg-muted"
                    >
                      {t('prices.next')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* My Team ID modal */}
          <Dialog open={myTeamModalOpen} onOpenChange={(open) => {
            setMyTeamModalOpen(open);
            if (!open) setMyTeamModalError('');
          }}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{t('prices.myTeamModalTitle')}</DialogTitle>
                <DialogDescription>{t('prices.enterIdForMyTeam')}</DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const raw = myTeamModalInput.trim();
                  const id = raw === '' ? NaN : parseInt(raw, 10);
                  if (isNaN(id) || id <= 0) {
                    setMyTeamModalError(t('prices.myTeamModalInvalidId'));
                    return;
                  }
                  setMyTeamModalError('');
                  setMyTeamModalSubmitting(true);
                  fetchMyTeamSnapshotForManagerId(id)
                    .then((snap) => {
                      if (!snap || snap.ids.length === 0) {
                        setMyTeamModalError(t('prices.myTeamModalFetchError'));
                        return;
                      }
                      setStoredManagerId(id);
                      setCachedMyTeamIds(id, snap.ids, snap.curgw);
                      setMyTeamIds(snap.ids);
                      setMyTeamModalOpen(false);
                      fetchPlannerSnapshot(id).then(setBoughtValuesMap).catch(() => setBoughtValuesMap({}));
                    })
                    .catch(() => setMyTeamModalError(t('prices.myTeamModalFetchError')))
                    .finally(() => setMyTeamModalSubmitting(false));
                }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <label htmlFor="my-team-manager-id" className="text-sm font-medium">
                    FPL Manager ID
                  </label>
                  <Input
                    id="my-team-manager-id"
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 12345"
                    value={myTeamModalInput}
                    onChange={(e) => setMyTeamModalInput(e.target.value)}
                    className={`text-base ${myTeamModalError ? 'border-destructive' : ''}`}
                    disabled={myTeamModalSubmitting}
                  />
                  {myTeamModalError && (
                    <p className="text-xs text-destructive">{myTeamModalError}</p>
                  )}
                </div>
                <DialogFooter>
                  <button
                    type="submit"
                    disabled={myTeamModalSubmitting}
                    className="px-4 py-2 text-sm font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  >
                    {myTeamModalSubmitting ? '…' : t('prices.myTeamModalUpdate')}
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

            </>
          )}

          {/* Selling price (drop affects) modal - used from Table and Summary */}
          <Dialog open={sellHintModalOpen} onOpenChange={(open) => {
            setSellHintModalOpen(open);
            if (!open) { setSellHintModalPlayer(null); setSellHintModalData(null); }
          }}>
            <DialogContent className="sm:max-w-sm">
              <DialogHeader>
                <DialogTitle>{sellHintModalPlayer?.name ?? ''}</DialogTitle>
                <DialogDescription>{t('prices.sellingPrice')}</DialogDescription>
              </DialogHeader>
              {sellHintModalPlayer && sellHintModalData && (
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{t('prices.boughtPrice')}</span>
                    <span className="font-medium tabular-nums">£{sellHintModalData.buyPrice.toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{t('prices.currentPrice')}</span>
                    <span className="font-medium tabular-nums">£{Number(sellHintModalPlayer.price).toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{t('prices.sellingPriceNow')}</span>
                    <span className="font-semibold tabular-nums text-primary">£{sellHintModalData.sellPriceNow.toFixed(1)}</span>
                  </div>
                  <div className="flex justify-between gap-2 pt-1">
                    <span className="text-muted-foreground text-sm">{t('prices.sellingPriceAtRisk')}</span>
                    <span className={`font-bold tabular-nums text-sm ${sellHintModalData.affects ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}>
                      {sellHintModalData.affects ? t('prices.atRiskYes') : t('prices.atRiskNo')}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground pt-0.5">
                    {sellHintModalData.affects ? t('prices.dropAffectsSellPrice') : t('prices.dropWontAffectSellPrice')}
                  </p>
                </div>
              )}
            </DialogContent>
          </Dialog>

          {mainTab === 'top-transfers' && (
            <>
              {!isPremium && <LeaderboardAtf />}
              <StoryDivider title={t('prices.transferTrends')} />
              <section id="top-transfers" className="scroll-mt-24 animate-fade-in mb-10" style={{ animationDelay: '120ms' }}>
                <div className="mb-6">
                  <p className="text-xs text-muted-foreground mb-2">{t('prices.transferFlowCaption')}</p>
                  <TransferFlowGraph transfers={topTransfers} />
                </div>
                <div className="bg-card rounded-xl border border-border overflow-hidden">
                  <div className="p-3 border-b border-border">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        type="text"
                        placeholder={t('prices.searchPlaceholder')}
                        value={transferSearch}
                        onChange={(e) => setTransferSearch(e.target.value)}
                        className="pl-9 h-9 text-base bg-muted/50 border-border"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[320px]">
                      <colgroup>
                        <col className="w-12" />
                        <col className="min-w-[7rem] sm:min-w-[8rem]" />
                        <col className="min-w-[7rem] sm:min-w-[8rem]" />
                        <col className="w-16 sm:w-20" />
                        <col className="w-14 sm:w-16" />
                      </colgroup>
                      <thead>
                        <tr className="border-b border-border bg-muted/50">
                          <TransferSortHeader label="#" sortKey="rank" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} align="left" />
                          <TransferSortHeader label={t('prices.playerIn')} sortKey="playerIn" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} className="min-w-[7rem] sm:min-w-[8rem]" />
                          <TransferSortHeader label={t('prices.playerOut')} sortKey="playerOut" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} className="min-w-[7rem] sm:min-w-[8rem]" />
                          <TransferSortHeader label={t('prices.count')} sortKey="count" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} align="right" />
                          <TransferSortHeader label="%" sortKey="pct" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} align="right" />
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedTransfers.map((trow) => (
                          <tr key={`${trow.rank}-${trow.playerIn}-${trow.playerOut}`} className="border-b border-border last:border-0 hover:bg-muted/30">
                            <td className="p-3 font-medium">{trow.rank}</td>
                            <td className="p-3 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <img src={`${LOGO_BASE}/${trow.playerInTeamId}.png`} alt="" className="h-6 w-6 object-contain shrink-0" />
                                <span className="truncate min-w-0">{trow.playerIn}</span>
                              </div>
                            </td>
                            <td className="p-3 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <img src={`${LOGO_BASE}/${trow.playerOutTeamId}.png`} alt="" className="h-6 w-6 object-contain shrink-0" />
                                <span className="truncate min-w-0">{trow.playerOut}</span>
                              </div>
                            </td>
                            <td className="p-3 text-right tabular-nums">{trow.count}</td>
                            <td className="p-3 text-right tabular-nums">{trow.pct}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredAndSortedTransfers.length === 0 && (
                    <p className="p-4 text-center text-muted-foreground text-sm">{t('prices.noTransferResults')}</p>
                  )}
                  {filteredAndSortedTransfers.length > 0 && totalTransferPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 p-3 border-t border-border">
                      <p className="text-xs text-muted-foreground">
                        {t('prices.showing')} {transferPage * TRANSFER_PAGE_SIZE + 1}–{Math.min((transferPage + 1) * TRANSFER_PAGE_SIZE, filteredAndSortedTransfers.length)} {t('prices.of')} {filteredAndSortedTransfers.length}
                      </p>
                      <div className="flex gap-1">
                        <button
                          onClick={() => setTransferPage((p) => Math.max(0, p - 1))}
                          disabled={transferPage === 0}
                          className="px-3 py-1 text-xs rounded border border-border disabled:opacity-50 hover:bg-muted"
                        >
                          {t('prices.prev')}
                        </button>
                        <button
                          onClick={() => setTransferPage((p) => Math.min(totalTransferPages - 1, p + 1))}
                          disabled={transferPage >= totalTransferPages - 1}
                          className="px-3 py-1 text-xs rounded border border-border disabled:opacity-50 hover:bg-muted"
                        >
                          {t('prices.next')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {mainTab === 'past-changes' && (
            <>
              {!isPremium && <LeaderboardAtf />}
            <section className="animate-fade-in mb-10">
              <StoryDivider title={t('prices.checkPast')} />
              <div className="bg-card rounded-xl border border-border p-6 text-center">
                <p className="text-muted-foreground mb-4">{t('prices.checkPastSub')}</p>
                <a
                  href="https://www.livefpl.net/price_changes"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90"
                >
                  {t('prices.pastChanges')}
                </a>
              </div>
            </section>
            </>
          )}

          {mainTab === 'accuracy' && (
            <>
              {!isPremium && <LeaderboardAtf />}
            <section className="animate-fade-in mb-10">
              <StoryDivider title={t('prices.accuracy')} />
              <div className="bg-card rounded-xl border border-border p-6 text-center">
                <p className="text-muted-foreground mb-2">{t('prices.checkAccuracy')}</p>
                <p className="text-xs text-muted-foreground mb-4">{t('prices.accuracyDisclaimer')}</p>
                <a
                  href="https://www.whatthef.pl/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-medium hover:opacity-90"
                >
                  {t('prices.accuracy')} → whatthef.pl
                </a>
              </div>
            </section>
            </>
          )}

          {/* When viewing any tab other than Transfer Trends: ad then Transfer Trends below */}
          {mainTab !== 'top-transfers' && (
            <>
              {!isPremium && <MedRectBtf slot={6} />}
              <StoryDivider title={t('prices.transferTrends')} />
              <section id="top-transfers" className="scroll-mt-24 animate-fade-in mb-10" style={{ animationDelay: '120ms' }}>
                <div className="mb-6">
                  <p className="text-xs text-muted-foreground mb-2">{t('prices.transferFlowCaption')}</p>
                  <TransferFlowGraph transfers={topTransfers} />
                </div>
                <div className="bg-card rounded-xl border border-border overflow-hidden">
                  <div className="p-3 border-b border-border">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        type="text"
                        placeholder={t('prices.searchPlaceholder')}
                        value={transferSearch}
                        onChange={(e) => setTransferSearch(e.target.value)}
                        className="pl-9 h-9 text-base bg-muted/50 border-border"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm min-w-[320px]">
                      <colgroup>
                        <col className="w-12" />
                        <col className="min-w-[7rem] sm:min-w-[8rem]" />
                        <col className="min-w-[7rem] sm:min-w-[8rem]" />
                        <col className="w-16 sm:w-20" />
                        <col className="w-14 sm:w-16" />
                      </colgroup>
                      <thead>
                        <tr className="border-b border-border bg-muted/50">
                          <TransferSortHeader label="#" sortKey="rank" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} align="left" />
                          <TransferSortHeader label={t('prices.playerIn')} sortKey="playerIn" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} className="min-w-[7rem] sm:min-w-[8rem]" />
                          <TransferSortHeader label={t('prices.playerOut')} sortKey="playerOut" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} className="min-w-[7rem] sm:min-w-[8rem]" />
                          <TransferSortHeader label={t('prices.count')} sortKey="count" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} align="right" />
                          <TransferSortHeader label="%" sortKey="pct" currentKey={transferSortKey} dir={transferSortDir} onSort={handleTransferSort} align="right" />
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedTransfers.map((trow) => (
                          <tr key={`${trow.rank}-${trow.playerIn}-${trow.playerOut}`} className="border-b border-border last:border-0 hover:bg-muted/30">
                            <td className="p-3 font-medium">{trow.rank}</td>
                            <td className="p-3 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <img src={`${LOGO_BASE}/${trow.playerInTeamId}.png`} alt="" className="h-6 w-6 object-contain shrink-0" />
                                <span className="truncate min-w-0">{trow.playerIn}</span>
                              </div>
                            </td>
                            <td className="p-3 min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <img src={`${LOGO_BASE}/${trow.playerOutTeamId}.png`} alt="" className="h-6 w-6 object-contain shrink-0" />
                                <span className="truncate min-w-0">{trow.playerOut}</span>
                              </div>
                            </td>
                            <td className="p-3 text-right tabular-nums">{trow.count}</td>
                            <td className="p-3 text-right tabular-nums">{trow.pct}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredAndSortedTransfers.length === 0 && (
                    <p className="p-4 text-center text-muted-foreground text-sm">{t('prices.noTransferResults')}</p>
                  )}
                  {filteredAndSortedTransfers.length > 0 && totalTransferPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5 p-3 border-t border-border">
                      <p className="text-xs text-muted-foreground">
                        {t('prices.showing')} {transferPage * TRANSFER_PAGE_SIZE + 1}–{Math.min((transferPage + 1) * TRANSFER_PAGE_SIZE, filteredAndSortedTransfers.length)} {t('prices.of')} {filteredAndSortedTransfers.length}
                      </p>
                      <div className="flex gap-1">
                        <button
                          onClick={() => setTransferPage((p) => Math.max(0, p - 1))}
                          disabled={transferPage === 0}
                          className="px-3 py-1 text-xs rounded border border-border disabled:opacity-50 hover:bg-muted"
                        >
                          {t('prices.prev')}
                        </button>
                        <button
                          onClick={() => setTransferPage((p) => Math.min(totalTransferPages - 1, p + 1))}
                          disabled={transferPage >= totalTransferPages - 1}
                          className="px-3 py-1 text-xs rounded border border-border disabled:opacity-50 hover:bg-muted"
                        >
                          {t('prices.next')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {/* Ad after Transfer Trends when that tab is selected */}
          {mainTab === 'top-transfers' && !isPremium && <MedRectBtf slot={6} />}
          {!isPremium && <InContentAd />}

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

const Prices2 = () => (
  <ThemeProvider>
    <LanguageProvider>
      <Prices2Content />
    </LanguageProvider>
  </ThemeProvider>
);

export default Prices2;
