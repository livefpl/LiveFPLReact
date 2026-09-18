import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  CHIP_KEYS,
  clubCrestUri,
  displayMoney,
  chipLabel,
  emojiFromMulEo,
  findEmojiGlyph,
  statusMeta,
  NEW_BADGE_URI,
  type ChipCode,
} from '@/services/planner-engine';
import {
  buildRatingRgbFromBase,
  getRatingAndColor,
  nextFixtures,
  shortFixture,
  tinyFixture,
} from '@/services/planner-fixtures';
import type { UsePlannerReturn } from '@/hooks/usePlanner';
import { AllPlayersStatsModal } from './AllPlayersStatsModal';
import { ComparePlansModal } from './ComparePlansModal';
import { PlayerCompareModal } from './PlayerCompareModal';
import { PlayerStatsDialog } from './PlayerStatsDialog';
import { TransferMarketSheet } from './TransferMarketSheet';
import { XDangersModal } from './XDangersModal';
import { GwFixturesPanel } from './GwFixturesPanel';
import { EoHelpDialog } from './EoHelpDialog';
import { PredictedEoListDialog } from './PredictedEoListDialog';
import {
  Settings,
  BarChart2,
  List,
  Calendar,
  AlertTriangle,
  Copy,
  Pencil,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useLanguage } from '@/contexts/LanguageContext';

const POS_LABELS: Record<number, string> = { 1: 'GK', 2: 'DEF', 3: 'MID', 4: 'FWD' };
const CHIP_CODES: ChipCode[] = ['wildcard', 'freehit', 'bboost', '3xc'];

interface Props {
  planner: UsePlannerReturn;
  managerId: number;
}

export function PlannerBoard({ planner: p, managerId }: Props) {
  const { t } = useLanguage();
  const [actionPid, setActionPid] = useState<number | null>(null);
  const [chipsOpen, setChipsOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [tickerLookahead, setTickerLookahead] = useState(5);
  const [dangersOpen, setDangersOpen] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bankEditOpen, setBankEditOpen] = useState(false);
  const [sellEditOpen, setSellEditOpen] = useState(false);
  const [sellPid, setSellPid] = useState<number | null>(null);
  const [sellDraft, setSellDraft] = useState(0);
  const [bankDraft, setBankDraft] = useState(0);
  const [gwPickerOpen, setGwPickerOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [playerCompareOpen, setPlayerCompareOpen] = useState(false);
  const [comparePlayerA, setComparePlayerA] = useState<number | null>(null);
  const [comparePlayerB, setComparePlayerB] = useState<number | null>(null);
  const [newPlanName, setNewPlanName] = useState('');
  const [infoPid, setInfoPid] = useState<number | null>(null);
  const [fdrEditorOpen, setFdrEditorOpen] = useState(false);
  const [fdrEditorDraft, setFdrEditorDraft] = useState<Record<string, number>>({});
  const [eoHelpOpen, setEoHelpOpen] = useState(false);
  const [xEoListOpen, setXEoListOpen] = useState(false);
  const [xEoTeamFilter, setXEoTeamFilter] = useState<string | null>(null);

  const ratingRgb = useMemo(
    () => buildRatingRgbFromBase(p.fdrRatingsBase),
    [p.fdrRatingsBase]
  );

  const getColor = (label: string) => {
    const r = getRatingAndColor(label, {
      fdrLiveDraft: p.fdrLiveDraft,
      fdrOverrides: p.fdrOverrides,
      useCustomFdr: p.useCustomFdr,
      fdrRatingsBase: p.fdrRatingsBase,
      ratingRgbFromBase: ratingRgb,
    });
    return { color: r.color, text: r.text, d: r.d };
  };

  const fixtureOpts = {
    fdr: p.fdr,
    teamNameByPid: p.playersInfo?.teams,
    getColor: (label: string) => {
      const c = getColor(label);
      return { color: c.color, text: c.text };
    },
  };

  const current = p.current;
  const gw = p.gw ?? 1;
  const { gkRow, defRow, midRow, fwdRow, benchRow, benchBoostOn } = p.displayRows;

  const openAction = (pid: number) => {
    if (p.benchFrom != null) {
      if (p.isValidSwapTarget(pid)) p.completeBenchSwap(pid);
      else p.startBenchSwap(pid);
      return;
    }
    setActionPid(pid);
  };

  const nameOf = (pid: number) => p.players?.[pid] || p.players?.[String(pid)] || String(pid);
  const crestOf = (pid: number) =>
    clubCrestUri(p.teamNumsMap?.[pid] || p.teamNumsMap?.[String(pid)] || 1);

  // Match mobile: FH/WC (and GW1) show unlimited allowed transfers; real FT is kept in state.
  const ftDisplay =
    gw === 1 ||
    current?.chip === 'freehit' ||
    current?.chip === 'wildcard' ||
    !Number.isFinite(Number(current?.ft))
      ? '∞'
      : String(Math.min(5, Math.floor(Number(current?.ft ?? 1))));

  const transfersLabel =
    current?.used != null ? `${current.used}/${ftDisplay}` : '—';

  const PlayerSlot = ({
    pid,
    isBench,
  }: {
    pid: number;
    isBench?: boolean;
  }) => {
    const st = statusMeta(pid, p.extendedInfo);
    const isCap = current?.cap === pid;
    const isVice = current?.vice === pid;
    const tcOn = current?.chip === '3xc';
    const isNew = gw !== 1 && p.newInsSet.has(pid);
    const isBenchSel = p.benchFrom === pid;
    const isValidT = p.benchFrom != null && p.benchFrom !== pid && p.isValidSwapTarget(pid);

    const fixtureGWs = p.gw != null ? nextFixtures(pid, p.gw, fixtureOpts) : [];
    const firstGW = fixtureGWs[0];
    const miniGWs = fixtureGWs.slice(1, 4);

    const showEoBar = p.showPredictedEo && p.predictedEos != null;
    const showMiniRow = p.showMinis && miniGWs.length > 0;

    const predEoRaw = p.predictedEos?.[String(pid)] ?? p.predictedEos?.[pid];
    const predEoFrac = Number(predEoRaw);
    const hasPredEo = Number.isFinite(predEoFrac);
    const predEoLabel = hasPredEo
      ? `xEO: ${predEoFrac > 0 ? Math.round(predEoFrac * 100) : (predEoFrac * 100).toFixed(1)}%`
      : 'xEO: —';

    const inXI = (current?.picks || []).slice(0, 11).includes(pid);
    const exposureMul = !inXI ? 0 : isCap ? (tcOn ? 3 : 2) : 1;
    const eoEmoji =
      showEoBar && hasPredEo
        ? findEmojiGlyph(
            emojiFromMulEo({ mul: exposureMul, eoFraction: predEoFrac, points: 0, status: 'y' })
          )
        : '';

    return (
      <div
        className={cn(
          'relative flex flex-col items-center select-none',
          'w-[19%] min-w-[46px] max-w-[74px]',
          isBenchSel && 'ring-2 ring-sky-400 rounded-md',
          isValidT && 'ring-2 ring-emerald-400 rounded-md',
          tcOn && isCap && 'ring-2 ring-amber-400 rounded-md'
        )}
      >
        {/* Kit + badges */}
        <button
          type="button"
          onClick={() => openAction(pid)}
          className="relative block"
          title={nameOf(pid)}
        >
          <img
            src={crestOf(pid)}
            alt=""
            className={cn('object-contain drop-shadow', isBench ? 'h-7 w-7' : 'h-8 w-8 sm:h-9 sm:w-9')}
          />
          {(isCap || isVice) && (
            <span
              className={cn(
                'absolute bottom-0 -left-1.5 text-[8px] font-extrabold leading-none rounded-full h-[14px] w-[14px] flex items-center justify-center border',
                isCap && tcOn
                  ? 'bg-amber-400 text-black border-amber-600'
                  : 'bg-black text-white border-black'
              )}
            >
              {isCap ? (tcOn ? 'TC' : 'C') : 'V'}
            </span>
          )}
          {isNew && (
            <img src={NEW_BADGE_URI} alt="new" className="absolute -top-1 -right-1 h-3 w-3 rounded-sm" />
          )}
          {!!st.flag && !isNew && (
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-sm border border-black/30"
              style={{ background: st.flag.color }}
              title={st.flag.label ? `${st.flag.label}%` : 'Unavailable'}
            />
          )}
        </button>

        {/* Quick actions: swap (left) / transfer out (right) */}
        <button
          type="button"
          onClick={() => (p.benchFrom == null ? p.startBenchSwap(pid) : p.completeBenchSwap(pid))}
          className="absolute top-1 left-0 h-[15px] w-[15px] rounded-full bg-[#ebff00] border border-black/15 shadow flex items-center justify-center hover:brightness-95"
          title="Bench / swap"
        >
          <ArrowUpDown className="h-2.5 w-2.5 text-black" />
        </button>
        <button
          type="button"
          onClick={() => p.beginTransferFor(pid)}
          className="absolute top-1 right-0 h-[15px] w-[15px] rounded-full bg-black border border-black/15 shadow flex items-center justify-center hover:bg-neutral-800"
          title="Transfer out"
        >
          <X className="h-2.5 w-2.5 text-white" strokeWidth={3} />
        </button>

        {/* Name bar */}
        <div
          className="w-full text-[9px] font-bold leading-[12px] truncate text-center rounded-t-[4px] bg-black text-white"
          style={
            st.status !== 'a' && st.flag
              ? { background: st.flag.color, color: '#000' }
              : undefined
          }
        >
          {nameOf(pid)}
        </div>

        {/* Fixture bar (current GW, supports DGW / BGW) */}
        {firstGW && !firstGW.isBlank ? (
          firstGW.fixtures.length === 1 ? (
            <div
              className="w-full text-[9px] leading-[12px] text-center truncate"
              style={{ background: firstGW.fixtures[0].color, color: firstGW.fixtures[0].textColor }}
            >
              {shortFixture(firstGW.fixtures[0].label)}
            </div>
          ) : (
            <div className="w-full flex">
              {firstGW.fixtures.map((f, idx) => (
                <div
                  key={`fix-${idx}`}
                  className="flex-1 text-[7px] leading-[12px] text-center truncate"
                  style={{ background: f.color, color: f.textColor }}
                >
                  {shortFixture(f.label)}
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="w-full text-[9px] leading-[12px] text-center bg-neutral-400/40 text-black">
            —
          </div>
        )}

        {/* Sell price */}
        <div
          className={cn(
            'w-full text-[10px] leading-[12px] text-center bg-white text-black dark:bg-slate-800 dark:text-slate-100',
            !showEoBar && !showMiniRow && 'rounded-b-[4px]'
          )}
        >
          {displayMoney(p.getSellPriceTenths(pid))}
        </div>

        {/* xEO (optional) */}
        {showEoBar && (
          <div
            className={cn(
              'w-full text-[8px] leading-[12px] text-center truncate bg-lime-200 text-black dark:bg-[#243B5A] dark:text-white',
              !showMiniRow && 'rounded-b-[4px]'
            )}
          >
            {eoEmoji ? `${predEoLabel} ${eoEmoji}` : predEoLabel}
          </div>
        )}

        {/* Mini fixtures (optional) */}
        {showMiniRow && (
          <div className="w-full flex rounded-b-[4px] overflow-hidden">
            {miniGWs.map((g) =>
              g.isBlank ? (
                <div key={`mini-${g.gw}`} className="flex-1 text-[7px] leading-[10px] text-center bg-neutral-400/25 text-neutral-700">
                  —
                </div>
              ) : (
                <div key={`mini-${g.gw}`} className="flex-1 flex flex-col">
                  {g.fixtures.map((f, i) => (
                    <div
                      key={`mini-${g.gw}-${i}`}
                      className="text-[7px] leading-[10px] text-center truncate"
                      style={{ background: f.color, color: f.textColor }}
                    >
                      {tinyFixture(f.label)}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}
      </div>
    );
  };

  const Row = ({ ids, isBench }: { ids: number[]; isBench?: boolean }) => (
    <div className={cn('flex justify-center items-start gap-1 sm:gap-1.5 w-full', isBench && 'mt-1')}>
      {ids.map((pid) => (
        <PlayerSlot key={pid} pid={pid} isBench={isBench} />
      ))}
    </div>
  );

  // Season summary rows
  const summaryRows = useMemo(() => {
    return Object.keys(p.weeks)
      .map(Number)
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
      .map((g) => {
        const w = p.weeks[g];
        return {
          gw: g,
          chip: w?.chip,
          used: w?.used || 0,
          hits: w?.hits || 0,
          bank: w?.bank || 0,
          transfers: w?.transfers || [],
          cap: w?.cap,
        };
      });
  }, [p.weeks]);

  const tickerGws = useMemo(() => {
    const n = Math.max(1, Math.min(38, tickerLookahead));
    return Array.from({ length: n }, (_, i) => gw + i).filter((g) => g <= 38);
  }, [gw, tickerLookahead]);

  // Ticker teams — easiest fixtures first over the visible GW window
  const tickerTeams = useMemo(() => {
    if (!p.fdr || typeof p.fdr !== 'object') return [];
    const teams = Object.keys(p.fdr as object);
    const scoreOf = (team: string) => {
      const perGw = ((p.fdr as Record<string, unknown[][]>)[team] || []) as unknown[][];
      let score = 0;
      let count = 0;
      for (const g of tickerGws) {
        const fixtures = (perGw[g - 1] || []) as unknown[];
        if (!fixtures.length) {
          score += 5;
          count += 1;
          continue;
        }
        let gwScore = 0;
        for (const entry of fixtures) {
          const label = Array.isArray(entry) ? String(entry[0]) : String(entry);
          gwScore += getColor(label).d;
        }
        score += gwScore / fixtures.length;
        count += 1;
      }
      return count ? score : Number.POSITIVE_INFINITY;
    };
    return [...teams].sort((a, b) => {
      const diff = scoreOf(a) - scoreOf(b);
      return diff !== 0 ? diff : a.localeCompare(b);
    });
  }, [p.fdr, tickerGws, p.fdrLiveDraft, p.fdrOverrides, p.useCustomFdr, p.fdrRatingsBase]);

  const tickerMineByTeam = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const pid of current?.picks || []) {
      const team = p.teamOf(pid);
      if (!team) continue;
      (out[team] ||= []).push(p.players?.[pid] || String(pid));
    }
    return out;
  }, [current?.picks, p]);

  const tickerScoreForTeam = (team: string) => {
    if (!p.fdr || typeof p.fdr !== 'object') return null;
    const perGw = ((p.fdr as Record<string, unknown[][]>)[team] || []) as unknown[][];
    let score = 0;
    let count = 0;
    for (const g of tickerGws) {
      const fixtures = (perGw[g - 1] || []) as unknown[];
      if (!fixtures.length) {
        score += 5;
        count += 1;
        continue;
      }
      let gwScore = 0;
      for (const entry of fixtures) {
        const label = Array.isArray(entry) ? String(entry[0]) : String(entry);
        gwScore += getColor(label).d;
      }
      score += gwScore / fixtures.length;
      count += 1;
    }
    return count ? Math.round(score * 10) / 10 : null;
  };

  const openSellEdit = (pid: number) => {
    setSellPid(pid);
    setSellDraft(p.getSellPriceTenths(pid));
    setSellEditOpen(true);
    setActionPid(null);
  };

  const openBankEdit = () => {
    const val =
      p.bankOverrides?.[gw] != null
        ? Number(p.bankOverrides[gw])
        : Number(current?.bank || 0);
    setBankDraft(val);
    setBankEditOpen(true);
  };

  const startFdrEditor = () => {
    const draft: Record<string, number> = {};
    for (const [label, v] of Object.entries(p.fdrRatingsBase || {})) {
      if (Array.isArray(v)) draft[label] = Number(v[0]) || 3;
    }
    Object.assign(draft, p.fdrOverrides);
    setFdrEditorDraft(draft);
    p.setFdrLiveDraft(draft);
    setFdrEditorOpen(true);
  };

  const scrollToTicker = () => {
    document.getElementById('planner-season-ticker')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openPlayerCompare = (pidA: number | null, pidB: number | null = null) => {
    setComparePlayerA(pidA);
    setComparePlayerB(pidB);
    setPlayerCompareOpen(true);
  };

  return (
    <div className="w-full max-w-3xl lg:max-w-5xl mx-auto space-y-3">
      <div className="flex justify-end gap-1.5 flex-wrap">
        <PredictedEoListDialog
          planner={p}
          open={xEoListOpen}
          onOpenChange={(open) => {
            setXEoListOpen(open);
            if (!open) setXEoTeamFilter(null);
          }}
          teamFilter={xEoTeamFilter}
          onOpenAll={() => setXEoTeamFilter(null)}
          onOpenPlayerInfo={setInfoPid}
        />
        <EoHelpDialog open={eoHelpOpen} onOpenChange={setEoHelpOpen} />
      </div>

      {/* Controls */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {[
          { label: 'Summary', icon: List, onClick: () => setSummaryOpen(true) },
          { label: 'xDangers', icon: AlertTriangle, onClick: () => setDangersOpen(true) },
          { label: 'Ticker', icon: Calendar, onClick: scrollToTicker },
          { label: 'Stats', icon: BarChart2, onClick: () => setStatsOpen(true) },
          { label: 'Plans', icon: Copy, onClick: () => setPlansOpen(true) },
          { label: 'Settings', icon: Settings, onClick: () => setSettingsOpen(true) },
        ].map((b) => (
          <Button key={b.label} variant="outline" size="sm" className="h-9 gap-0.5 px-1.5 sm:px-3 text-[10px] sm:text-xs" onClick={b.onClick}>
            <b.icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{b.label}</span>
          </Button>
        ))}
      </div>

      {/* Nav */}
      <div className="flex flex-wrap items-center gap-2 justify-center">
        <Button
          variant="outline"
          size="sm"
          className="h-9 px-3 text-xs font-semibold"
          disabled={gw <= p.minGw}
          onClick={p.goPrevGw}
        >
          {t('planner.previous')}
        </Button>
        <Button variant="secondary" size="sm" className="min-w-[100px] font-display font-bold" onClick={() => setGwPickerOpen(true)}>
          GW {gw}
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-9 px-3 text-xs font-semibold"
          disabled={gw >= 38}
          onClick={p.goNextGw}
        >
          {t('planner.next')}
        </Button>
      </div>

      {/* Top bar */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border bg-card p-2">
          <div className="text-[10px] text-muted-foreground uppercase">Transfers</div>
          <div className="font-display font-bold text-sm">{transfersLabel}</div>
        </div>
        <button type="button" className="rounded-lg border bg-card p-2 hover:bg-accent/40" onClick={openBankEdit}>
          <div className="text-[10px] text-muted-foreground uppercase flex items-center justify-center gap-0.5">
            Bank <Pencil className="h-2.5 w-2.5" />
          </div>
          <div className="font-display font-bold text-sm">{displayMoney(current?.bank || 0)}</div>
        </button>
        <div className="rounded-lg border bg-card p-2">
          <div className="text-[10px] text-muted-foreground uppercase">Cost</div>
          <div
            className={cn(
              'font-display font-bold text-sm',
              (current?.hits || 0) > 0 && 'text-destructive'
            )}
          >
            {(current?.hits || 0) > 0 ? -Math.abs(current!.hits) : 0}
          </div>
        </div>
      </div>

      {p.benchFrom != null && (
        <div className="text-center text-xs text-amber-600 dark:text-amber-400">
          Bench mode: tap a valid target to swap, or tap same player to cancel
        </div>
      )}

      {/* Pitch + this-GW fixtures */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-start">
        <div className="flex justify-center w-full lg:flex-1 min-w-0 lg:self-start">
          <div
            className="relative rounded-xl overflow-hidden border border-border shadow-sm w-full"
            style={{
              backgroundImage: 'url(https://livefpl.us/figures/Pitch.svg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              aspectRatio: '405 / 540',
              maxWidth: `${Math.round(480 * p.zoom)}px`,
            }}
          >
            <button
              type="button"
              onClick={() => setChipsOpen(true)}
              className="absolute top-12 left-2 z-10 flex items-center gap-1 rounded-full bg-background/90 border px-2 py-1 text-xs font-semibold shadow"
            >
              🎰 {chipLabel(current?.chip || null)}
            </button>

            <button
              type="button"
              onClick={() => setDangersOpen(true)}
              className="absolute top-12 right-2 z-10 flex flex-col items-center leading-tight rounded-full bg-background/90 border px-2.5 py-1 shadow hover:bg-accent/60"
              aria-label={t('misc.templateRating')}
            >
              <span
                className={cn(
                  'text-xs font-semibold tabular-nums',
                  !p.templateRating
                    ? 'text-muted-foreground'
                    : p.templateRating.pct >= 85
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : p.templateRating.pct >= 70
                        ? 'text-yellow-600 dark:text-yellow-400'
                        : 'text-orange-600 dark:text-orange-400'
                )}
              >
                {p.templateRating
                  ? `${p.templateRating.emoji} ${Math.round(p.templateRating.pct)}%`
                  : '—'}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[9px] font-medium text-muted-foreground">
                {t('misc.template')}
                <span className="text-[8px] opacity-70" aria-hidden>
                  ›
                </span>
              </span>
            </button>

            <div className="absolute inset-0 flex flex-col justify-evenly py-2 px-1">
              <Row ids={gkRow} />
              <Row ids={defRow} />
              <Row ids={midRow} />
              <Row ids={fwdRow} />
              {!benchBoostOn && benchRow.length > 0 && (
                <div className="bg-black/25 mx-1 rounded-lg py-1">
                  <Row ids={benchRow} isBench />
                </div>
              )}
            </div>
          </div>
        </div>

        <GwFixturesPanel
          gw={gw}
          fixturesNames={p.fixturesNames}
          fdr={p.fdr}
          getColor={getColor}
          predictedEos={p.predictedEos}
          teamNameByPid={p.playersInfo?.teams}
          teamNums={p.teamNums}
          canPrev={gw > p.minGw}
          canNext={gw < 38}
          onPrev={p.goPrevGw}
          onNext={p.goNextGw}
          onTeamClick={(teamName) => {
            if (!p.predictedEos) return;
            setXEoTeamFilter(teamName);
            setXEoListOpen(true);
          }}
          className="w-full lg:w-[300px] xl:w-[340px] shrink-0"
        />
      </div>

      {/* Player action menu (centered — avoids bottom ads) */}
      <Dialog open={actionPid != null} onOpenChange={(o) => !o && setActionPid(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {actionPid != null
                ? `${nameOf(actionPid)}${
                    POS_LABELS[p.types[actionPid] || 0] || p.teamOf(actionPid)
                      ? ` — ${[POS_LABELS[p.types[actionPid] || 0], p.teamOf(actionPid)].filter(Boolean).join(' · ')}`
                      : ''
                  }`
                : ''}
            </DialogTitle>
          </DialogHeader>
          {actionPid != null && (
            <div className="grid gap-1">
              {(() => {
                const fx = p.gw != null ? nextFixtures(actionPid, p.gw, fixtureOpts).slice(0, 5) : [];
                if (!fx.length) return null;
                return (
                  <div className="flex flex-wrap items-start gap-1.5 px-1 pb-3">
                    {fx.map((g, gi) =>
                      g.isBlank ? (
                        <span
                          key={`as-fx-${gi}`}
                          className="min-w-[36px] rounded-md px-1.5 py-1 text-[9px] font-bold text-center bg-muted text-muted-foreground"
                        >
                          —
                        </span>
                      ) : (
                        <span key={`as-fx-${gi}`} className="flex flex-col gap-0.5 min-w-[36px]">
                          {g.fixtures.map((f, fi) => (
                            <span
                              key={`as-fx-${gi}-${fi}`}
                              className="rounded-md px-1.5 py-1 text-[9px] font-bold text-center truncate"
                              style={{ background: f.color, color: f.textColor }}
                              title={f.label}
                            >
                              {tinyFixture(f.label)}
                            </span>
                          ))}
                        </span>
                      )
                    )}
                  </div>
                );
              })()}
              {[
                { label: 'Compare', fn: () => { openPlayerCompare(actionPid); setActionPid(null); } },
                { label: 'Make Captain', fn: () => { p.setCaptain(actionPid); setActionPid(null); } },
                { label: 'Make Vice', fn: () => { p.setVice(actionPid); setActionPid(null); } },
                { label: 'Bench / Swap', fn: () => { p.startBenchSwap(actionPid); setActionPid(null); } },
                { label: 'Transfer Out', fn: () => { p.beginTransferFor(actionPid); setActionPid(null); } },
                { label: 'Change Sell Price', fn: () => openSellEdit(actionPid) },
              ].map((a) => (
                <Button key={a.label} variant="ghost" className="justify-start" onClick={a.fn}>
                  {a.label}
                </Button>
              ))}
              <div className="text-xs text-muted-foreground px-3 pt-2">
                Sell: {displayMoney(p.getSellPriceTenths(actionPid))} · Pos:{' '}
                {POS_LABELS[p.types[actionPid] || 0] || '—'}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Transfer market */}
      <TransferMarketSheet
        planner={p}
        fixtureOpts={fixtureOpts}
        onOpenPlayerInfo={setInfoPid}
        onComparePlayers={(a, b) => openPlayerCompare(a, b)}
      />

      {/* Chips */}
      <Dialog open={chipsOpen} onOpenChange={setChipsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Chips — GW {gw}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            {CHIP_CODES.map((code) => {
              if (!code) return null;
              const on = current?.chip === code;
              const selectable = p.chipIsSelectable(code, gw) || on;
              const status = p.chipStatusLabel(code, gw, on);
              return (
                <Button
                  key={code}
                  variant={on ? 'default' : 'outline'}
                  disabled={!selectable}
                  className="justify-between"
                  onClick={() => p.toggleChip(code)}
                >
                  <span>{chipLabel(code)}</span>
                  <span className="text-xs opacity-80">{status}</span>
                </Button>
              );
            })}
            <p className="text-xs text-muted-foreground mt-2">
              Half-seasons: GW1–19 and GW20–38. GW1: only BB + TC. WC/FH from GW2.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Summary */}
      <Dialog open={summaryOpen} onOpenChange={setSummaryOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Season Summary</DialogTitle>
          </DialogHeader>
          <ScrollArea className="flex-1 max-h-[65vh]">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-muted-foreground border-b">
                  <th className="py-1 pr-2">GW</th>
                  <th className="py-1 pr-2">Chip</th>
                  <th className="py-1 pr-2">In</th>
                  <th className="py-1 pr-2">Hits</th>
                  <th className="py-1 pr-2">Bank</th>
                  <th className="py-1">Transfers</th>
                </tr>
              </thead>
              <tbody>
                {summaryRows.map((r) => (
                  <tr key={r.gw} className="border-b border-border/50 align-top">
                    <td className="py-1.5 pr-2 font-semibold">{r.gw}</td>
                    <td className="py-1.5 pr-2">{r.chip ? CHIP_KEYS[r.chip as keyof typeof CHIP_KEYS] || r.chip : '—'}</td>
                    <td className="py-1.5 pr-2">{r.used}</td>
                    <td className="py-1.5 pr-2">{r.hits || '—'}</td>
                    <td className="py-1.5 pr-2">{displayMoney(r.bank)}</td>
                    <td className="py-1.5">
                      {r.gw === p.minGw
                        ? '—'
                        : r.transfers.map(([o, i]) => `${nameOf(o)}→${nameOf(i)}`).join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* xDangers */}
      <XDangersModal
        planner={p}
        fixtureOpts={fixtureOpts}
        open={dangersOpen}
        onClose={() => setDangersOpen(false)}
        onOpenPlayerInfo={(pid) => {
          setDangersOpen(false);
          setInfoPid(pid);
        }}
      />

      {/* Season ticker (inline at bottom — Ticker button scrolls here) */}
      <section
        id="planner-season-ticker"
        className="rounded-xl border bg-card scroll-mt-20 space-y-2 p-3 sm:p-4"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm sm:text-base font-bold">
            {t('planner.seasonTicker')}
            {tickerGws.length > 0 ? ` · GW ${tickerGws[0]}–${tickerGws[tickerGws.length - 1]}` : ''}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border px-1 py-0.5">
              <span className="px-1.5 text-[10px] font-bold uppercase text-muted-foreground whitespace-nowrap">
                {t('planner.gameweeks')}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                disabled={tickerLookahead <= 1}
                onClick={() => setTickerLookahead((n) => Math.max(1, n - 1))}
                aria-label="Fewer gameweeks"
              >
                −
              </Button>
              <span className="min-w-[1.5rem] text-center text-sm font-extrabold tabular-nums">
                {tickerLookahead}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                disabled={tickerLookahead >= 38 || gw + tickerLookahead > 38}
                onClick={() => setTickerLookahead((n) => Math.min(38, n + 1))}
                aria-label="More gameweeks"
              >
                +
              </Button>
            </div>
            {p.projectedFixturesDiffer && (
              <Button
                size="sm"
                variant="outline"
                className="h-8"
                onClick={() => p.setProjectedFixturesAndRefetch(!p.useProjectedFixtures)}
              >
                {p.useProjectedFixtures ? t('planner.projected') : t('planner.confirmed')}
              </Button>
            )}
            <Button size="sm" variant="outline" className="h-8" onClick={startFdrEditor}>
              {t('planner.editFdr')}
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto overscroll-contain border rounded-lg">
          <table className="text-[10px] border-collapse min-w-max w-full">
            <thead>
              <tr>
                <th className="sticky left-0 z-20 bg-card p-1 text-left">Club</th>
                <th className="bg-card p-1 text-left min-w-[92px]">Mine</th>
                <th className="bg-card p-1 text-center min-w-[52px]">Score</th>
                {tickerGws.map((g) => (
                  <th key={g} className="bg-card p-1 text-center min-w-[48px]">
                    {g}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tickerTeams.map((team) => {
                const perGw = ((p.fdr as Record<string, unknown[][]>)[team] || []) as unknown[][];
                return (
                  <tr key={team} className="border-t border-border/40">
                    <td className="sticky left-0 z-10 bg-card p-1 font-semibold whitespace-nowrap">{team}</td>
                    <td className="p-1 text-[9px] min-w-[92px] max-w-[92px]">
                      <span className="line-clamp-2">
                        {(tickerMineByTeam[team] || []).join(', ') || '—'}
                      </span>
                    </td>
                    <td className="p-1 text-center font-bold tabular-nums min-w-[52px]">
                      {tickerScoreForTeam(team) ?? '—'}
                    </td>
                    {tickerGws.map((g) => {
                      const cells = (perGw[g - 1] || []) as unknown[];
                      if (!cells.length) {
                        return (
                          <td key={g} className="p-0.5 text-center bg-muted/40 text-muted-foreground">
                            —
                          </td>
                        );
                      }
                      return (
                        <td key={g} className="p-0.5">
                          <div className="flex flex-col gap-0.5">
                            {cells.map((entry, idx) => {
                              const label = Array.isArray(entry) ? String(entry[0]) : String(entry);
                              const c = getColor(label);
                              return (
                                <div
                                  key={idx}
                                  className="rounded px-0.5 text-center font-medium truncate max-w-[56px]"
                                  style={{ background: c.color, color: c.text }}
                                  title={label}
                                >
                                  {tinyFixture(label)}
                                  <span className="block text-[8px] font-black">{c.d}</span>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* FDR editor */}
      <Dialog
        open={fdrEditorOpen}
        onOpenChange={(o) => {
          if (!o) {
            p.setFdrLiveDraft(null);
            setFdrEditorOpen(false);
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col overflow-hidden gap-3">
          <DialogHeader className="shrink-0">
            <DialogTitle>Edit FDR</DialogTitle>
          </DialogHeader>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1">
            <div className="space-y-1">
              {Object.keys(fdrEditorDraft)
                .sort()
                .map((label) => (
                  <button
                    key={label}
                    type="button"
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-accent/40 text-sm"
                    onClick={() => {
                      const cur = fdrEditorDraft[label] || 3;
                      const next = cur >= 5 ? 1 : cur + 1;
                      const draft = { ...fdrEditorDraft, [label]: next };
                      setFdrEditorDraft(draft);
                      p.setFdrLiveDraft(draft);
                    }}
                  >
                    <span className="truncate">{label}</span>
                    <span
                      className="px-2 py-0.5 rounded text-xs font-bold"
                      style={{
                        background: getColor(label).color,
                        color: getColor(label).text,
                      }}
                    >
                      {fdrEditorDraft[label]}
                    </span>
                  </button>
                ))}
            </div>
          </div>
          <div className="flex gap-2 shrink-0 pt-1">
            <Button
              variant="outline"
              onClick={() => {
                p.persistFdrOverrides({});
                p.setFdrLiveDraft(null);
                setFdrEditorOpen(false);
              }}
            >
              Reset
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                p.persistFdrOverrides(fdrEditorDraft);
                p.persistUseCustomFdr(true);
                p.setFdrLiveDraft(null);
                setFdrEditorOpen(false);
              }}
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Plans */}
      <Dialog open={plansOpen} onOpenChange={setPlansOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Plans ({p.plans.length}/{p.maxPlans === 9999 ? '∞' : p.maxPlans})
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {p.plans.map((plan) => (
              <div
                key={plan.id}
                className={cn(
                  'flex items-center gap-2 rounded-lg border p-2',
                  plan.id === p.activePlanId && 'border-primary bg-primary/5'
                )}
              >
                <button
                  type="button"
                  className="flex-1 text-left text-sm font-medium"
                  onClick={() => {
                    p.switchToPlan(plan.id);
                    setPlansOpen(false);
                  }}
                >
                  {plan.name}
                </button>
                {plan.id !== 'main' && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={() => {
                      if (confirm(`Delete plan "${plan.name}"?`)) p.deletePlan(plan.id);
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))}
            <div className="flex gap-2 pt-2">
              <Input
                placeholder="New plan name"
                value={newPlanName}
                onChange={(e) => setNewPlanName(e.target.value)}
              />
              <Button
                disabled={p.plans.length >= p.maxPlans}
                onClick={() => {
                  const created = p.createPlan(newPlanName.trim() || `Plan ${p.plans.length + 1}`);
                  if (created) {
                    setNewPlanName('');
                    p.switchToPlan(created.id);
                  } else {
                    alert('Plan limit reached. Upgrade to Pro for more plans.');
                  }
                }}
              >
                Add
              </Button>
            </div>
            {p.plans.length >= 2 && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setCompareOpen(true);
                }}
              >
                Compare Plans
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ComparePlansModal
        planner={p}
        managerId={managerId}
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        fixtureOpts={fixtureOpts}
      />

      {/* All-players stats */}
      <AllPlayersStatsModal
        planner={p}
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        onOpenPlayerInfo={setInfoPid}
      />

      <PlayerStatsDialog
        planner={p}
        pid={infoPid}
        onClose={() => setInfoPid(null)}
        onCompare={(pid) => openPlayerCompare(pid)}
      />

      <PlayerCompareModal
        planner={p}
        fixtureOpts={fixtureOpts}
        getDifficulty={(label) => getColor(label).d}
        open={playerCompareOpen}
        initialA={comparePlayerA}
        initialB={comparePlayerB}
        onClose={() => setPlayerCompareOpen(false)}
      />

      {/* Settings */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <label className="flex items-center justify-between text-sm">
              <span>Mini fixtures</span>
              <Switch checked={p.showMinis} onCheckedChange={p.toggleShowMinis} />
            </label>
            <div className="space-y-2">
              <label className="flex items-center justify-between text-sm">
                <span>Predicted EO %</span>
                <Switch checked={p.showPredictedEo} onCheckedChange={p.toggleShowPredictedEo} />
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-center h-8 gap-1.5 text-xs"
                onClick={() => setEoHelpOpen(true)}
              >
                {t('planner.whatIsEo')}
              </Button>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>Zoom</span>
              <div className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => p.setZoom((z) => z * 0.95)}>
                  −
                </Button>
                <span className="w-12 text-center tabular-nums">{Math.round(p.zoom * 100)}%</span>
                <Button size="sm" variant="outline" onClick={() => p.setZoom((z) => z * 1.05)}>
                  +
                </Button>
              </div>
            </div>
            <Button variant="outline" className="w-full" onClick={() => p.refresh()}>
              Force refresh snapshot
            </Button>
            <Button variant="outline" className="w-full" onClick={() => p.undoLast()} disabled={!p.canUndo}>
              Undo last action
            </Button>
            <Button
              variant="destructive"
              className="w-full"
              onClick={() => {
                if (confirm(t('planner.resetConfirm').replace('{{gw}}', String(gw)))) {
                  p.resetFromCurrentGW();
                  setSettingsOpen(false);
                }
              }}
            >
              {t('planner.reset')} — GW {gw}+
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* GW picker */}
      <Dialog open={gwPickerOpen} onOpenChange={setGwPickerOpen}>
        <DialogContent className="sm:max-w-xs">
          <DialogHeader>
            <DialogTitle>Jump to GW</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 38 - p.minGw + 1 }, (_, i) => p.minGw + i).map((g) => (
              <Button
                key={g}
                size="sm"
                variant={g === gw ? 'default' : 'outline'}
                onClick={() => {
                  p.setGw(g);
                  setGwPickerOpen(false);
                }}
              >
                {g}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Bank editor */}
      <Dialog open={bankEditOpen} onOpenChange={setBankEditOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Bank override — GW {gw}</DialogTitle>
          </DialogHeader>
          <div className="text-center font-display text-2xl font-bold mb-3">
            {displayMoney(bankDraft)}
          </div>
          <div className="flex justify-center gap-2 mb-4">
            <Button variant="outline" size="sm" onClick={() => setBankDraft((v) => v - 10)}>
              −1.0
            </Button>
            <Button variant="outline" size="sm" onClick={() => setBankDraft((v) => v - 1)}>
              −0.1
            </Button>
            <Button variant="outline" size="sm" onClick={() => setBankDraft((v) => v + 1)}>
              +0.1
            </Button>
            <Button variant="outline" size="sm" onClick={() => setBankDraft((v) => v + 10)}>
              +1.0
            </Button>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                p.setBankOverride(gw, null);
                setBankEditOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                p.setBankOverride(gw, bankDraft);
                setBankEditOpen(false);
              }}
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sell override */}
      <Dialog open={sellEditOpen} onOpenChange={setSellEditOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              Sell price {sellPid != null ? nameOf(sellPid) : ''}
            </DialogTitle>
          </DialogHeader>
          <div className="text-center font-display text-2xl font-bold mb-3">
            {displayMoney(sellDraft)}
          </div>
          <div className="flex justify-center gap-2 mb-4">
            <Button variant="outline" size="sm" onClick={() => setSellDraft((v) => Math.max(0, v - 1))}>
              −0.1
            </Button>
            <Button variant="outline" size="sm" onClick={() => setSellDraft((v) => v + 1)}>
              +0.1
            </Button>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                if (sellPid != null) p.setSellOverride(sellPid, null);
                setSellEditOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                if (sellPid != null) p.setSellOverride(sellPid, sellDraft);
                setSellEditOpen(false);
              }}
            >
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
