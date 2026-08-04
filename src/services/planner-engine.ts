/**
 * Pure planner engine — ported from mobile planner.js.
 * No React / storage / fetch dependencies.
 */

export const CHIP_KEYS = {
  freehit: 'freeHit',
  wildcard: 'wildcard',
  bboost: 'benchBoost',
  '3xc': 'tripleCaptain',
} as const;

export type ChipCode = keyof typeof CHIP_KEYS | null;

export const FREE_MAX_PLANS = 3;
export const PRO_MAX_PLANS = 9999;
export const MAX_FT = 5;
export const HIT_COST = 4;
export const CACHE_TTL_MS = 9_600_000;
export const GW1_RESET_FORCE_TTL_MS = 60 * 60 * 1000;
export const STATIC_REFRESH_MS = 60 * 60 * 1000;
export const DEFAULT_PLAN_ID = 'main';
export const NEW_BADGE_URI = 'https://livefpl.us/figures/new3.jpg';
export const CLUB_CREST_BASE = 'https://livefpl.us/figures/new_logos2/';
export const PRESEASON_AUTOPICK_ID = '1';

export type TransferPair = [number, number];

export interface WeekState {
  picks: number[];
  bank: number;
  ft: number;
  chip: ChipCode;
  transfers: TransferPair[];
  hits: number;
  used: number;
  newIns: number[];
  bought: Record<string | number, number>;
  sellOverrides: Record<string | number, number>;
  cap: number | null;
  vice: number | null;
  __preFH__?: WeekSnapshotSlice | null;
  __gwStart__?: WeekSnapshotSlice | null;
}

export interface WeekSnapshotSlice {
  picks: number[];
  bank: number;
  ft: number;
  bought: Record<string | number, number>;
  sellOverrides: Record<string | number, number>;
  cap: number | null;
  vice: number | null;
}

export type WeeksMap = Record<number, WeekState>;

export interface PlannerSnapshot {
  picks?: number[];
  bank?: number;
  FT?: number;
  bought_values?: Record<string | number, number>;
  captain?: number | null;
  cap?: number | null;
  vice?: number | null;
  base_gw?: number;
  gw?: number;
  start_gw?: number;
  chips_available?: Partial<Record<string, boolean>>;
  epicks?: number[];
  [key: string]: unknown;
}

export interface PlayersInfo {
  players?: Record<string | number, string>;
  types?: Record<string | number, number>;
  costs?: Record<string | number, number>;
  teams?: Record<string | number, string>;
  teamShort?: Record<string | number, string>;
  teamNames?: Record<string | number, string>;
  teamsById?: Record<string | number, string>;
  [key: string]: unknown;
}

export interface StatusFlag {
  color: string;
  label: string | null;
}

export interface StatusMeta {
  status: string;
  flag: StatusFlag | null;
}

export function clubCrestUri(clubId: number | string | null | undefined): string {
  return `${CLUB_CREST_BASE}${String(clubId ?? 1)}.png`;
}

export function keysNum(obj: Record<string | number, unknown> | null | undefined): number[] {
  return Object.keys(obj || {})
    .map(Number)
    .filter((n) => !Number.isNaN(n));
}

/** Return the original "root out" for a currently-owned player pid. */
export function rootOutFor(pid: number, transfers: TransferPair[] | undefined): number {
  if (!Array.isArray(transfers) || transfers.length === 0) return pid;
  const prevOf = new Map<number, number>();
  for (const [outId, inId] of transfers) prevOf.set(inId, outId);

  let cur = pid;
  const seen = new Set([cur]);
  while (prevOf.has(cur)) {
    const nxt = prevOf.get(cur)!;
    if (seen.has(nxt)) break;
    seen.add(nxt);
    cur = nxt;
  }
  return cur;
}

export function applyTransfersToUserOrder(
  prevPicks: number[] | undefined,
  transfers: TransferPair[] | undefined
): number[] {
  if (!Array.isArray(prevPicks) || !transfers?.length) return prevPicks?.slice() || [];
  const next = prevPicks.slice();
  for (const [outId, inId] of transfers) {
    const idx = next.indexOf(outId);
    if (idx >= 0) next[idx] = inId;
  }
  return next;
}

export function applyTransfersToBase(
  base: { picks: number[] },
  transfers: TransferPair[] | undefined
): number[] {
  const picks = base.picks.slice();
  for (const [outId, inId] of transfers || []) {
    const idx = picks.indexOf(outId);
    if (idx >= 0) picks[idx] = inId;
  }
  return picks;
}

export function sellPrice(nowCost: number, boughtValue: number): number {
  const now = Number(nowCost || 0);
  const bv = Number(boughtValue || 0);
  if (!bv) return now;
  const gain = now - bv;
  if (gain <= 0) return now;
  return bv + Math.floor(gain / 2);
}

export function nextFT(prevFT: number, used: number, chip: ChipCode): number {
  const usedClamped = Math.max(0, used);
  if (chip === 'freehit' || chip === 'wildcard') {
    return Math.min(MAX_FT, Math.max(0, prevFT - 0));
  }
  return Math.min(MAX_FT, Math.max(0, prevFT - usedClamped) + 1);
}

/** Collapse transfer chains within a GW: A→B→C→D ⇒ A→D; A→B and B→A ⇒ removed. */
export function collapseTransfers(transfers: TransferPair[] | undefined): TransferPair[] {
  if (!Array.isArray(transfers) || transfers.length === 0) return [];

  const nextOf = new Map<number, number>();
  const insSet = new Set<number>();
  const outsSet = new Set<number>();
  for (const [outId, inId] of transfers) {
    nextOf.set(outId, inId);
    insSet.add(inId);
    outsSet.add(outId);
  }

  const starts = [...outsSet].filter((o) => !insSet.has(o));
  if (starts.length === 0) return [];

  const result: TransferPair[] = [];
  for (const start of starts) {
    let cur = start;
    const seen = new Set([cur]);
    while (nextOf.has(cur)) {
      const nxt = nextOf.get(cur)!;
      if (seen.has(nxt)) break;
      seen.add(nxt);
      cur = nxt;
    }
    if (String(start) !== String(cur)) result.push([start, cur]);
  }
  return result;
}

export function shortFixture(label: string | null | undefined): string {
  const s = String(label || '');
  const oppRaw = s.split('(')[0].trim().replace(/[^A-Za-z ]/g, '');
  const opp = oppRaw.replace(/\s+/g, ' ').toUpperCase().slice(0, 3);
  const ha = s.includes('(H)') ? '(H)' : s.includes('(A)') ? '(A)' : '';
  return ha ? `${opp} ${ha}` : opp;
}

export function tinyFixture(label: string | null | undefined): string {
  const s = shortFixture(label);
  const home = /\(H\)/.test(s);
  const opp = s.replace(/\s*\((H|A)\)\s*$/, '');
  return home ? opp.toUpperCase() : opp.toLowerCase();
}

export function fdrFixturesEqual(a: unknown, b: unknown): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function findEmojiGlyph(code: string): string {
  const d: Record<string, string> = {
    d: '🎲',
    t: '😴',
    s: '🕵',
    ds: '⭐',
    '': '',
    f: '🔥',
    sub: '🔃',
  };
  return d[code] || '';
}

export function emojiFromMulEo({
  mul = 0,
  eoFraction = 0,
  points = 0,
  status = 'y',
  isAutosub = false,
}: {
  mul?: number;
  eoFraction?: number;
  points?: number;
  status?: string;
  isAutosub?: boolean;
} = {}): string {
  if (isAutosub) return 'sub';
  if (!mul) return '';
  const gain = Number(mul) - Number(eoFraction);
  if (!Number.isFinite(gain)) return '';
  if (gain > 0.75 && points < 5 && status !== 'd' && status !== 'm') return 'd';
  if (gain > 0.75 && points < 5) return '';
  if (gain > 0.75) return 'ds';
  if (gain < 0) return 's';
  if (gain < 0.15) return 't';
  if (points > 9) return 'f';
  return '';
}

export function normalizePredictedEos(data: unknown): Record<string, number> | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const obj = data as Record<string, unknown>;
  const src =
    (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data) && (obj.data as Record<string, unknown>)) ||
    (obj.eos && typeof obj.eos === 'object' && (obj.eos as Record<string, unknown>)) ||
    (obj.predictedEos && typeof obj.predictedEos === 'object' && (obj.predictedEos as Record<string, unknown>)) ||
    obj;
  const out: Record<string, number> = {};
  let n = 0;
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) continue;
    let num = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(num)) continue;
    if (num > 3.5) num = num / 100;
    out[String(k)] = num;
    n++;
  }
  return n > 0 ? out : null;
}

export function sumXDanger(
  predictedEos: Record<string, number> | null | undefined,
  mulForPid: (pid: number) => number
): number {
  let danger = 0;
  for (const pidStr of Object.keys(predictedEos || {})) {
    const eo = Number(predictedEos![pidStr]);
    if (!Number.isFinite(eo) || eo <= 0) continue;
    const mul = Number(mulForPid(Number(pidStr)) || 0);
    danger += Math.max(0, eo - mul);
  }
  return danger;
}

function extFor(pid: number, ext: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!pid || !ext) return null;
  const e = (ext[String(pid)] || ext[pid as unknown as string]) as Record<string, unknown> | undefined;
  return e || null;
}

export function doubtPercentFromNews(news: unknown): number {
  if (!news) return 50;
  const m = String(news).match(/\b(25|50|75)\b/);
  return m ? Number(m[1]) : 50;
}

export function doubtColor(pct: number): string {
  if (pct >= 70) return '#fbe772';
  if (pct <= 30) return '#d44401';
  return '#ffab1b';
}

export function statusMeta(pid: number, ext: Record<string, unknown> | null | undefined): StatusMeta {
  const e = extFor(pid, ext);
  const status = String(e?.status || 'a').trim();
  if (status === 'a') return { status, flag: null };
  if (status === 'd') {
    const pct = doubtPercentFromNews(e?.news);
    return { status, flag: { color: doubtColor(pct), label: String(pct) } };
  }
  return { status, flag: { color: '#b2002d', label: null } };
}

export function isDarkRgb(r: number, g: number, b: number): boolean {
  const l = 0.299 * (r / 255) + 0.587 * (g / 255) + 0.114 * (b / 255);
  return l < 0.5;
}

export function textColorForRgb(r: number, g: number, b: number): string {
  return isDarkRgb(r, g, b) ? '#ffffff' : '#000000';
}

export function estimateXDangerBound({
  predictedEos,
  types,
  costs,
  teams,
  extendedInfo,
  budgetTenths,
  allowTc = false,
  mode = 'min',
}: {
  predictedEos: Record<string, number> | null | undefined;
  types: Record<string | number, number> | undefined;
  costs: Record<string | number, number> | undefined;
  teams: Record<string | number, string> | undefined;
  extendedInfo: Record<string, unknown> | null | undefined;
  budgetTenths: number;
  allowTc?: boolean;
  mode?: 'min' | 'max';
}): { danger: number; squadSize: number; capMul: number } | null {
  const NEED: Record<number, number> = { 1: 2, 2: 5, 3: 5, 4: 3 };
  const FORMATIONS: [number, number, number, number][] = [
    [1, 5, 4, 1],
    [1, 5, 3, 2],
    [1, 5, 2, 3],
    [1, 4, 5, 1],
    [1, 4, 4, 2],
    [1, 4, 3, 3],
    [1, 3, 5, 2],
    [1, 3, 4, 3],
  ];

  const wantMin = mode !== 'max';
  type Cand = { pid: number; eo: number; pos: number; price: number; team: string; cover1: number };
  const cands: Cand[] = [];
  for (const pidStr of Object.keys(predictedEos || {})) {
    const pid = Number(pidStr);
    const eo = Number(predictedEos![pidStr]);
    if (!Number.isFinite(eo) || eo < 0) continue;
    const pos = Number(types?.[pid] ?? types?.[pidStr] ?? 0);
    if (pos < 1 || pos > 4) continue;
    const price = Number(costs?.[pid] ?? costs?.[pidStr] ?? 0);
    if (!(price > 0)) continue;
    const st = statusMeta(pid, extendedInfo);
    if (st.status === 'u') continue;
    const team = teams?.[pid] || teams?.[pidStr] || '';
    cands.push({ pid, eo, pos, price, team, cover1: Math.min(1, eo) });
  }
  if (!cands.length) return null;

  const ordered = cands.slice().sort((a, b) => {
    if (wantMin) return b.eo - a.eo || a.price - b.price;
    return a.eo - b.eo || a.price - b.price;
  });

  const pickSquad = (): Cand[] | null => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const teamCount = new Map<string, number>();
    const squad: Cand[] = [];
    let spent = 0;
    const tryAdd = (list: Cand[]) => {
      for (const c of list) {
        if (squad.some((s) => s.pid === c.pid)) continue;
        if (counts[c.pos] >= NEED[c.pos]) continue;
        const tc = c.team ? teamCount.get(c.team) || 0 : 0;
        if (c.team && tc >= 3) continue;
        if (spent + c.price > budgetTenths) continue;
        squad.push(c);
        counts[c.pos] += 1;
        spent += c.price;
        if (c.team) teamCount.set(c.team, tc + 1);
        if (squad.length >= 15) break;
      }
    };
    tryAdd(ordered);
    if (squad.length < 15) {
      tryAdd(
        cands.slice().sort((a, b) => a.price - b.price || (wantMin ? b.eo - a.eo : a.eo - b.eo))
      );
    }
    return squad.length >= 11 ? squad : null;
  };

  const squad = pickSquad();
  if (!squad) return null;

  const byPos: Record<number, Cand[]> = { 1: [], 2: [], 3: [], 4: [] };
  for (const s of squad) byPos[s.pos].push(s);
  for (const p of [1, 2, 3, 4]) {
    byPos[p].sort((a, b) => (wantMin ? b.eo - a.eo : a.eo - b.eo));
  }

  const capMul = allowTc ? 3 : 2;
  let bestXI: Cand[] | null = null;
  let bestCapId: number | null = null;
  let bestScore = wantMin ? -Infinity : Infinity;

  for (const [ng, nd, nm, nf] of FORMATIONS) {
    if (byPos[1].length < ng || byPos[2].length < nd || byPos[3].length < nm || byPos[4].length < nf)
      continue;
    const xi = [
      ...byPos[1].slice(0, ng),
      ...byPos[2].slice(0, nd),
      ...byPos[3].slice(0, nm),
      ...byPos[4].slice(0, nf),
    ];
    if (xi.length !== 11) continue;

    let cap = xi[0];
    let capGain = wantMin ? -Infinity : Infinity;
    for (const p of xi) {
      const gain = Math.min(capMul, p.eo) - Math.min(1, p.eo);
      if (wantMin ? gain > capGain : gain < capGain) {
        capGain = gain;
        cap = p;
      }
    }
    let cover = 0;
    for (const p of xi) {
      const mul = p.pid === cap.pid ? capMul : 1;
      cover += Math.min(mul, p.eo);
    }
    if (wantMin ? cover > bestScore : cover < bestScore) {
      bestScore = cover;
      bestXI = xi;
      bestCapId = cap.pid;
    }
  }
  if (!bestXI) {
    const sorted = squad.slice().sort((a, b) => (wantMin ? b.eo - a.eo : a.eo - b.eo));
    bestXI = sorted.slice(0, Math.min(11, sorted.length));
    bestCapId = bestXI[0]?.pid ?? null;
  }

  const xiSet = new Set(bestXI.map((p) => p.pid));
  const danger = sumXDanger(predictedEos, (pid) => {
    if (!xiSet.has(pid)) return 0;
    return pid === bestCapId ? capMul : 1;
  });

  return { danger, squadSize: squad.length, capMul };
}

export function estimateMinXDanger(opts: Parameters<typeof estimateXDangerBound>[0]) {
  const r = estimateXDangerBound({ ...opts, mode: 'min' });
  return r ? { minDanger: r.danger, squadSize: r.squadSize, capMul: r.capMul } : null;
}

export function estimateMaxXDanger(opts: Parameters<typeof estimateXDangerBound>[0]) {
  const r = estimateXDangerBound({ ...opts, mode: 'max' });
  return r ? { maxDanger: r.danger, squadSize: r.squadSize, capMul: r.capMul } : null;
}

export function capFromSnapshot(snap: PlannerSnapshot | null | undefined): number | null {
  if (!snap) return null;
  if (snap.captain != null) return Number(snap.captain);
  if (snap.cap != null) return Number(snap.cap);
  const arr = Array.isArray(snap.epicks) ? snap.epicks : null;
  return arr && arr.length ? Number(arr[arr.length - 1]) : null;
}

export function ensureCapViceValid(weekObj: WeekState | null | undefined): WeekState | null | undefined {
  if (!weekObj) return weekObj;
  const picks = Array.isArray(weekObj.picks) ? weekObj.picks : [];
  const xi = picks.slice(0, 11);
  if (xi.length === 0) return weekObj;

  const defaultCap = xi[xi.length - 1];
  let cap = weekObj.cap ?? defaultCap;
  let vice = weekObj.vice ?? [...xi].reverse().find((p) => p !== cap) ?? null;

  if (cap == null || !xi.includes(cap)) cap = defaultCap;
  if (vice == null || cap === vice) {
    const alt = [...xi].reverse().find((p) => p !== cap);
    vice = alt ?? xi[0];
  }

  return { ...weekObj, cap, vice };
}

export function netImpact(
  base: {
    picks: number[];
    bank: number;
    bought?: Record<string | number, number>;
    sellOverrides?: Record<string | number, number>;
  },
  finalPicks: number[],
  costsMap: Record<string | number, number> | undefined
) {
  const baseSet = new Set(base.picks);
  const finalSet = new Set(finalPicks);

  const ins: number[] = [];
  const outs: number[] = [];

  for (const p of finalSet) if (!baseSet.has(p)) ins.push(p);
  for (const p of baseSet) if (!finalSet.has(p)) outs.push(p);

  let spend = 0;
  for (const pid of ins) spend += Number(costsMap?.[pid] || 0);
  let receive = 0;
  for (const pid of outs) {
    const bv = Number(base.bought?.[pid] || 0);
    const now = Number(costsMap?.[pid] || 0);
    const override = base.sellOverrides?.[pid];
    const sell = typeof override === 'number' ? override : sellPrice(now, bv);
    receive += sell;
  }
  const delta = spend - receive;

  const boughtNext = { ...(base.bought || {}) };
  for (const pid of outs) delete boughtNext[pid];
  for (const pid of ins) boughtNext[pid] = Number(costsMap?.[pid] || 0);

  const sellOverridesNext = { ...(base.sellOverrides || {}) };
  for (const pid of outs) delete sellOverridesNext[pid];

  return {
    used: ins.length,
    ins,
    outs,
    bankAfter: base.bank - delta,
    boughtNext,
    sellOverridesNext,
  };
}

export function seedFromSnapshot(snap: PlannerSnapshot): { weeks: WeeksMap; gw: number } {
  const base = Number(snap?.base_gw || snap?.gw || snap?.start_gw || 1);
  const stateWeek: WeekState = {
    picks: (snap?.picks || []).slice(),
    bank: Number(snap?.bank || 0),
    ft: Number(snap?.FT || 1),
    chip: null,
    transfers: [],
    hits: 0,
    used: 0,
    newIns: [],
    bought: { ...(snap?.bought_values || {}) },
    sellOverrides: {},
    cap: snap?.captain || snap?.cap || null,
    vice: snap?.vice || null,
    __preFH__: null,
  };
  return { weeks: { [base]: stateWeek }, gw: base };
}

/**
 * Core recompute with bank overrides and chip half-seasons.
 * GW1: unlimited FT; only BB/TC. GW2 always 1 FT.
 */
export function recomputeAll(
  inputWeeks: WeeksMap | null | undefined,
  snap: PlannerSnapshot | null | undefined,
  pinfo: PlayersInfo | null | undefined,
  bankOv: Record<number | string, number> | null | undefined = {}
): WeeksMap {
  if (!snap) return inputWeeks || {};
  const costsMap = pinfo?.costs || {};
  const startGw = Number(snap.base_gw || snap.gw || snap.start_gw || 1);
  const ov = bankOv || {};
  const keys = keysNum(inputWeeks || {});
  const lastGw = keys.length ? Math.max(...keys) : startGw;

  let carry = {
    picks: (snap.picks || []).slice(),
    bank: Number(snap.bank || 0),
    ft:
      startGw === 1
        ? Number.POSITIVE_INFINITY
        : startGw === 2
          ? 1
          : Number(snap.FT || 1),
    bought: { ...(snap.bought_values || {}) } as Record<string | number, number>,
    sellOverrides: {} as Record<string | number, number>,
    cap: capFromSnapshot(snap),
    vice: (snap.vice as number | null) || null,
  };

  const out: WeeksMap = {};
  const usedFirst = new Set<string>();
  const usedSecond = new Set<string>();

  for (let g = startGw; g <= lastGw; g++) {
    const prevUserWeek = (inputWeeks?.[g] || {}) as Partial<WeekState>;
    const overridesThisWeek = {
      ...(carry.sellOverrides || {}),
      ...(prevUserWeek.sellOverrides || {}),
    };

    let base = {
      picks: carry.picks.slice(),
      bank: carry.bank,
      ft: g === 1 ? Number.POSITIVE_INFINITY : g === 2 ? 1 : carry.ft,
      bought: { ...carry.bought },
      sellOverrides: overridesThisWeek,
      cap: carry.cap,
      vice: carry.vice,
    };

    let chip = (prevUserWeek.chip || null) as ChipCode;
    if (g === 1 && chip && chip !== 'bboost' && chip !== '3xc') {
      chip = null;
    }
    if (chip) {
      if (g >= 20) {
        if (usedSecond.has(chip)) chip = null;
        else usedSecond.add(chip);
      } else {
        if (usedFirst.has(chip)) chip = null;
        else usedFirst.add(chip);
      }
    }

    const tCollapsed = collapseTransfers(prevUserWeek.transfers || []);
    const seqPicks = applyTransfersToBase(base, tCollapsed);
    const finalPicks =
      Array.isArray(prevUserWeek.picks) && prevUserWeek.picks.length
        ? applyTransfersToUserOrder(prevUserWeek.picks, tCollapsed)
        : seqPicks.slice();

    const hasOv = Object.prototype.hasOwnProperty.call(ov || {}, g);
    const ovVal = hasOv ? Number((ov as Record<number, number>)[g]) : NaN;
    if (hasOv && Number.isFinite(ovVal)) {
      base = { ...base, bank: ovVal };
    }

    const { used, ins, bankAfter, boughtNext, sellOverridesNext } = netImpact(
      base,
      finalPicks,
      costsMap
    );
    const bankFinal = bankAfter;

    const hits =
      g === 1 || chip === 'freehit' || chip === 'wildcard'
        ? 0
        : Math.max(0, used - (Number.isFinite(base.ft) ? base.ft : 0)) * HIT_COST;

    const gwStart = prevUserWeek.__gwStart__ || {
      picks: base.picks.slice(),
      bank: base.bank,
      ft: base.ft,
      bought: { ...base.bought },
      sellOverrides: { ...base.sellOverrides },
      cap: base.cap,
      vice: base.vice,
    };

    const preFH = chip === 'freehit' ? gwStart : null;

    const weekObj = ensureCapViceValid({
      picks: finalPicks,
      bank: bankFinal,
      ft: base.ft,
      chip: chip || null,
      transfers: tCollapsed,
      used,
      hits,
      newIns: ins.slice(),
      bought: boughtNext,
      sellOverrides: sellOverridesNext,
      cap: prevUserWeek.cap ?? base.cap,
      vice: prevUserWeek.vice ?? base.vice,
      __preFH__: preFH,
      __gwStart__: prevUserWeek.__gwStart__ || gwStart,
    }) as WeekState;

    out[g] = weekObj;

    const ftNext = g === 1 ? 1 : nextFT(base.ft, used, chip);
    if (chip === 'freehit') {
      const snapBase = base;
      carry = {
        picks: snapBase.picks.slice(),
        bank: snapBase.bank,
        ft: ftNext,
        bought: { ...snapBase.bought },
        sellOverrides: { ...snapBase.sellOverrides },
        cap: snapBase.cap,
        vice: snapBase.vice,
      };
    } else {
      carry = {
        picks: finalPicks.slice(),
        bank: bankFinal,
        ft: ftNext,
        bought: { ...boughtNext },
        sellOverrides: { ...sellOverridesNext },
        cap: weekObj.cap,
        vice: weekObj.vice,
      };
    }
  }
  return out;
}

export function isValidXI(
  nextXI: number[],
  types: Record<string | number, number> | undefined
): boolean {
  const c: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const p of nextXI) c[types?.[p] || 0] = (c[types?.[p] || 0] || 0) + 1;
  return c[1] === 1 && c[2] >= 3 && c[3] >= 2 && c[4] >= 1 && nextXI.length === 11;
}

export function teamCounts(
  picks: number[],
  teamOf: (pid: number) => string | null
): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of picks) {
    const t = teamOf(p);
    if (!t) continue;
    m.set(t, (m.get(t) || 0) + 1);
  }
  return m;
}

export function rowsForDisplay(
  picks: number[],
  chip: ChipCode,
  types: Record<string | number, number> | undefined
) {
  if (chip === 'bboost') {
    const gks = picks.filter((p) => types?.[p] === 1);
    const defs = picks.filter((p) => types?.[p] === 2).slice(0, 5);
    const mids = picks.filter((p) => types?.[p] === 3).slice(0, 5);
    const fwds = picks.filter((p) => types?.[p] === 4).slice(0, 3);
    return { gkRow: gks, defRow: defs, midRow: mids, fwdRow: fwds, benchRow: [] as number[], benchBoostOn: true };
  }
  return {
    gkRow: picks.slice(0, 11).filter((p) => types?.[p] === 1),
    defRow: picks.slice(0, 11).filter((p) => types?.[p] === 2),
    midRow: picks.slice(0, 11).filter((p) => types?.[p] === 3),
    fwdRow: picks.slice(0, 11).filter((p) => types?.[p] === 4),
    benchRow: picks.slice(11),
    benchBoostOn: false,
  };
}

export function exposureMulFor(
  pid: number,
  xiSet: Set<number>,
  capId: number | null,
  tcOn: boolean
): number {
  if (!xiSet.has(pid)) return 0;
  if (capId != null && pid === capId) return tcOn ? 3 : 2;
  return 1;
}

export function displayMoney(tenths: number): string {
  return `£${(Number(tenths || 0) / 10).toFixed(1)}m`;
}

export function chipLabel(code: ChipCode): string {
  if (!code) return 'No Chip';
  const map: Record<string, string> = {
    freehit: 'Free Hit',
    wildcard: 'Wildcard',
    bboost: 'Bench Boost',
    '3xc': 'Triple Captain',
  };
  return map[code] || code;
}

export interface PlanMeta {
  id: string;
  name: string;
  createdAt: number;
}

export function makePlanId(): string {
  return `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ---------- stat metadata (ported from mobile planner) ----------

export const POS_NAME: Record<number, string> = { 1: 'GK', 2: 'DEF', 3: 'MID', 4: 'FWD' };

export const EXT_HIDE_KEYS = new Set([
  'id', 'element', 'web_name', 'first_name', 'second_name', 'photo', 'team', 'team_code',
  'known_name', 'knownName', 'name',
  'can_select', 'can_transact', 'code', 'cost_change_event_fall', 'cost_change_start_fall',
  'removed', 'special', 'status', 'news', 'news_added', 'value_form', 'value_season',
  'has_temporary_code', 'birth_date', 'opta_code', 'region',
  'chance_of_playing_next_round', 'chance_of_playing_this_round',
  'corners_and_indirect_freekicks_order', 'corners_and_indirect_freekicks_text',
  'direct_freekicks_order', 'direct_freekicks_text', 'penalties_order', 'penalties_text',
  'element_type', 'in_dreamteam', 'dreamteam_count', 'squad_number', 'team_join_date',
]);

/** Numeric (or numeric string), not hidden, and not a "*rank*" field. */
export function isRankableExtKey(k: string, v: unknown): boolean {
  if (EXT_HIDE_KEYS.has(k)) return false;
  if (/rank/i.test(k)) return false;
  return Number.isFinite(Number(v));
}

export function isPer90Key(key = ''): boolean {
  const k = String(key).toLowerCase();
  return (
    /\/90$/.test(k) ||
    /(?:^|_)(?:per)?90$/.test(k) ||
    /(?:^|_)p90$/.test(k) ||
    (/90$/.test(k) && /[a-z]/.test(k))
  );
}

export function getMinutesExt(pid: number, ext: Record<string, unknown> | null | undefined): number {
  const row = (ext?.[String(pid)] ?? ext?.[pid]) as Record<string, unknown> | undefined;
  const m = Number(row?.minutes ?? 0);
  return Number.isFinite(m) ? m : 0;
}

export function isPercentishKey(key = ''): boolean {
  return key === 'selected_by_percent' || /ownership|tsb|percent|pct/i.test(String(key || ''));
}

/** Long, human label for a stat key. */
export function prettyStatName(k = ''): string {
  const raw = String(k || '');
  const lower = raw.toLowerCase();
  const map: Record<string, string> = {
    costs: 'Price',
    css: 'Clean Sheets',
    forms: 'Form',
    rcs: 'Red Cards',
    ycs: 'Yellow Cards',
  };
  if (map[lower]) return map[lower];

  const hasDigit = /\d/.test(raw);
  const has90 = (raw.match(/\d+/g) || []).some((n) => Number(n) === 90);
  let lbl = raw
    .replace(/_/g, ' ')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/(?:^|\s)\S/g, (c) => c.toUpperCase())
    .replace(/\bPpg\b/, 'Pts/G')
    .replace(/\bXg\b/, 'xG')
    .replace(/\bExpected Goals\b/, 'xG')
    .replace(/\bExpected Goal\b/, 'xG')
    .replace(/\bExpected Assists\b/, 'xA')
    .replace(/\bExpected Assist\b/, 'xA')
    .replace(/\bEp\b/, 'Expected points')
    .replace(/\bXa\b/, 'xA')
    .replace(/\bEvent\b/, 'GW')
    .replace(/\bDefensive Contribution\b/, 'DEFCON')
    .replace(/\bTsb\b/, 'Tsb%');
  if (hasDigit && !has90 && !/ownership/i.test(lbl)) lbl = `${lbl} Ownership`;
  return lbl;
}

const SHORT_LABELS: Record<string, string> = {
  total_points: 'Pts',
  minutes: 'Min',
  goals_scored: 'G',
  assists: 'A',
  clean_sheets: 'CS',
  goals_conceded: 'GC',
  saves: 'Sv',
  bonus: 'Bon',
  bps: 'BPS',
  yellow_cards: 'YC',
  red_cards: 'RC',
  own_goals: 'OG',
  penalties_saved: 'PS',
  penalties_missed: 'PM',
  expected_goals: 'xG',
  expected_assists: 'xA',
  expected_goal_involvements: 'xGI',
  expected_goals_conceded: 'xGC',
  points_per_game: 'PPG',
  value_form: 'VF',
  value_season: 'VS',
  selected_by_percent: 'Sel%',
  form: 'Form',
  ict_index: 'ICT',
  now_cost: '£',
  nowcost: '£',
  cost_change_event: '£Δ',
  cost_change_event_fall: '£∇',
  cost_change_start: '£Δs',
  cost_change_start_fall: '£∇s',
  predicted_eo: 'xEO',
};

/** Ultra-short column header for a stat key. */
export function shortHeaderFor(key: string): string {
  if (!key) return '';
  if (/^now_?cost$/i.test(key)) return '£';
  const hit = SHORT_LABELS[key] || SHORT_LABELS[key.toLowerCase()];
  if (hit) return hit;

  const words = String(key).replace(/_/g, ' ').split(' ').filter(Boolean);
  if (words.length === 1) {
    const w = words[0];
    const caps = w.replace(/[a-z]/g, '');
    if (caps.length >= 2) return caps.slice(0, 4);
    const digits = w.replace(/\D/g, '');
    if (digits) return (w[0] || '').toUpperCase() + digits.slice(0, 2);
    return w.slice(0, 3).toUpperCase();
  }
  return words.map((w) => (w[0] || '').toUpperCase()).join('').slice(0, 4);
}

export function friendlyLabelForStat(key: string): string {
  if (!key) return '';
  if (/^now_?cost$/i.test(key)) return 'Price';
  if (key === 'total_points') return 'Total points';
  if (key === 'predicted_eo') return 'xEO';
  const s = String(key).replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const TOP_KEY_ALIASES: Record<string, string[]> = {
  'now cost': ['now_cost', 'cost', 'price'],
  goals: ['goals_scored', 'goals'],
  assists: ['assists'],
  'total points': ['total_points'],
  form: ['form'],
  'defcon per 90': ['defcon_per90', 'defcon90', 'defcon_per_90', 'defensive_contribution_per_90'],
  defcon: ['defcon', 'defensive_contribution'],
  'expected goals per 90': ['xg_per90', 'xg90', 'expected_goals_per90', 'expected_goals_per_90'],
  'expected assists per 90': ['xa_per90', 'xa90', 'expected_assists_per90', 'expected_assists_per_90'],
  minutes: ['minutes'],
  bonus: ['bonus'],
  starts: ['starts'],
  threat: ['threat'],
  'ict index': ['ict_index', 'ict'],
  'clean sheet': ['clean_sheets', 'clean_sheet'],
};

const TOP_ORDER = [
  'total points', 'now cost', 'goals', 'assists', 'form',
  'defcon per 90', 'defcon', 'expected goals per 90', 'expected assists per 90',
  'minutes', 'bonus', 'starts', 'threat', 'ict index', 'clean sheet',
];

export interface StatDef {
  key: string;
  label: string;
  format?: (v: unknown) => string;
}

const formatEoPct = (v: unknown): string => {
  const n = Number(v);
  if (v == null || !Number.isFinite(n) || n < 0) return '—';
  return `${n > 0 ? Math.round(n) : n.toFixed(1)}%`;
};

const formatPriceTenths = (v: unknown): string => {
  const n = Number(v);
  return Number.isFinite(n) ? `£${(n / 10).toFixed(1)}` : '—';
};

/** All numeric keys present in extended_api, ordered with the "top stats" first. */
export function buildStatDefs(extendedInfo: Record<string, unknown> | null | undefined): StatDef[] {
  const keysSet = new Set<string>();
  for (const row of Object.values(extendedInfo || {})) {
    if (!row || typeof row !== 'object') continue;
    for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
      if (isRankableExtKey(k, v)) keysSet.add(k);
    }
  }

  if (!keysSet.size) {
    return [
      { key: 'now_cost', label: friendlyLabelForStat('now_cost'), format: formatPriceTenths },
      { key: 'predicted_eo', label: friendlyLabelForStat('predicted_eo'), format: formatEoPct },
    ];
  }

  const aliasOf = (k: string): string | null => {
    const lower = String(k || '').toLowerCase();
    for (const canon of Object.keys(TOP_KEY_ALIASES)) {
      if (TOP_KEY_ALIASES[canon].some((a) => a.toLowerCase() === lower)) return canon;
    }
    return null;
  };
  const percentLike = (key = '') => /\d/.test(key) || /ownership|tsb|pct|percent/i.test(key);

  const topKeys: { k: string; canon: string }[] = [];
  const restKeys: string[] = [];
  for (const k of keysSet) {
    const canon = aliasOf(k);
    if (canon && TOP_ORDER.includes(canon)) topKeys.push({ k, canon });
    else restKeys.push(k);
  }
  topKeys.sort((a, b) => TOP_ORDER.indexOf(a.canon) - TOP_ORDER.indexOf(b.canon));

  const ordered = topKeys
    .map((t) => t.k)
    .concat(
      restKeys.filter((k) => !percentLike(k)).sort(),
      restKeys.filter((k) => percentLike(k)).sort()
    );

  if (!ordered.includes('now_cost')) ordered.unshift('now_cost');
  if (!ordered.includes('predicted_eo')) {
    const tpIdx = ordered.indexOf('total_points');
    ordered.splice(tpIdx >= 0 ? tpIdx + 1 : 1, 0, 'predicted_eo');
  }

  return ordered.map((k) => ({
    key: k,
    label: friendlyLabelForStat(k),
    format:
      k === 'predicted_eo'
        ? formatEoPct
        : /^now_?cost$/i.test(k) || /price/i.test(k)
          ? formatPriceTenths
          : undefined,
  }));
}

/** Cell formatting for the all-players stats table. */
export function formatStatCell(key: string, rawV: unknown): string {
  if (rawV == null || rawV === '') return '—';
  if (/^now_?cost$/i.test(key) || /price/i.test(key)) {
    const v = Number(rawV);
    if (!Number.isFinite(v)) return '—';
    const tenths = /^now_?cost$/i.test(key) ? v : v * 10;
    return `£${(tenths / 10).toFixed(1)}`;
  }
  if (isPercentishKey(key)) {
    const v = Number(rawV);
    return Number.isFinite(v) ? `${v.toFixed(1)}%` : '—';
  }
  const v = Number(rawV);
  if (!Number.isFinite(v)) return String(rawV ?? '—');
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(2).replace(/\.00$/, '.0').replace(/\.0$/, '');
}
