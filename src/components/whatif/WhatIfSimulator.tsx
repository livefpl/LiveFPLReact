/**
 * What-If Simulator - port of mobile whatif.js
 * Add fake goals/assists/cards/bonus to see how your rank would change
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFPLContext } from '@/contexts/FPLDataContext';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  buildCounterRanker,
  fetchCounter,
  effectiveEOMult,
  clampSafeEOMult,
  saturateNetDelta,
  csPoints,
  goalPoints,
  gcPenalty,
  minutesPts,
  TYPE_LABEL,
} from '@/services/whatif-service';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import { Info, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

type FakeBundle = {
  goals: Map<number, number>;
  goalAssists: Map<number, number>;
  assists: Map<number, number>;
  yc: Map<number, number>;
  rc: Map<number, number>;
  bonus: Map<number, number>;
  defcon: Map<number, number>;
};

interface WhatIfPlayer {
  id: number;
  name: string;
  type: number;
  side: 'H' | 'A';
  basePts: number;
  exp: Record<string, { times: number; pts: number }>;
  eo: number;
  myMul: number;
  baseGoals: number;
  baseAssists: number;
  baseYC: number;
  baseRC: number;
  baseBonusPts: number;
  baseGCPts: number;
  baseCSPts: number;
  baseMinPts: number;
  baseDefcon: number;
}

function emptyFake(): FakeBundle {
  return {
    goals: new Map(),
    goalAssists: new Map(),
    assists: new Map(),
    yc: new Map(),
    rc: new Map(),
    bonus: new Map(),
    defcon: new Map(),
  };
}

function parseExp(explained: unknown[]): Record<string, { times: number; pts: number }> {
  const exp: Record<string, { times: number; pts: number }> = {};
  (explained || []).forEach((t: unknown) => {
    if (!Array.isArray(t) || t.length < 3) return;
    exp[String(t[0])] = { times: Number(t[1]) || 0, pts: Number(t[2]) || 0 };
  });
  return exp;
}

function pushRows(
  rows: unknown[][],
  side: 'H' | 'A',
  eoMap: Map<number, number>,
  myExposure: Record<number, number>,
  players: Record<string, string>,
  types: Record<string, number>
): WhatIfPlayer[] {
  const list: WhatIfPlayer[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const name = row[0];
    const pts = row[3];
    const explained = row[4];
    const elementId = row[5];
    const shortName = row[6];
    const type = row[7];
    const id = Number(elementId) ?? null;
    if (!id) continue;
    const exp = parseExp(Array.isArray(explained) ? explained : []);
    const mins = Number(exp?.minutes?.times ?? 0);
    const defconPts = Number(exp?.defensive_contribution?.pts ?? 0);
    list.push({
      id,
      name: (shortName || name || players[String(id)] || String(id)) as string,
      type: Number(type) || types[String(id)] || 0,
      side,
      basePts: Number(pts) || 0,
      exp,
      eo: eoMap.get(id) ?? 0,
      myMul: myExposure[id] ?? 0,
      baseGoals: Number(exp?.goals_scored?.times ?? 0),
      baseAssists: Number(exp?.assists?.times ?? 0),
      baseYC: Number(exp?.yellow_cards?.times ?? 0),
      baseRC: Number(exp?.red_cards?.times ?? 0),
      baseBonusPts: Number(exp?.bonus?.pts ?? 0),
      baseGCPts: Number(exp?.goals_conceded?.pts ?? 0),
      baseCSPts: Number(exp?.clean_sheets?.pts ?? 0),
      baseMinPts: minutesPts(mins),
      baseDefcon: Math.round((defconPts || 0) / 2),
    });
  }
  return list;
}

function getPlayersForGame(
  g: unknown[],
  eoMap: Map<number, number>,
  myExposure: Record<number, number>,
  players: Record<string, string>,
  types: Record<string, number>
): WhatIfPlayer[] {
  const rowsH = (Array.isArray(g[12]) ? g[12] : []) as unknown[][];
  const rowsA = (Array.isArray(g[13]) ? g[13] : []) as unknown[][];
  return [
    ...pushRows(rowsH, 'H', eoMap, myExposure, players, types),
    ...pushRows(rowsA, 'A', eoMap, myExposure, players, types),
  ];
}

export function WhatIfSimulator() {
  const { t } = useLanguage();
  const { rawGames, flaskDCT, staticData } = useFPLContext();
  const games = rawGames as unknown[][];

  const [perGame, setPerGame] = useState<Map<number, { fake: FakeBundle; force90: boolean }>>(new Map());
  const [gIdx, setGIdx] = useState(0);
  const [fake, setFake] = useState<FakeBundle>(emptyFake);
  const [force90, setForce90] = useState(false);
  const [overrideMul, setOverrideMul] = useState<Map<number, number>>(new Map());
  const [ranker, setRanker] = useState<ReturnType<typeof buildCounterRanker> | null>(null);
  const [anchorTotal, setAnchorTotal] = useState<number | null>(null);
  const [pointShift, setPointShift] = useState(0);
  const [tieFrac, setTieFrac] = useState(0.5);
  const [totalManagers, setTotalManagers] = useState(12_000_000);
  const [liveRank, setLiveRank] = useState<number | null>(null);
  const [oldRank, setOldRank] = useState<number | null>(null);
  const [quickKind, setQuickKind] = useState<'goals' | 'assists' | 'yc' | 'rc' | 'bonus' | 'defcon' | 'remove-goals' | 'remove-assists' | 'remove-yc' | 'remove-rc' | 'remove-bonus' | 'remove-defcon' | null>(null);
  const [selScorer, setSelScorer] = useState<number | null>(null);
  const [selAssister, setSelAssister] = useState<number | null>(null);
  const [selPid, setSelPid] = useState<number | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const [transferHit, setTransferHit] = useState<number>(0);
  const [hitModalOpen, setHitModalOpen] = useState(false);
  const [addEventExpanded, setAddEventExpanded] = useState(false);

  const gw = flaskDCT?.curgw ?? 1;
  const playersMap = staticData?.players ?? {};
  const typesMap = staticData?.types ?? {};
  const localEO = staticData?.local ?? {};

  // Build eoMap: pid -> percentage (0-300). Same scale as threats/differentials: localEO is 0-3 (0.45=45%, 1.5=150%).
  const eoMap = useMemo(() => {
    const m = new Map<number, number>();
    for (const [k, v] of Object.entries(localEO)) {
      const pct = (typeof v === 'number' ? v : 0) * 100;
      m.set(Number(k), pct);
    }
    return m;
  }, [localEO]);

  // Build myExposure: pid -> 0|1|2|3 from dct.eo, benchzz, captain
  // eo has 11 starters + captain (last); benchzz has bench players (not in eo)
  const myExposure = useMemo((): Record<number, number> => {
    const dct = flaskDCT;
    if (!dct?.eo?.length) return {};
    const eo = dct.eo as number[];
    const benchzz = (dct.benchzz ?? []) as number[];
    const benchSet = new Set(benchzz);
    const captainId = eo[eo.length - 1];
    const isTC = dct.chip === '3xc';
    const result: Record<number, number> = {};
    const seen = new Set<number>();
    for (let i = 0; i < eo.length - 1; i++) {
      const pid = eo[i];
      if (seen.has(pid)) continue;
      seen.add(pid);
      if (benchSet.has(pid)) {
        result[pid] = 0;
      } else if (pid === captainId) {
        result[pid] = isTC ? 3 : 2;
      } else {
        result[pid] = 1;
      }
    }
    for (const pid of benchzz) {
      if (!(pid in result)) result[pid] = 0;
    }
    if (captainId && !(captainId in result)) result[captainId] = isTC ? 3 : 2;
    return result;
  }, [flaskDCT]);

  const getBundleFor = useCallback(
    (idx: number) => perGame.get(idx) ?? { fake: emptyFake(), force90: false },
    [perGame]
  );

  useEffect(() => {
    setPerGame((prev) => {
      const m = new Map(prev);
      m.set(gIdx, { fake, force90 });
      return m;
    });
  }, [gIdx, fake, force90]);

  // Load ranker + anchor
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const counter = flaskDCT?.counter ?? (await fetchCounter(gw));
      if (cancelled || !counter || Object.keys(counter).length === 0) return;
      const rk = buildCounterRanker(counter as Record<string, number>);
      setRanker(() => rk);
      setTotalManagers(rk.N);

      const totalPts = flaskDCT?.scores?.[3] ?? flaskDCT?.new_sim ?? 0;
      const rank = flaskDCT?.new_sim ?? flaskDCT?.rank_box ?? flaskDCT?.new;
      const old = flaskDCT?.old;
      if (Number.isFinite(rank)) setLiveRank(Number(rank));
      if (Number.isFinite(old)) setOldRank(Number(old));
      if (Number.isFinite(totalPts)) setAnchorTotal(Number(totalPts));

      if (rk && Number.isFinite(rank) && Number.isFinite(totalPts)) {
        let iStar = 0;
        for (let i = 0; i < rk.totals.length; i++) {
          const start = 1 + (rk.greater[i] ?? 0);
          const end = start + (rk.counts[i] ?? 0) - 1;
          if (rank >= start && rank <= end) {
            iStar = i;
            break;
          }
        }
        const Tstar = rk.totals[iStar];
        const start = 1 + (rk.greater[iStar] ?? 0);
        const tie = rk.counts[iStar] ?? 1;
        setPointShift(totalPts - Tstar);
        const x = Math.max(0, Math.min(tie - 1, rank - start));
        setTieFrac(Math.min(0.999999, Math.max(0, (x + 1e-6) / tie)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [gw, flaskDCT]);

  const game = games[gIdx] as unknown[] | undefined;
  const tableH = (Array.isArray(game?.[12]) ? game[12] : []) as unknown[][];
  const tableA = (Array.isArray(game?.[13]) ? game[13] : []) as unknown[][];
  const homeName = String(game?.[0] ?? t('whatif.home'));
  const awayName = String(game?.[1] ?? t('whatif.away'));
  const baseScoreH = Number(game?.[2] ?? 0);
  const baseScoreA = Number(game?.[3] ?? 0);
  const status = String(game?.[4] ?? '');
  const isEnded = /end|full|ft|finish|final|result|full[-\s]?time/i.test(status);
  const isLive = /live/i.test(status);
  const isYet =
    /yet|kick|tbd|scheduled|not/i.test(status) ||
    (!isEnded && !tableH.length && !tableA.length && baseScoreH + baseScoreA === 0);

  const effectiveExposure = useMemo(() => {
    const base = { ...myExposure };
    for (const [k, v] of overrideMul) base[k] = v;
    return base;
  }, [myExposure, overrideMul]);

  const players = useMemo(
    () =>
      getPlayersForGame(game ?? [], eoMap, effectiveExposure, playersMap, typesMap),
    [game, eoMap, effectiveExposure, playersMap, typesMap]
  );

  const getMulFor = useCallback(
    (pid: number) => overrideMul.get(pid) ?? myExposure[pid] ?? 0,
    [overrideMul, myExposure]
  );

  const hasEdits = useMemo(
    () =>
      fake.goals.size > 0 ||
      fake.goalAssists.size > 0 ||
      fake.assists.size > 0 ||
      fake.yc.size > 0 ||
      fake.rc.size > 0 ||
      fake.bonus.size > 0 ||
      fake.defcon.size > 0,
    [fake]
  );

  const give90 = !isEnded && (isYet || isLive) && (force90 || hasEdits);

  const scoreDelta = useMemo(() => {
    let dH = 0,
      dA = 0;
    for (const [pid, d] of fake.goals) {
      const p = players.find((x) => x.id === pid);
      if (!p) continue;
      if (p.side === 'H') dH += d;
      else dA += d;
    }
    return { dH, dA };
  }, [fake.goals, players]);

  const simScoreH = baseScoreH + scoreDelta.dH;
  const simScoreA = baseScoreA + scoreDelta.dA;
  const teamConceded = { H: simScoreA, A: simScoreH };
  const teamCS = { H: simScoreA === 0, A: simScoreH === 0 };
  const allowDef = give90 || scoreDelta.dH !== 0 || scoreDelta.dA !== 0;

  const playerDeltaMap = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of players) {
      const minNew = give90 ? 2 : p.baseMinPts;
      const deltaMin = minNew - p.baseMinPts;
      const dGoals = fake.goals.get(p.id) ?? 0;
      const dAssists = (fake.assists.get(p.id) ?? 0) + (fake.goalAssists.get(p.id) ?? 0);
      const dYC = fake.yc.get(p.id) ?? 0;
      const dRC = fake.rc.get(p.id) ?? 0;
      const dBonus = fake.bonus.get(p.id) ?? 0;
      const dDefU = fake.defcon.get(p.id) ?? 0;
      const deltaDirect =
        dGoals * goalPoints(p.type) +
        dAssists * 3 +
        dYC * -1 +
        dRC * -3 +
        dBonus * 1 +
        dDefU * 2;
      const defEligible = give90 || p.baseMinPts >= 2;
      const deltaCS =
        allowDef && defEligible
          ? (teamCS[p.side] ? csPoints(p.type) : 0) - p.baseCSPts
          : 0;
      const deltaGC =
        allowDef && defEligible
          ? gcPenalty(teamConceded[p.side], p.type) - p.baseGCPts
          : 0;
      const delta = deltaDirect + deltaMin + deltaCS + deltaGC;
      if (delta !== 0) m.set(p.id, delta);
    }
    return m;
  }, [players, fake, give90, allowDef, teamCS, teamConceded]);

  const baseGoalsByPid = useMemo(() => {
    const m = new Map<number, number>();
    players.forEach((p) => { if (p.baseGoals > 0) m.set(p.id, p.baseGoals); });
    return m;
  }, [players]);
  const baseAssistsByPid = useMemo(() => {
    const m = new Map<number, number>();
    players.forEach((p) => { if (p.baseAssists > 0) m.set(p.id, p.baseAssists); });
    return m;
  }, [players]);
  const baseYCByPid = useMemo(() => {
    const m = new Map<number, number>();
    players.forEach((p) => { if (p.baseYC > 0) m.set(p.id, p.baseYC); });
    return m;
  }, [players]);
  const baseRCByPid = useMemo(() => {
    const m = new Map<number, number>();
    players.forEach((p) => { if (p.baseRC > 0) m.set(p.id, p.baseRC); });
    return m;
  }, [players]);
  const baseBonusByPid = useMemo(() => {
    const m = new Map<number, number>();
    players.forEach((p) => { if (p.baseBonusPts > 0) m.set(p.id, p.baseBonusPts); });
    return m;
  }, [players]);
  const baseDefconByPid = useMemo(() => {
    const m = new Map<number, number>();
    players.forEach((p) => { if (p.baseDefcon > 0) m.set(p.id, p.baseDefcon); });
    return m;
  }, [players]);

  const clampDelta = useCallback((cur: number, change: number, base: number) => {
    const next = cur + change;
    const min = -Math.max(0, base);
    return Math.max(min, next);
  }, []);

  const changeKind = useCallback(
    (sign: 1 | -1, kind: 'goals' | 'assists' | 'yc' | 'rc' | 'bonus' | 'defcon', pid: number) => {
      const baseMap =
        kind === 'goals' ? baseGoalsByPid :
        kind === 'assists' ? baseAssistsByPid :
        kind === 'yc' ? baseYCByPid :
        kind === 'rc' ? baseRCByPid :
        kind === 'bonus' ? baseBonusByPid :
        baseDefconByPid;
      const base = baseMap.get(pid) ?? 0;
      setFake((prev) => {
        const d = {
          goals: new Map(prev.goals),
          goalAssists: new Map(prev.goalAssists),
          assists: new Map(prev.assists),
          yc: new Map(prev.yc),
          rc: new Map(prev.rc),
          bonus: new Map(prev.bonus),
          defcon: new Map(prev.defcon),
        };
        if (kind === 'assists') {
          const posGA = d.goalAssists.get(pid) ?? 0;
          if (sign < 0 && posGA > 0) {
            const nxt = posGA - 1;
            if (nxt <= 0) d.goalAssists.delete(pid);
            else d.goalAssists.set(pid, nxt);
            return d;
          }
          const curA = d.assists.get(pid) ?? 0;
          const nxt = clampDelta(curA, sign, base);
          if (nxt === 0) d.assists.delete(pid);
          else d.assists.set(pid, nxt);
          return d;
        }
        const map = d[kind];
        const cur = map.get(pid) ?? 0;
        const nxt = clampDelta(cur, sign, base);
        if (nxt === 0) map.delete(pid);
        else map.set(pid, nxt);
        return d;
      });
    },
    [baseGoalsByPid, baseAssistsByPid, baseYCByPid, baseRCByPid, baseBonusByPid, baseDefconByPid, clampDelta]
  );

  const bundleHasEdits = useCallback((bundle: { fake: FakeBundle; force90: boolean }) => {
    const f = bundle.fake;
    return (
      f.goals.size > 0 || f.goalAssists.size > 0 || f.assists.size > 0 ||
      f.yc.size > 0 || f.rc.size > 0 || f.bonus.size > 0 || f.defcon.size > 0 ||
      bundle.force90
    );
  }, []);

  // Aggregate across ALL edited games (per-game persistence)
  const simAggAll = useMemo(() => {
    let myDelta = 0,
      fieldDelta = 0;
    const posSoFar = new Map<number, number>();
    const mergedAssists = (f: FakeBundle) => {
      const m = new Map(f.assists);
      for (const [k, v] of f.goalAssists) m.set(k, (m.get(k) ?? 0) + v);
      return m;
    };
    for (let i = 0; i < games.length; i++) {
      const g = games[i] as unknown[];
      if (!g) continue;
      const bundle = getBundleFor(i);
      if (!bundleHasEdits(bundle)) continue;
      const f = bundle.fake;
      const baseH = Number(g[2] ?? 0);
      const baseA = Number(g[3] ?? 0);
      const list = getPlayersForGame(g, eoMap, effectiveExposure, playersMap, typesMap);
      const byId = new Map(list.map((p) => [p.id, p]));
      let dH = 0,
        dA = 0;
      for (const [pid, d] of f.goals) {
        const p = byId.get(pid);
        if (p) p.side === 'H' ? (dH += d) : (dA += d);
      }
      const simH = baseH + dH;
      const simA = baseA + dA;
      const status = String(g[4] ?? '');
      const isEndedG = /end|full|ft|finish|final|result|full[-\s]?time/i.test(status);
      const isLiveG = /live/i.test(status);
      const isYetG =
        /yet|kick|tbd|scheduled|not/i.test(status) ||
        (!isEndedG && !(Array.isArray(g[12])?.length || Array.isArray(g[13])?.length) && baseH + baseA === 0);
      const anyEdits =
        f.goals.size > 0 || f.goalAssists.size > 0 || f.assists.size > 0 ||
        f.yc.size > 0 || f.rc.size > 0 || f.bonus.size > 0 || f.defcon.size > 0 || bundle.force90;
      const give90G = !isEndedG && (isYetG || isLiveG) && (bundle.force90 || anyEdits);
      const allowDefG = give90G || dH !== 0 || dA !== 0;
      const teamConceded = { H: simA, A: simH };
      const teamCS = { H: simA === 0, A: simH === 0 };
      const merged = mergedAssists(f);
      for (const p of list) {
        const minNew = give90G ? 2 : p.baseMinPts;
        const deltaMin = minNew - p.baseMinPts;
        const dGoals = f.goals.get(p.id) ?? 0;
        const dAssists = merged.get(p.id) ?? 0;
        const dYC = f.yc.get(p.id) ?? 0;
        const dRC = f.rc.get(p.id) ?? 0;
        const dBonus = f.bonus.get(p.id) ?? 0;
        const dDefU = f.defcon.get(p.id) ?? 0;
        const deltaDirect =
          dGoals * goalPoints(p.type) +
          dAssists * 3 +
          dYC * -1 +
          dRC * -3 +
          dBonus * 1 +
          dDefU * 2;
        const defEligible = give90G || p.baseMinPts >= 2;
        const deltaCS =
          allowDefG && defEligible
            ? (teamCS[p.side] ? csPoints(p.type) : 0) - p.baseCSPts
            : 0;
        const deltaGC =
          allowDefG && defEligible
            ? gcPenalty(teamConceded[p.side], p.type) - p.baseGCPts
            : 0;
        const delta = deltaDirect + deltaMin + deltaCS + deltaGC;
        if (!delta) continue;
        const myMul = getMulFor(p.id);
        const posPtsSoFar = posSoFar.get(p.id) ?? 0;
        let eoEff = effectiveEOMult(p.eo, posPtsSoFar, delta);
        eoEff = clampSafeEOMult(eoEff, delta, posPtsSoFar, myMul);
        myDelta += myMul * delta;
        fieldDelta += eoEff * delta;
        const posAdd =
          Math.max(0, dGoals) * goalPoints(p.type) +
          Math.max(0, dAssists) * 3 +
          Math.max(0, dBonus) +
          Math.max(0, dDefU) * 2;
        if (posAdd > 0) posSoFar.set(p.id, posPtsSoFar + posAdd);
      }
    }
    return { myDelta, fieldDelta, net: myDelta - fieldDelta };
  }, [games, getBundleFor, bundleHasEdits, eoMap, effectiveExposure, playersMap, typesMap, getMulFor]);

  const gwBasePtsByPid = useMemo(() => {
    const m = new Map<number, number>();
    for (const g of games as unknown[][]) {
      const tables = [(g?.[12] ?? []), (g?.[13] ?? [])] as unknown[][][];
      for (const rows of tables) {
        for (const row of rows) {
          if (!Array.isArray(row) || row.length < 6) continue;
          const id = Number(row[5]) ?? Number(row[6]) ?? null;
          const pts = Number(row[3]) ?? 0;
          if (!id) continue;
          m.set(id, (m.get(id) ?? 0) + pts);
        }
      }
    }
    return m;
  }, [games]);

  const allPlayers = useMemo(() => {
    return Object.keys(effectiveExposure).map((k) => ({
      id: Number(k),
      type: typesMap[String(k)] ?? 0,
    }));
  }, [effectiveExposure, typesMap]);

  const tweakBaseDelta = useMemo(() => {
    let sum = 0;
    for (const p of allPlayers) {
      const origMul = myExposure[p.id] ?? 0;
      const newMul = overrideMul.get(p.id) ?? origMul;
      if (newMul !== origMul) {
        const basePtsGW = gwBasePtsByPid.get(p.id) ?? 0;
        sum += (newMul - origMul) * basePtsGW;
      }
    }
    return sum;
  }, [allPlayers, myExposure, overrideMul, gwBasePtsByPid]);

  const simAgg = {
    ...simAggAll,
    myDelta: simAggAll.myDelta + tweakBaseDelta + transferHit,
    net: simAggAll.net + tweakBaseDelta + transferHit,
  };

  const estimateRank = useCallback(
    (netDeltaPts: number) => {
      if (!ranker || anchorTotal == null) return null;
      const t = anchorTotal + (netDeltaPts || 0) - (pointShift || 0);
      const isInt = Math.abs(t - Math.round(t)) < 1e-6;
      const r = isInt
        ? ranker.rankAtFrac(Math.round(t), tieFrac)
        : ranker.rankAtSmooth(t, tieFrac);
      return Math.min(totalManagers, Math.max(1, r));
    },
    [ranker, anchorTotal, pointShift, tieFrac, totalManagers]
  );

  const netTotalDelta = simAgg.net;
  const netSaturated = saturateNetDelta(netTotalDelta);
  const estRank = estimateRank(netSaturated);

  const hasScenario = useMemo(() => {
    if (transferHit !== 0) return true;
    if (overrideMul.size > 0) return true;
    for (let i = 0; i < games.length; i++) {
      if (bundleHasEdits(getBundleFor(i))) return true;
    }
    return false;
  }, [games, overrideMul, getBundleFor, bundleHasEdits, transferHit]);

  // {t('whatif.whoChanged')}: players whose points changed in any edited game (for accuracy verification)
  const changedPlayers = useMemo(() => {
    const out: { id: number; name: string; eo: number; real: number; fake: number; delta: number; type: number; side: string; gIdx: number; myGain: number; fieldGain: number }[] = [];
    const mergedAssists = (f: FakeBundle) => {
      const m = new Map(f.assists);
      for (const [k, v] of f.goalAssists) m.set(k, (m.get(k) ?? 0) + v);
      return m;
    };
    for (let i = 0; i < games.length; i++) {
      const g = games[i] as unknown[];
      if (!g) continue;
      const bundle = getBundleFor(i);
      if (!bundleHasEdits(bundle)) continue;
      const f = bundle.fake;
      const baseH = Number(g[2] ?? 0);
      const baseA = Number(g[3] ?? 0);
      const list = getPlayersForGame(g, eoMap, effectiveExposure, playersMap, typesMap);
      const byId = new Map(list.map((p) => [p.id, p]));
      let dH = 0,
        dA = 0;
      for (const [pid, d] of f.goals) {
        const p = byId.get(pid);
        if (p) p.side === 'H' ? (dH += d) : (dA += d);
      }
      const simH = baseH + dH;
      const simA = baseA + dA;
      const status = String(g[4] ?? '');
      const isEndedG = /end|full|ft|finish|final|result|full[-\s]?time/i.test(status);
      const isLiveG = /live/i.test(status);
      const isYetG =
        /yet|kick|tbd|scheduled|not/i.test(status) ||
        (!isEndedG && !(Array.isArray(g[12])?.length || Array.isArray(g[13])?.length) && baseH + baseA === 0);
      const anyEdits =
        f.goals.size > 0 || f.goalAssists.size > 0 || f.assists.size > 0 ||
        f.yc.size > 0 || f.rc.size > 0 || f.bonus.size > 0 || f.defcon.size > 0 || bundle.force90;
      const give90G = !isEndedG && (isYetG || isLiveG) && (bundle.force90 || anyEdits);
      const allowDefG = give90G || dH !== 0 || dA !== 0;
      const teamConceded = { H: simA, A: simH };
      const teamCS = { H: simA === 0, A: simH === 0 };
      const merged = mergedAssists(f);
      const posSoFar = new Map<number, number>();
      for (const p of list) {
        const minNew = give90G ? 2 : p.baseMinPts;
        const deltaMin = minNew - p.baseMinPts;
        const dGoals = f.goals.get(p.id) ?? 0;
        const dAssists = merged.get(p.id) ?? 0;
        const dYC = f.yc.get(p.id) ?? 0;
        const dRC = f.rc.get(p.id) ?? 0;
        const dBonus = f.bonus.get(p.id) ?? 0;
        const dDefU = f.defcon.get(p.id) ?? 0;
        const deltaDirect =
          dGoals * goalPoints(p.type) +
          dAssists * 3 +
          dYC * -1 +
          dRC * -3 +
          dBonus * 1 +
          dDefU * 2;
        const defEligible = give90G || p.baseMinPts >= 2;
        const deltaCS =
          allowDefG && defEligible
            ? (teamCS[p.side] ? csPoints(p.type) : 0) - p.baseCSPts
            : 0;
        const deltaGC =
          allowDefG && defEligible
            ? gcPenalty(teamConceded[p.side], p.type) - p.baseGCPts
            : 0;
        const delta = deltaDirect + deltaMin + deltaCS + deltaGC;
        if (delta === 0) continue;
        const eoPct = p.eo;
        if (eoPct < 1) continue;
        const myMul = effectiveExposure[p.id] ?? 0;
        const posPtsSoFar = posSoFar.get(p.id) ?? 0;
        let eoEff = effectiveEOMult(p.eo, posPtsSoFar, delta);
        eoEff = clampSafeEOMult(eoEff, delta, posPtsSoFar, myMul);
        const myGain = myMul * delta;
        const fieldGain = eoEff * delta;
        const posAdd =
          Math.max(0, dGoals) * goalPoints(p.type) +
          Math.max(0, dAssists) * 3 +
          Math.max(0, dBonus) +
          Math.max(0, dDefU) * 2;
        if (posAdd > 0) posSoFar.set(p.id, posPtsSoFar + posAdd);
        out.push({
          id: p.id,
          name: p.name,
          eo: eoPct,
          real: p.basePts,
          fake: p.basePts + delta,
          delta,
          type: p.type,
          side: p.side,
          gIdx: i,
          myGain,
          fieldGain,
        });
      }
    }
    out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    return out;
  }, [games, getBundleFor, bundleHasEdits, eoMap, effectiveExposure, playersMap, typesMap]);

  const nameForId = useCallback(
    (pid: number) => {
      if (pid === -1) return t('whatif.none');
      const p = players.find((x) => x.id === pid);
      if (p?.name) return p.name;
      return playersMap[String(pid)] ?? String(pid);
    },
    [players, playersMap, t]
  );

  const sortForPicker = useCallback(
    (arr: WhatIfPlayer[]) => {
      const inTeam = (pid: number) => getMulFor(pid) > 0;
      return [...arr].sort((a, b) => {
        if (a?.id === -1) return -1;
        if (b?.id === -1) return 1;
        const aIn = inTeam(a.id) ? 1 : 0;
        const bIn = inTeam(b.id) ? 1 : 0;
        if (aIn !== bIn) return bIn - aIn;
        return (b.eo ?? 0) - (a.eo ?? 0);
      });
    },
    [getMulFor]
  );


  const confirmQuickAdd = useCallback(() => {
    if (quickKind === 'goals' && selScorer != null) {
      setFake((prev) => {
        const goals = new Map(prev.goals);
        goals.set(selScorer, (goals.get(selScorer) ?? 0) + 1);
        const goalAssists = new Map(prev.goalAssists);
        if (selAssister != null && selAssister !== -1) {
          goalAssists.set(selAssister, (goalAssists.get(selAssister) ?? 0) + 1);
        }
        return { ...prev, goals, goalAssists };
      });
    } else if ((quickKind === 'assists' || quickKind === 'yc' || quickKind === 'rc' || quickKind === 'bonus' || quickKind === 'defcon') && selPid != null) {
      setFake((prev) => {
        const key = quickKind === 'assists' ? 'assists' : quickKind === 'yc' ? 'yc' : quickKind === 'rc' ? 'rc' : quickKind === 'bonus' ? 'bonus' : 'defcon';
        const m = new Map(prev[key as keyof FakeBundle] as Map<number, number>);
        m.set(selPid, (m.get(selPid) ?? 0) + 1);
        return { ...prev, [key]: m };
      });
    }
    if ((isYet || isLive) && !force90) setForce90(true);
    setAddEventExpanded(true); // Show match picker / real events so user sees their addition
    setQuickKind(null);
    setSelScorer(null);
    setSelAssister(null);
    setSelPid(null);
  }, [quickKind, selScorer, selAssister, selPid, isYet, isLive, force90]);

  const [capModal, setCapModal] = useState(false);
  const [capTarget, setCapTarget] = useState<number | null>(null);
  const [swapModal, setSwapModal] = useState(false);
  const [swapA, setSwapA] = useState<number | null>(null);
  const [swapB, setSwapB] = useState<number | null>(null);

  const resetAll = useCallback(() => {
    setPerGame(new Map());
    setFake(emptyFake());
    setForce90(false);
    setOverrideMul(new Map());
    setTransferHit(0);
    setHitModalOpen(false);
    setQuickKind(null);
    setShowDiff(false);
    setCapModal(false);
    setCapTarget(null);
    setSwapModal(false);
    setSwapA(null);
    setSwapB(null);
  }, []);

  const MIN_BY_TYPE: Record<number, number> = { 1: 1, 2: 3, 3: 2, 4: 1 };
  const xiSet = useCallback(() => {
    return new Set(allPlayers.filter((p) => getMulFor(p.id) > 0).map((p) => p.id));
  }, [allPlayers, getMulFor]);
  const countsByType = useCallback(
    (setIds: Set<number>) => {
      const c: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
      allPlayers.forEach((p) => {
        if (setIds.has(p.id)) c[p.type] = (c[p.type] ?? 0) + 1;
      });
      return c;
    },
    [allPlayers]
  );
  const swapKeepsFormation = useCallback(
    (benchId: number, starterId: number) => {
      const xi = xiSet();
      if (!xi.has(starterId) || xi.has(benchId)) return false;
      xi.delete(starterId);
      xi.add(benchId);
      if (xi.size !== 11) return false;
      const c = countsByType(xi);
      if ((c[1] ?? 0) !== 1) return false;
      if ((c[2] ?? 0) < (MIN_BY_TYPE[2] ?? 0)) return false;
      if ((c[3] ?? 0) < (MIN_BY_TYPE[3] ?? 0)) return false;
      if ((c[4] ?? 0) < (MIN_BY_TYPE[4] ?? 0)) return false;
      return true;
    },
    [xiSet, countsByType]
  );

  const confirmCaptain = useCallback(() => {
    if (capTarget == null) return;
    const XI = allPlayers.filter((p) => getMulFor(p.id) > 0);
    const curCap = XI.find((p) => getMulFor(p.id) > 1);
    const capMul = Math.max(
      2,
      curCap ? getMulFor(curCap.id) : 2
    );
    const next = new Map(overrideMul);
    if (curCap) next.set(curCap.id, 1);
    next.set(capTarget, capMul);
    setOverrideMul(next);
    setCapModal(false);
    setCapTarget(null);
  }, [allPlayers, getMulFor, overrideMul, capTarget]);

  const confirmSwap = useCallback(() => {
    if (swapA == null || swapB == null) return;
    if (!swapKeepsFormation(swapB, swapA)) return;
    const mulA = getMulFor(swapA);
    const mulB = getMulFor(swapB);
    const next = new Map(overrideMul);
    next.set(swapA, mulB);
    next.set(swapB, mulA);
    setOverrideMul(next);
    setSwapModal(false);
    setSwapA(null);
    setSwapB(null);
  }, [swapA, swapB, swapKeepsFormation, getMulFor, overrideMul]);

  const globalNameForId = useCallback(
    (pid: number) => playersMap[String(pid)] ?? String(pid),
    [playersMap]
  );

  const origCaptainId = useMemo(
    () => allPlayers.find((p) => (myExposure[p.id] ?? 0) > 1)?.id ?? null,
    [allPlayers, myExposure]
  );
  const curCaptainId = useMemo(
    () => allPlayers.find((p) => getMulFor(p.id) > 1)?.id ?? null,
    [allPlayers, getMulFor]
  );
  const hasCaptainChange = origCaptainId != null && curCaptainId != null && origCaptainId !== curCaptainId;

  const swapPairs = useMemo(() => {
    const pairs: [number, number][] = [];
    const seen = new Set<number>();
    for (const a of allPlayers) {
      if (seen.has(a.id)) continue;
      const mulA = overrideMul.get(a.id);
      const origA = myExposure[a.id] ?? 0;
      if (mulA === undefined || mulA === origA) continue;
      for (const b of allPlayers) {
        if (b.id === a.id || seen.has(b.id)) continue;
        const mulB = overrideMul.get(b.id);
        const origB = myExposure[b.id] ?? 0;
        if (mulB === undefined || mulB === origB) continue;
        if (mulA === origB && mulB === origA) {
          const isCaptainPair = origA > 1 || origB > 1;
          if (!isCaptainPair) {
            pairs.push([a.id, b.id]);
            seen.add(a.id);
            seen.add(b.id);
          }
          break;
        }
      }
    }
    return pairs;
  }, [allPlayers, overrideMul, myExposure]);

  const undoCaptain = useCallback(() => {
    if (origCaptainId == null || curCaptainId == null) return;
    setOverrideMul((prev) => {
      const next = new Map(prev);
      next.set(curCaptainId, myExposure[curCaptainId] ?? 1);
      next.set(origCaptainId, myExposure[origCaptainId] ?? 2);
      return next;
    });
  }, [origCaptainId, curCaptainId, myExposure]);

  const undoSwap = useCallback(
    (a: number, b: number) => {
      setOverrideMul((prev) => {
        const next = new Map(prev);
        next.delete(a);
        next.delete(b);
        return next;
      });
    },
    []
  );

  const changesSummaryAll = useMemo(() => {
    const out: string[] = [];
    const bucket = (x: number) => Math.floor(Math.max(0, Number(x) || 0) / 2);
    for (let i = 0; i < games.length; i++) {
      const g = games[i] as unknown[];
      if (!g) continue;
      const bundle = getBundleFor(i);
      const f = bundle.fake;
      const anyEdits =
        f.goals.size > 0 || f.goalAssists.size > 0 || f.assists.size > 0 ||
        f.yc.size > 0 || f.rc.size > 0 || f.bonus.size > 0 || f.defcon.size > 0 ||
        bundle.force90;
      if (!anyEdits) continue;
      const homeNameG = String(g[0] ?? t('whatif.home'));
      const awayNameG = String(g[1] ?? t('whatif.away'));
      const baseH = Number(g[2] ?? 0);
      const baseA = Number(g[3] ?? 0);
      const list = getPlayersForGame(g, eoMap, effectiveExposure, playersMap, typesMap);
      const byId = new Map(list.map((p) => [p.id, p]));
      let dH = 0, dA = 0;
      for (const [pid, d] of f.goals) {
        const p = byId.get(pid);
        if (p) p.side === 'H' ? (dH += d) : (dA += d);
      }
      const simH = baseH + dH;
      const simA = baseA + dA;
      const header =
        dH !== 0 || dA !== 0
          ? `${homeNameG} vs ${awayNameG}: ${baseH}–${baseA} → ${simH}–${simA}`
          : `${homeNameG} vs ${awayNameG}: ${t('whatif.editsNoScoreChange')}`;
      out.push(header);
      const act = (d: number) => (d > 0 ? t('whatif.added') : t('whatif.removed'));
      const qty = (d: number) => {
        const n = Math.abs(Number(d) || 0);
        return n > 1 ? ` ×${n}` : '';
      };
      const pushMap = (mapObj: Map<number, number>, noun: string) => {
        for (const [pid, d] of mapObj) {
          if (!d) continue;
          const name = byId.get(pid)?.name ?? globalNameForId(pid);
          out.push(`• ${act(d)} ${noun}: ${name}${qty(d)}`);
        }
      };
      pushMap(f.goals, t('whatif.goal'));
      pushMap(f.goalAssists, t('whatif.assist'));
      pushMap(f.assists, t('whatif.assist'));
      pushMap(f.yc, t('whatif.yellowCard'));
      pushMap(f.rc, t('whatif.redCard'));
      pushMap(f.bonus, t('whatif.bonusPoint'));
      pushMap(f.defcon, t('whatif.defensiveBonus'));
      const status = String(g[4] ?? '');
      const isEndedG = /end|full|ft|finish|final|result|full[-\s]?time/i.test(status);
      const isLiveG = /live/i.test(status);
      const isYetG =
        /yet|kick|tbd|scheduled|not/i.test(status) ||
        (!isEndedG && !(Array.isArray(g[12])?.length || Array.isArray(g[13])?.length) && baseH + baseA === 0);
      const give90G = !isEndedG && (isYetG || isLiveG) && (bundle.force90 || anyEdits);
      const baseCS = { H: baseA === 0, A: baseH === 0 };
      const simCS = { H: simA === 0, A: simH === 0 };
      if (baseCS.H !== simCS.H) out.push(`• ${simCS.H ? t('whatif.cleanSheetGained') : t('whatif.cleanSheetLost')}: ${homeNameG}`);
      if (baseCS.A !== simCS.A) out.push(`• ${simCS.A ? t('whatif.cleanSheetGained') : t('whatif.cleanSheetLost')}: ${awayNameG}`);
      const bH = bucket(baseA), sH = bucket(simA);
      if (bH !== sH) out.push(`• ${sH > bH ? t('whatif.moreGoalsConceded') : t('whatif.fewerGoalsConceded')}: ${homeNameG} ×${Math.abs(sH - bH)}`);
      const bA = bucket(baseH), sA = bucket(simH);
      if (bA !== sA) out.push(`• ${sA > bA ? t('whatif.moreGoalsConceded') : t('whatif.fewerGoalsConceded')}: ${awayNameG} ×${Math.abs(sA - bA)}`);
      if (give90G) {
        let upgraded = 0;
        for (const p of list) if (p.baseMinPts < 2) upgraded++;
        if (upgraded > 0) out.push(`• ${t('whatif.minutesCredited90').replace('{n}', String(upgraded))}`);
      }
    }
    return out;
  }, [games, getBundleFor, eoMap, effectiveExposure, playersMap, typesMap, globalNameForId, t]);

  if (!games?.length) return null;

  const dirVs = (base: number | null, now: number | null) => {
    if (!Number.isFinite(base) || !Number.isFinite(now)) return 'same';
    if (now < base) return 'up';
    if (now > base) return 'down';
    return 'same';
  };
  const liveDir = dirVs(oldRank ?? null, liveRank ?? null);
  const estDir = dirVs(oldRank ?? null, estRank ?? null);

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <div className="flex items-center gap-2">
          <span className="text-lg">🔮</span>
          <h3 className="font-display font-bold text-sm md:text-base">{t('whatif.title')}</h3>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <button className="p-1">
              <Info className="h-4 w-4 text-muted-foreground hover:text-foreground" />
            </button>
          </DialogTrigger>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{t('whatif.title')}</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              {t('whatif.description')}
            </p>
          </DialogContent>
        </Dialog>
      </div>

      <div className="p-4 md:p-5">
        <div className="grid lg:grid-cols-[1fr,minmax(220px,340px)] gap-6 lg:gap-8">
          {/* Left: Controls */}
          <div className="space-y-4 order-2 lg:order-1">
            {/* Add event - collapsible: match picker + real events only when expanded */}
            <Collapsible open={addEventExpanded} onOpenChange={setAddEventExpanded}>
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm" className="w-full justify-between">
                  <span className="flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    {t('whatif.addEvent')}
                  </span>
                  {addEventExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="mt-3 space-y-3 pl-0">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">{t('whatif.pickMatch')}</label>
                    <Select
                      value={String(gIdx)}
                      onValueChange={(v) => {
                        const idx = parseInt(v, 10);
                        if (idx === gIdx) return;
                        setPerGame((prev) => {
                          const m = new Map(prev);
                          m.set(gIdx, { fake, force90 });
                          return m;
                        });
                        const bundle = getBundleFor(idx);
                        setGIdx(idx);
                        setFake(bundle.fake);
                        setForce90(bundle.force90);
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {games.map((g: unknown[], i: number) => {
                          const h = String(g[0] ?? '');
                          const a = String(g[1] ?? '');
                          const hs = Number(g[2] ?? 0);
                          const as = Number(g[3] ?? 0);
                          const bundle = getBundleFor(i);
                          const f = bundle.fake;
                          let dH = 0, dA = 0;
                          const list = getPlayersForGame(g, eoMap, effectiveExposure, playersMap, typesMap);
                          for (const [pid, d] of f.goals) {
                            const p = list.find((x) => x.id === pid);
                            if (p) p.side === 'H' ? (dH += d) : (dA += d);
                          }
                          const dispH = i === gIdx ? simScoreH : hs + dH;
                          const dispA = i === gIdx ? simScoreA : as + dA;
                          return (
                            <SelectItem key={i} value={String(i)}>
                              {h} vs {a} • {dispH}–{dispA} • {String(g[4] ?? '')}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                  {game && (
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-muted-foreground">
                        {homeName} vs {awayName} • {simScoreH}–{simScoreA} • {status}
                      </span>
                      {isLive && (
                        <Button
                          variant={force90 ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setForce90((v) => !v)}
                        >
                          {force90 ? t('whatif.ended90') : t('whatif.endGame90')}
                        </Button>
                      )}
                    </div>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="secondary" size="sm" className="w-full justify-between">
                        <span>{t('whatif.addEvent')}</span>
                        <ChevronDown className="h-4 w-4 opacity-50" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                      {isYet && (
                        <DropdownMenuItem
                          onClick={() => {
                            setFake(emptyFake());
                            setForce90(true);
                            setAddEventExpanded(true);
                          }}
                        >
                          🧤 {t('whatif.endGameCleanSheets')}
                        </DropdownMenuItem>
                      )}
                      {isLive && (
                        <DropdownMenuItem
                          onClick={() => {
                            setForce90(true);
                            setAddEventExpanded(true);
                          }}
                        >
                          ⏱️ {t('whatif.endGameCurrentScore')}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={() => { setSelScorer(null); setSelAssister(null); setQuickKind('goals'); }}>⚽ {t('whatif.addGoal')}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setSelPid(null); setQuickKind('assists'); }}>🅰️ {t('whatif.addAssist')}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setSelPid(null); setQuickKind('yc'); }}>🟨 {t('whatif.addYc')}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setSelPid(null); setQuickKind('rc'); }}>🟥 {t('whatif.addRc')}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setSelPid(null); setQuickKind('bonus'); }}>⭐ {t('whatif.addBonus')}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setSelPid(null); setQuickKind('defcon'); }} className="flex items-center gap-2">
                        <Icon path={mdiWall} size="14px" className="shrink-0" style={{ width: 14, height: 14, minWidth: 14, minHeight: 14 }} />
                        {t('whatif.addDefcon')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {/* Real events in this match (live/ended only) */}
                  {!isYet && game && (
                    <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
                      <h4 className="text-xs font-semibold text-muted-foreground">{t('whatif.realEventsMatch')}</h4>
                      {[
                        { key: 'goals' as const, base: baseGoalsByPid, map: fake.goals, icon: '⚽', label: t('whatif.goals') },
                        { key: 'assists' as const, base: (() => { const m = new Map<number, number>(); players.forEach((p) => { const b = p.baseAssists ?? 0; if (b > 0) m.set(p.id, b); }); return m; })(), map: (() => { const m = new Map<number, number>(); for (const [k, v] of fake.assists) m.set(k, (m.get(k) ?? 0) + v); for (const [k, v] of fake.goalAssists) m.set(k, (m.get(k) ?? 0) + v); return m; })(), icon: '🅰️', label: t('whatif.assists'), kind: 'assists' as const },
                        { key: 'yc' as const, base: baseYCByPid, map: fake.yc, icon: '🟨', label: t('whatif.yellowCards') },
                        { key: 'rc' as const, base: baseRCByPid, map: fake.rc, icon: '🟥', label: t('whatif.redCards') },
                        { key: 'bonus' as const, base: baseBonusByPid, map: fake.bonus, icon: '⭐', label: t('whatif.bonus') },
                        { key: 'defcon' as const, base: baseDefconByPid, map: fake.defcon, icon: 'wall', label: t('whatif.defcon') },
                      ].map(({ key, base, map, icon, label, kind }) => {
                        const k = kind ?? key;
                        const ids = new Set([...base.keys(), ...map.keys()]);
                        const kept = [...ids].filter((pid) => (base.get(pid) ?? 0) + (map.get(pid) ?? 0) > 0);
                        const removed = [...ids].filter((pid) => (map.get(pid) ?? 0) < 0);
                        if (kept.length === 0 && removed.length === 0) return null;
                        return (
                          <div key={key}>
                            <span className="text-xs text-muted-foreground">{label}:</span>
                            <div className="flex flex-wrap gap-1.5 mt-0.5">
                              {kept.map((pid) => {
                                const baseVal = base.get(pid) ?? 0;
                                const d = map.get(pid) ?? 0;
                                const total = baseVal + d;
                                return (
                                  <span key={`kept-${k}-${pid}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-xs">
                                    {nameForId(pid)} {key === 'defcon' ? <Icon path={mdiWall} size="12px" className="shrink-0 inline-block align-middle" style={{ width: 12, height: 12, minWidth: 12, minHeight: 12 }} /> : icon}×{total}
                                    <button type="button" onClick={() => changeKind(-1, k, pid)} className="text-muted-foreground hover:text-foreground">−</button>
                                  </span>
                                );
                              })}
                              {removed.map((pid) => {
                                const d = map.get(pid) ?? 0;
                                return (
                                  <span key={`removed-${k}-${pid}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-500/10 line-through text-xs">
                                    {nameForId(pid)} {key === 'defcon' ? <Icon path={mdiWall} size="12px" className="shrink-0 inline-block align-middle" style={{ width: 12, height: 12, minWidth: 12, minHeight: 12 }} /> : icon}{d}
                                    <button type="button" onClick={() => changeKind(1, k, pid)} className="text-muted-foreground hover:text-foreground">+</button>
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {/* Chips: fake events for yet-to-play games */}
                  {isYet && (fake.goals.size > 0 || fake.assists.size > 0 || fake.goalAssists.size > 0 || fake.yc.size > 0 || fake.rc.size > 0 || fake.bonus.size > 0 || fake.defcon.size > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {[...fake.goals].map(([pid, d]) => (
                        <span key={`g-${pid}`} className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs', d < 0 ? 'bg-red-500/10 line-through' : 'bg-muted')}>
                          {nameForId(pid)} ⚽{d > 0 ? `×${d}` : d}
                          <button type="button" onClick={() => changeKind(-1, 'goals', pid)} className="text-muted-foreground hover:text-foreground">−</button>
                          {d < 0 && <button type="button" onClick={() => changeKind(1, 'goals', pid)} className="text-muted-foreground hover:text-foreground">+</button>}
                        </span>
                      ))}
                      {[...new Set([...fake.assists.keys(), ...fake.goalAssists.keys()])].map((pid) => {
                        const d = fake.assists.get(pid) ?? 0;
                        const ga = fake.goalAssists.get(pid) ?? 0;
                        const total = d + ga;
                        if (total === 0) return null;
                        return (
                          <span key={`a-${pid}`} className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs', total < 0 ? 'bg-red-500/10 line-through' : 'bg-muted')}>
                            {nameForId(pid)} 🅰️{total > 0 ? `×${total}` : total}
                            <button type="button" onClick={() => { if (ga > 0) setFake((prev) => { const gaMap = new Map(prev.goalAssists); const n = (gaMap.get(pid) ?? 0) - 1; if (n <= 0) gaMap.delete(pid); else gaMap.set(pid, n); return { ...prev, goalAssists: gaMap }; }); else changeKind(-1, 'assists', pid); }} className="text-muted-foreground hover:text-foreground">−</button>
                            {total < 0 && <button type="button" onClick={() => changeKind(1, 'assists', pid)} className="text-muted-foreground hover:text-foreground">+</button>}
                          </span>
                        );
                      })}
                      {[...fake.yc].map(([pid, d]) => (
                        <span key={`yc-${pid}`} className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs', d < 0 ? 'bg-red-500/10 line-through' : 'bg-muted')}>
                          {nameForId(pid)} 🟨{d > 0 ? `×${d}` : d}
                          <button type="button" onClick={() => changeKind(-1, 'yc', pid)} className="text-muted-foreground hover:text-foreground">−</button>
                          {d < 0 && <button type="button" onClick={() => changeKind(1, 'yc', pid)} className="text-muted-foreground hover:text-foreground">+</button>}
                        </span>
                      ))}
                      {[...fake.rc].map(([pid, d]) => (
                        <span key={`rc-${pid}`} className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs', d < 0 ? 'bg-red-500/10 line-through' : 'bg-muted')}>
                          {nameForId(pid)} 🟥{d > 0 ? `×${d}` : d}
                          <button type="button" onClick={() => changeKind(-1, 'rc', pid)} className="text-muted-foreground hover:text-foreground">−</button>
                          {d < 0 && <button type="button" onClick={() => changeKind(1, 'rc', pid)} className="text-muted-foreground hover:text-foreground">+</button>}
                        </span>
                      ))}
                      {[...fake.bonus].map(([pid, d]) => (
                        <span key={`bonus-${pid}`} className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs', d < 0 ? 'bg-red-500/10 line-through' : 'bg-muted')}>
                          {nameForId(pid)} ⭐{d > 0 ? `×${d}` : d}
                          <button type="button" onClick={() => changeKind(-1, 'bonus', pid)} className="text-muted-foreground hover:text-foreground">−</button>
                          {d < 0 && <button type="button" onClick={() => changeKind(1, 'bonus', pid)} className="text-muted-foreground hover:text-foreground">+</button>}
                        </span>
                      ))}
                      {[...fake.defcon].map(([pid, d]) => (
                        <span key={`defcon-${pid}`} className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs', d < 0 ? 'bg-red-500/10 line-through' : 'bg-muted')}>
                          {nameForId(pid)} <Icon path={mdiWall} size="12px" className="shrink-0 inline-block align-middle" style={{ width: 12, height: 12, minWidth: 12, minHeight: 12 }} />{d > 0 ? `×${d}` : d}
                          <button type="button" onClick={() => changeKind(-1, 'defcon', pid)} className="text-muted-foreground hover:text-foreground">−</button>
                          {d < 0 && <button type="button" onClick={() => changeKind(1, 'defcon', pid)} className="text-muted-foreground hover:text-foreground">+</button>}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Team changes */}
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-2">{t('whatif.teamChanges')}</label>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { setCapTarget(null); setCapModal(true); }}>
                  Change Captain
                </Button>
                <Button variant="outline" size="sm" onClick={() => { setSwapA(null); setSwapB(null); setSwapModal(true); }}>
                  {t('whatif.swapXiBench')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setHitModalOpen(true)}>
                  {t('whatif.takeAHit')} {transferHit !== 0 ? `(${transferHit})` : ''}
                </Button>
              </div>
            </div>
          </div>

          {/* Right: Rank comparison cards (hero) */}
          <div className="space-y-4 order-1 lg:order-2 lg:sticky lg:top-24">
            <div className="grid grid-cols-2 gap-3">
              <div className={cn(
                "rounded-xl border p-4 text-center transition-colors",
                hasScenario && "border-muted bg-muted/30"
              )}>
                <p className="text-xs font-medium text-muted-foreground mb-1">{t('whatif.liveRank')}</p>
                <p className={cn(
                  "text-2xl font-bold tabular-nums",
                  hasScenario && "line-through text-muted-foreground"
                )}>
                  {liveRank != null ? liveRank.toLocaleString() : '—'}
                </p>
                <div className="flex justify-center mt-1">
                  <img
                    src={`https://livefpl.us/figures/${liveDir === 'up' ? 'up' : liveDir === 'down' ? 'down' : 'same'}.png`}
                    alt=""
                    className="h-5 w-5"
                  />
                </div>
              </div>
              <div className={cn(
                "rounded-xl border-2 p-4 text-center",
                hasScenario
                  ? "border-primary bg-primary/5"
                  : "border-muted bg-muted/20"
              )}>
                <p className="text-xs font-medium text-muted-foreground mb-1">{t('whatif.scenarioRank')}</p>
                <p className="text-2xl font-bold tabular-nums">
                  {estRank != null ? estRank.toLocaleString() : '—'}
                </p>
                <div className="flex justify-center mt-1">
                  <img
                    src={`https://livefpl.us/figures/${estDir === 'up' ? 'up' : estDir === 'down' ? 'down' : 'same'}.png`}
                    alt=""
                    className="h-5 w-5"
                  />
                </div>
              </div>
            </div>
                {hasScenario && (
              <>
                <p className="text-xs text-muted-foreground text-center">
                  {t('whatif.you')} {simAgg.myDelta >= 0 ? '+' : ''}{simAgg.myDelta.toFixed(1)} • {t('whatif.field')}{' '}
                  {simAgg.fieldDelta >= 0 ? '+' : ''}{simAgg.fieldDelta.toFixed(1)} • {t('whatif.net')} {netTotalDelta >= 0 ? '+' : ''}{netTotalDelta.toFixed(1)}
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  <Button variant="outline" size="sm" onClick={resetAll}>
                    {t('whatif.reset')}
                  </Button>
                  {changedPlayers.length > 0 && (
                    <Button variant="outline" size="sm" onClick={() => setShowDiff(true)}>
                      {t('whatif.whoChanged')}
                    </Button>
                  )}
                </div>
                {/* Summary - desktop: in right column below buttons */}
                {(changesSummaryAll.length > 0 || hasCaptainChange || swapPairs.length > 0 || transferHit !== 0) && (
                  <div className="mt-4 pt-4 border-t border-border space-y-2">
                    <h4 className="text-xs font-semibold text-muted-foreground">{t('whatif.summaryTitle')}</h4>
                    <div className="flex flex-wrap gap-2">
                      {changesSummaryAll.filter((l) => !l.startsWith('•')).map((line, i) => (
                        <span key={`h-${i}`} className="px-2 py-0.5 rounded-md bg-muted/80 text-xs">{line.replace(/^—\s*/, '')}</span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {changesSummaryAll.filter((l) => l.startsWith('•')).map((line, i) => (
                        <span key={`c-${i}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/50 text-xs">
                          {line.replace(/^•\s*/, '')}
                        </span>
                      ))}
                      {hasCaptainChange && curCaptainId != null && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/50 text-xs">
                          {t('whatif.captain')}: {nameForId(curCaptainId)}
                          <button type="button" onClick={undoCaptain} className="text-muted-foreground hover:text-foreground -mr-0.5">−</button>
                        </span>
                      )}
                      {swapPairs.map(([a, b]) => (
                        <span key={`swap-${a}-${b}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/50 text-xs">
                          {t('whatif.swap')}: {nameForId(a)} ↔ {nameForId(b)}
                          <button type="button" onClick={() => undoSwap(a, b)} className="text-muted-foreground hover:text-foreground -mr-0.5">−</button>
                        </span>
                      ))}
                      {transferHit !== 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/50 text-xs">
                          {t('whatif.transferHit')}: {transferHit}
                          <button type="button" onClick={() => setTransferHit(0)} className="text-muted-foreground hover:text-foreground -mr-0.5">−</button>
                        </span>
                      )}
                    </div>
                    {changedPlayers.length > 0 && (
                      <Button variant="ghost" size="sm" onClick={() => setShowDiff(true)} className="h-7 text-xs">
                        {t('whatif.whoChanged')}
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Take a hit modal */}
        <Dialog open={hitModalOpen} onOpenChange={setHitModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('whatif.takeAHit')}</DialogTitle>
            </DialogHeader>
            <p className="text-xs text-muted-foreground">
              {t('whatif.takeAHitChoose')}
            </p>
            <div className="flex flex-col gap-1">
              {([0, -4, -8, -12, -16] as const).map((hit) => (
                <button
                  key={hit}
                  type="button"
                  onClick={() => {
                    setTransferHit(hit);
                    setHitModalOpen(false);
                  }}
                  className={cn(
                    'w-full px-3 py-2 text-left text-sm rounded-md hover:bg-muted',
                    transferHit === hit && 'bg-primary/10'
                  )}
                >
                  {hit === 0 ? t('whatif.noHit') : `${hit} ${t('whatif.pts')}`}
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>

        {/* {t('whatif.whoChanged')} modal */}
        <Dialog open={showDiff} onOpenChange={setShowDiff}>
          <DialogContent className="max-w-md flex flex-col gap-3">
            <DialogHeader>
              <DialogTitle>{t('whatif.pointsChangeTitle')}</DialogTitle>
            </DialogHeader>
            <p className="text-xs text-muted-foreground">
              {t('whatif.pointsChangeDesc')}
            </p>
            {changedPlayers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('whatif.noAffectedPlayers')}</p>
            ) : (
              <div className="border rounded-md overflow-y-auto max-h-96">
                <div className="p-2 space-y-2">
                  {changedPlayers.map((p) => (
                    <div
                      key={`${p.id}-${p.gIdx}`}
                      className="flex flex-col gap-0.5 px-3 py-2 rounded-md bg-muted/50 text-sm relative"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium truncate flex-1 min-w-0">
                          {p.name}
                          {p.type ? ` • ${TYPE_LABEL[p.type] ?? ''}` : ''}
                          {p.eo >= 0 ? ` • EO ${p.eo.toFixed(1)}%` : ''}
                        </span>
                        <span
                          className={cn(
                            'flex shrink-0 items-center gap-0.5 font-semibold',
                            (p.myGain - p.fieldGain) > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : (p.myGain - p.fieldGain) < 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-muted-foreground'
                          )}
                        >
                          {(p.myGain - p.fieldGain) > 0 ? (
                            <img src="https://livefpl.us/figures/up.png" alt="" className="h-3.5 w-3.5" />
                          ) : (p.myGain - p.fieldGain) < 0 ? (
                            <img src="https://livefpl.us/figures/down.png" alt="" className="h-3.5 w-3.5" />
                          ) : null}
                          {(p.myGain - p.fieldGain) > 0 ? '+' : ''}{(p.myGain - p.fieldGain).toFixed(1)}
                        </span>
                      </div>
                      <span className="text-xs">
                        {t('whatif.real')} {p.real} → {t('whatif.fake')} {p.fake}{' '}
                        <span
                          className={cn(
                            'font-semibold',
                            p.delta > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          )}
                        >
                          ({p.delta > 0 ? '+' : ''}{p.delta})
                        </span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t('whatif.me')}: {p.myGain >= 0 ? '+' : ''}{p.myGain.toFixed(1)} · {t('whatif.field')}: {p.fieldGain >= 0 ? '+' : ''}{p.fieldGain.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Captain modal */}
        <Dialog open={capModal} onOpenChange={setCapModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('whatif.pickNewCaptain')}</DialogTitle>
            </DialogHeader>
            <ScrollArea className="h-64 border rounded-md">
              {allPlayers
                .filter((p) => getMulFor(p.id) > 0)
                .map((p) => (
                  <button
                    key={`cap-${p.id}`}
                    type="button"
                    onClick={() => setCapTarget(p.id)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                      capTarget === p.id && 'bg-primary/10'
                    )}
                  >
                    {nameForId(p.id)} • {TYPE_LABEL[p.type] ?? ''}
                  </button>
                ))}
            </ScrollArea>
            <Button onClick={confirmCaptain} disabled={capTarget == null}>
              {t('whatif.setCaptain')}
            </Button>
          </DialogContent>
        </Dialog>

        {/* {t('whatif.swapXiBench')} modal */}
        <Dialog open={swapModal} onOpenChange={setSwapModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('whatif.swapXiBench')}</DialogTitle>
            </DialogHeader>
            <label className="text-xs font-medium">{t('whatif.benchPickOne')}</label>
            <ScrollArea className="h-40 border rounded-md">
              {allPlayers
                .filter((p) => getMulFor(p.id) === 0)
                .map((p) => (
                  <button
                    key={`sw-bench-${p.id}`}
                    type="button"
                    onClick={() => setSwapB(p.id)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                      swapB === p.id && 'bg-primary/10'
                    )}
                  >
                    {nameForId(p.id)} • {TYPE_LABEL[p.type] ?? ''}
                  </button>
                ))}
            </ScrollArea>
            <label className="text-xs font-medium mt-2 block">{t('whatif.starterToReplace')}</label>
            <ScrollArea className="h-48 border rounded-md">
              {allPlayers
                .filter((p) => getMulFor(p.id) > 0)
                .filter((p) => !swapB || swapKeepsFormation(swapB, p.id))
                .map((p) => (
                  <button
                    key={`sw-a-${p.id}`}
                    type="button"
                    onClick={() => setSwapA(p.id)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                      swapA === p.id && 'bg-primary/10'
                    )}
                  >
                    {nameForId(p.id)}
                  </button>
                ))}
            </ScrollArea>
            <Button
              onClick={confirmSwap}
              disabled={swapA == null || swapB == null || !swapKeepsFormation(swapB!, swapA!)}
            >
              {t('whatif.swapBtn')}
            </Button>
          </DialogContent>
        </Dialog>

        {/* Quick Add Goal modal */}
        <Dialog open={quickKind === 'goals'} onOpenChange={(o) => !o && setQuickKind(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('whatif.addGoalModal')}</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <label className="text-xs font-medium">{t('whatif.scorer')}</label>
              <ScrollArea className="h-40 border rounded-md">
                {sortForPicker(players).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelScorer(p.id)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                      selScorer === p.id && 'bg-primary/10'
                    )}
                  >
                    {p.name} • {TYPE_LABEL[p.type] ?? ''} {p.eo ? `• EO ${Math.round(p.eo)}%` : ''}
                  </button>
                ))}
              </ScrollArea>
              <label className="text-xs font-medium">{t('whatif.assisterOptional')}</label>
              <ScrollArea className="h-32 border rounded-md">
                <button
                  type="button"
                  onClick={() => setSelAssister(-1)}
                  className={cn(
                    'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                    (selAssister ?? -1) === -1 && 'bg-primary/10'
                  )}
                >
                  {t('whatif.none')}
                </button>
                {sortForPicker(
                  selScorer != null
                    ? players.filter((p) => p.id !== selScorer && p.side === (players.find((x) => x.id === selScorer)?.side ?? 'H'))
                    : players
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelAssister(p.id)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                      selAssister === p.id && 'bg-primary/10'
                    )}
                  >
                    {p.name}
                  </button>
                ))}
              </ScrollArea>
            </div>
            <Button onClick={confirmQuickAdd} disabled={selScorer == null}>
              {t('whatif.add')}
            </Button>
          </DialogContent>
        </Dialog>

        {/* Quick Add Assist / YC / RC / Bonus / DefCon modal */}
        <Dialog open={quickKind === 'assists' || quickKind === 'yc' || quickKind === 'rc' || quickKind === 'bonus' || quickKind === 'defcon'} onOpenChange={(o) => !o && setQuickKind(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {quickKind === 'assists' ? t('whatif.addAssistModal') :
                 quickKind === 'yc' ? t('whatif.addYellowCardModal') :
                 quickKind === 'rc' ? t('whatif.addRedCardModal') :
                 quickKind === 'bonus' ? t('whatif.addBonusModal') :
                 quickKind === 'defcon' ? t('whatif.addDefconModal') : ''}
              </DialogTitle>
            </DialogHeader>
            <ScrollArea className="h-48 border rounded-md">
              {sortForPicker(players).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelPid(p.id)}
                  className={cn(
                    'w-full px-3 py-2 text-left text-sm hover:bg-muted',
                    selPid === p.id && 'bg-primary/10'
                  )}
                >
                  {p.name} • {TYPE_LABEL[p.type] ?? ''}
                </button>
              ))}
            </ScrollArea>
            <Button onClick={confirmQuickAdd} disabled={selPid == null}>
              {t('whatif.add')}
            </Button>
          </DialogContent>
        </Dialog>

      </div>
    </div>
  );
}
