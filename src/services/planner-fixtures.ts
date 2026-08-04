/**
 * FDR / fixture helpers for planner UI.
 */

import { shortFixture, textColorForRgb, tinyFixture } from './planner-engine';

const FALLBACK_PALETTE: Record<number, [number, number, number]> = {
  1: [26, 171, 79],
  2: [104, 197, 119],
  3: [196, 196, 196],
  4: [247, 180, 83],
  5: [220, 60, 60],
};

export function colorForRating(
  d: number,
  ratingRgbFromBase?: Record<number, [number, number, number]>
): { bg: string; fg: string; rgb: [number, number, number] } {
  const fromBase = ratingRgbFromBase?.[d];
  if (Array.isArray(fromBase) && fromBase.length === 3) {
    const [r, g, b] = fromBase;
    return { bg: `rgb(${r},${g},${b})`, fg: textColorForRgb(r, g, b), rgb: [r, g, b] };
  }
  const [r, g, b] = FALLBACK_PALETTE[d] || [196, 196, 196];
  return { bg: `rgb(${r},${g},${b})`, fg: textColorForRgb(r, g, b), rgb: [r, g, b] };
}

export function buildRatingRgbFromBase(
  fdrRatingsBase: Record<string, unknown> | null | undefined
): Record<number, [number, number, number]> {
  const out: Record<number, [number, number, number]> = {};
  for (const k of Object.keys(fdrRatingsBase || {})) {
    const v = fdrRatingsBase![k];
    if (!Array.isArray(v)) continue;
    const d = Number(v[0]);
    const rgb = v[1];
    if (d >= 1 && d <= 5 && Array.isArray(rgb) && rgb.length === 3) {
      if (!out[d]) out[d] = rgb as [number, number, number];
    }
  }
  return out;
}

export function getRatingAndColor(
  label: string,
  opts: {
    fdrLiveDraft?: Record<string, number> | null;
    fdrOverrides?: Record<string, number>;
    useCustomFdr?: boolean;
    fdrRatingsBase?: Record<string, unknown> | null;
    ratingRgbFromBase?: Record<number, [number, number, number]>;
  }
): { d: number; color: string; text: string; rgb: [number, number, number] } {
  const { fdrLiveDraft, fdrOverrides, fdrRatingsBase, ratingRgbFromBase } = opts;

  const dLive = fdrLiveDraft != null ? Number(fdrLiveDraft[label]) : NaN;
  if (dLive >= 1 && dLive <= 5) {
    const { bg, fg, rgb } = colorForRating(dLive, ratingRgbFromBase);
    return { d: dLive, color: bg, text: fg, rgb };
  }

  const dOver = Number(fdrOverrides?.[label]);
  if (dOver >= 1 && dOver <= 5) {
    const { bg, fg, rgb } = colorForRating(dOver, ratingRgbFromBase);
    return { d: dOver, color: bg, text: fg, rgb };
  }

  const base = fdrRatingsBase?.[label];
  if (base && Array.isArray(base)) {
    const d = Array.isArray(base) ? Number(base[0]) : 3;
    const rgb = (Array.isArray(base[1]) ? base[1] : [196, 196, 196]) as [number, number, number];
    const [r, g, b] = rgb;
    return {
      d: Number.isFinite(d) ? d : 3,
      color: `rgb(${r},${g},${b})`,
      text: textColorForRgb(r, g, b),
      rgb,
    };
  }

  const { bg, fg, rgb } = colorForRating(3, ratingRgbFromBase);
  return { d: 3, color: bg, text: fg, rgb };
}

export interface FixtureChip {
  label: string;
  color: string;
  textColor: string;
}

export interface GwFixtures {
  gw: number;
  fixtures: FixtureChip[];
  isBlank: boolean;
}

export function nextFixtures(
  pid: number,
  startGw: number,
  opts: {
    fdr: unknown;
    teamNameByPid: Record<string | number, string> | undefined;
    getColor: (label: string) => { color: string; text: string };
    take?: number;
  }
): GwFixtures[] {
  const teamName = opts.teamNameByPid?.[pid] || opts.teamNameByPid?.[String(pid)];
  if (!teamName || !opts.fdr || typeof opts.fdr !== 'object') return [];
  const perGw = (opts.fdr as Record<string, unknown[][]>)[teamName] || [];
  const startIdx = Math.max(0, startGw - 1);
  const take = opts.take ?? 5;
  const out: GwFixtures[] = [];

  for (let gi = startIdx; gi < perGw.length && out.length < take; gi++) {
    const gwFixtures = (perGw[gi] || []) as unknown[];
    if (!gwFixtures.length) {
      out.push({ gw: gi + 1, fixtures: [], isBlank: true });
    } else {
      const fixtures = gwFixtures.map((entry) => {
        const label = Array.isArray(entry) ? String(entry[0]) : String(entry);
        const { color, text } = opts.getColor(label);
        return { label, color, textColor: text };
      });
      out.push({ gw: gi + 1, fixtures, isBlank: false });
    }
  }
  return out;
}

export function fixtureLabelForGw(
  pid: number,
  forGw: number,
  opts: Parameters<typeof nextFixtures>[2]
): string {
  const arr = nextFixtures(pid, forGw, opts);
  const x = arr.find((e) => e.gw === forGw);
  if (!x) return '';
  if (x.isBlank) return 'BGW';
  return x.fixtures.map((f) => shortFixture(f.label)).join(' / ');
}

export function tinyFixtureLabel(
  pid: number,
  forGw: number,
  opts: Parameters<typeof nextFixtures>[2]
): string {
  const arr = nextFixtures(pid, forGw, { ...opts, take: 1 });
  const x = arr[0];
  if (!x) return '';
  if (x.isBlank) return '—';
  return x.fixtures.map((f) => tinyFixture(f.label)).join('/');
}

export { shortFixture, tinyFixture };
