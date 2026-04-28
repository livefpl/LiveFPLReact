/**
 * What-If Simulator service
 * Port of mobile whatif.js logic for rank estimation and fake-event scoring
 */

// Scoring constants (FPL rules)
export const csPoints = (t: number) => (t === 1 || t === 2 ? 4 : t === 3 ? 1 : 0);
export const goalPoints = (t: number) => (t === 4 ? 4 : t === 3 ? 5 : 6);
export const gcPenalty = (conceded: number, t: number) =>
  t === 1 || t === 2 ? -Math.floor((Number(conceded) || 0) / 2) : 0;
export const minutesPts = (mins: number) => (mins >= 60 ? 2 : mins > 0 ? 1 : 0);

export const TYPE_LABEL: Record<number, string> = { 1: 'GK', 2: 'DEF', 3: 'MID', 4: 'FWD' };

// EO attenuation for stacked positive returns
const DECAY_START_AT_PTS = 11;
const DECAY_PER_POINT = 0.02;
const SATURATE_K = 30;
const SAFE_CLAMP_FIRST_RETURN = true;

/**
 * EO → effective multiplier for field delta (EO attenuation on stacked positive returns)
 */
export function effectiveEOMult(eoPercent: number, posPtsSoFar: number, delta: number): number {
  const raw = Math.max(0, Number(eoPercent) || 0) / 100; // 0..3
  if (!(delta > 0)) return Math.min(3, raw);

  const ownPart = Math.min(raw, 1);
  const extraPart = Math.max(0, raw - 1);

  const overPts = Math.max(0, Number(posPtsSoFar || 0) - DECAY_START_AT_PTS);
  if (overPts <= 0) return Math.min(3, raw);

  const pow = 1 + DECAY_PER_POINT * overPts;
  const baseEff = ownPart === 0 ? 0 : 1 - Math.pow(1 - ownPart, pow);
  const scale = ownPart > 0 ? baseEff / ownPart : 1;
  const eff = baseEff + extraPart * scale;
  return Math.min(3, Math.max(0, eff));
}

export function clampSafeEOMult(eoEff: number, delta: number, posPtsSoFar: number, myMul: number): number {
  if (SAFE_CLAMP_FIRST_RETURN && delta > 0 && posPtsSoFar === 0 && myMul > 0) {
    return Math.min(eoEff, myMul);
  }
  return eoEff;
}

export function saturateNetDelta(net: number): number {
  return Math.sign(net) * (SATURATE_K * (1 - Math.exp(-Math.abs(net) / SATURATE_K)));
}

/** Fetch counter JSON for rank estimation */
export async function fetchCounter(gw: number): Promise<Record<string, number>> {
  try {
    const res = await fetch(`https://livefpl.us/${gw}/counter_${gw}.json`, { cache: 'no-store' });
    if (!res.ok) return {};
    const json = await res.json();
    return typeof json === 'object' && json !== null ? json : {};
  } catch {
    return {};
  }
}

export interface CounterRanker {
  rankAt: (t: number) => number;
  rankAtFrac: (t: number, frac?: number) => number;
  rankAtSmooth: (x: number, frac?: number) => number;
  totals: number[];
  counts: number[];
  greater: number[];
  N: number;
}

/** Build ranker from counter object { totalPoints: count, ... } */
export function buildCounterRanker(counterObj: Record<string, number>): CounterRanker {
  const pairs = Object.entries(counterObj)
    .map(([k, v]) => [Number(k), Number(v) || 0] as const)
    .filter(([t, c]) => Number.isFinite(t) && c > 0)
    .sort((a, b) => a[0] - b[0]);

  const totals = pairs.map((p) => p[0]);
  const counts = pairs.map((p) => p[1]);
  const N = counts.reduce((s, c) => s + c, 0);

  const greater = new Array(totals.length).fill(0);
  for (let i = totals.length - 2; i >= 0; i--) {
    greater[i] = greater[i + 1] + counts[i + 1];
  }

  const lb = (arr: number[], x: number) => {
    let lo = 0,
      hi = arr.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (arr[m] < x) lo = m + 1;
      else hi = m;
    }
    return lo;
  };

  const rankAtFrac = (t: number, frac = 0.5): number => {
    if (!totals.length) return 1;
    const T = Math.round(Number(t) || 0);
    let i = lb(totals, T);
    if (i === totals.length) i = totals.length - 1;
    if (totals[i] !== T && i > 0 && Math.abs(totals[i - 1] - T) <= Math.abs(totals[i] - T)) i--;

    const tie = counts[i] || 1;
    const higher = greater[i] || 0;
    const ff = Math.max(0, Math.min(0.999999, Number(frac) || 0));
    const within = Math.floor(ff * tie);
    return 1 + higher + within;
  };

  const rankAtSmooth = (x: number, frac = 0.5): number => {
    if (!totals.length) return 1;
    const rx = Math.round(x);
    if (Math.abs(x - rx) < 1e-6) return rankAtFrac(rx, frac);
    if (x <= totals[0] + 1e-6) return rankAtFrac(totals[0], frac);
    if (x >= totals[totals.length - 1] - 1e-6) return rankAtFrac(totals[totals.length - 1], frac);

    let i = lb(totals, x);
    if (i <= 0) i = 1;
    const loT = totals[i - 1];
    const hiT = totals[i];
    const loR = rankAtFrac(loT, frac);
    const hiR = rankAtFrac(hiT, frac);
    const w = (x - loT) / (hiT - loT);
    return Math.round(loR + w * (hiR - loR));
  };

  const rankAt = (t: number) => rankAtFrac(t, 0.5);

  return { rankAt, rankAtFrac, rankAtSmooth, totals, counts, greater, N };
}
