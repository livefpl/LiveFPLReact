/**
 * Prices API service – same endpoint as mobile app (livefpl.us/api/prices.json).
 * Transforms raw response to PricePlayer / SummaryPlayer shape for the web UI.
 */

import type { PricePlayer, SummaryPlayer } from '@/data/prices-data';

const PRICES_API_URL = 'https://livefpl.us/api/prices.json';

export interface RawPriceEntry {
  name?: string;
  team?: string;
  progress?: number;
  progress_tonight?: number;
  per_hour?: number;
  cost?: number;
  team_code?: number;
  type?: string;
  type_code?: number;
}

export type RawPricesResponse = Record<string, RawPriceEntry>;

/** Bucket from mobile getPredictionBucket(progress_tonight, per_hour) */
export type PredictionBucket =
  | 'tonight_up'
  | 'tonight_down'
  | 'tomorrow_up'
  | 'tomorrow_down'
  | '2days_up'
  | '2days_down'
  | 'later';

export function getPredictionBucket(val: number, perHour: number): PredictionBucket {
  const in1d = val + perHour * 24;
  const in2d = val + perHour * 48;
  if (val >= 1) return 'tonight_up';
  if (val <= -1) return 'tonight_down';
  if (in1d >= 1) return 'tomorrow_up';
  if (in1d <= -1) return 'tomorrow_down';
  if (in2d >= 1) return '2days_up';
  if (in2d <= -1) return '2days_down';
  return 'later';
}

/**
 * Hybrid bucket: use API progress_tonight for "tonight"; then project from there for tomorrow/2 days.
 * - Tonight: API's progressTonight (prediction at next deadline).
 * - Tomorrow: progressTonight + 24 * perHour (where we'll be 24h after tonight's deadline).
 * - 2 days: progressTonight + 48 * perHour.
 */
export function getPredictionBucketHybrid(
  progressTonight: number,
  _progress: number,
  perHour: number,
  _hoursUntilDeadline: number
): PredictionBucket {
  if (progressTonight >= 1) return 'tonight_up';
  if (progressTonight <= -1) return 'tonight_down';
  const atTomorrow = progressTonight + 24 * perHour;
  if (atTomorrow >= 1) return 'tomorrow_up';
  if (atTomorrow <= -1) return 'tomorrow_down';
  const at2days = progressTonight + 48 * perHour;
  if (at2days >= 1) return '2days_up';
  if (at2days <= -1) return '2days_down';
  return 'later';
}

export function bucketToTimeframe(bucket: PredictionBucket): string {
  if (bucket === 'tonight_up' || bucket === 'tonight_down') return 'Tonight';
  if (bucket === 'tomorrow_up' || bucket === 'tomorrow_down') return 'Tomorrow';
  if (bucket === '2days_up' || bucket === '2days_down') return '2 days';
  return '>2 days';
}

export interface TransformedPrices {
  players: PricePlayer[];
  summaryRisesAlready: SummaryPlayer[];
  summaryRisesProjected: SummaryPlayer[];
  summaryFallsAlready: SummaryPlayer[];
  summaryFallsProjected: SummaryPlayer[];
  /** Mobile-style: predicted to rise tonight (bucket tonight_up) */
  summaryPredictedRises: SummaryPlayer[];
  /** Mobile-style: predicted to fall tonight (bucket tonight_down) */
  summaryPredictedFalls: SummaryPlayer[];
  /** Mobile-style: maybe rise (95% ≤ prediction < 100%) */
  summaryMaybeRises: SummaryPlayer[];
  /** Mobile-style: maybe fall (-100% < prediction ≤ -95%) */
  summaryMaybeFalls: SummaryPlayer[];
}

function rawToPlayer(elStr: string, p: RawPriceEntry): PricePlayer & { bucket: PredictionBucket } {
  const id = Number(elStr);
  const progress = Number(p.progress ?? 0);
  const progressTonight = Number(p.progress_tonight ?? 0);
  const perHour = Number(p.per_hour ?? 0);
  const bucket = getPredictionBucket(progressTonight, perHour);
  const cost = Number(p.cost ?? 0);
  const teamCode = Number(p.team_code ?? 0);
  const type = String(p.type ?? '');
  const pos = type === 'FWD' ? 'FW' : type || '';

  return {
    id,
    name: String(p.name ?? ''),
    team: String(p.team ?? ''),
    teamId: teamCode,
    pos: pos || 'MID',
    price: cost,
    progressNow: progress * 100,
    prediction: progressTonight * 100,
    progressPerHr: perHour * 100,
    timeframe: bucketToTimeframe(bucket),
    isRiser: progressTonight > 0,
    bucket,
  };
}

function toSummaryPlayer(p: PricePlayer): SummaryPlayer {
  return {
    id: p.id,
    name: p.name,
    teamId: p.teamId,
    pos: p.pos,
    price: p.price,
    prediction: p.prediction,
    progressNow: p.progressNow,
    isRiser: p.isRiser,
  };
}

export function transformPricesResponse(json: RawPricesResponse): TransformedPrices {
  const players: (PricePlayer & { bucket: PredictionBucket })[] = [];
  for (const [elStr, p] of Object.entries(json)) {
    if (!p || typeof p !== 'object') continue;
    const id = Number(elStr);
    if (!Number.isFinite(id) || id <= 0) continue;
    players.push(rawToPlayer(elStr, p));
  }

  const summaryRisesAlready: SummaryPlayer[] = [];
  const summaryRisesProjected: SummaryPlayer[] = [];
  const summaryFallsAlready: SummaryPlayer[] = [];
  const summaryFallsProjected: SummaryPlayer[] = [];
  const summaryPredictedRises: SummaryPlayer[] = [];
  const summaryPredictedFalls: SummaryPlayer[] = [];
  const summaryMaybeRises: SummaryPlayer[] = [];
  const summaryMaybeFalls: SummaryPlayer[] = [];

  const MAYBE_THRESHOLD = 95; // 95% (mobile uses 0.95 raw)

  for (const p of players) {
    const sum = toSummaryPlayer(p);
    const absProgressNow = Math.abs(p.progressNow);
    const absPrediction = Math.abs(p.prediction);
    // Already reached target = progress now abs >= 100%
    if (p.isRiser && absProgressNow >= 100) summaryRisesAlready.push(sum);
    else if (!p.isRiser && absProgressNow >= 100) summaryFallsAlready.push(sum);
    // Projected to reach target = prediction abs >= 100% but not already reached
    else if (p.isRiser && absPrediction >= 100 && absProgressNow < 100) summaryRisesProjected.push(sum);
    else if (!p.isRiser && absPrediction >= 100 && absProgressNow < 100) summaryFallsProjected.push(sum);

    // Mobile-style: predicted tonight (bucket)
    if (p.bucket === 'tonight_up') summaryPredictedRises.push(sum);
    else if (p.bucket === 'tonight_down') summaryPredictedFalls.push(sum);
    // Maybe: 95% ≤ |prediction| < 100%
    else if (p.isRiser && p.prediction >= MAYBE_THRESHOLD && p.prediction < 100) summaryMaybeRises.push(sum);
    else if (!p.isRiser && p.prediction <= -MAYBE_THRESHOLD && p.prediction > -100) summaryMaybeFalls.push(sum);
  }

  return {
    players: players.map(({ bucket: _, ...rest }) => rest),
    summaryRisesAlready,
    summaryRisesProjected,
    summaryFallsAlready,
    summaryFallsProjected,
    summaryPredictedRises,
    summaryPredictedFalls,
    summaryMaybeRises,
    summaryMaybeFalls,
  };
}

export async function fetchPrices(): Promise<TransformedPrices> {
  const res = await fetch(PRICES_API_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Prices API: ${res.status}`);
  const json: RawPricesResponse = await res.json();
  return transformPricesResponse(json);
}
