/**
 * This-GW fixture list: fixtures_names + kickoffs from livefpl.us +
 * per-side xEO + FDR-coloured team names.
 */

export type GwFixtureSort = 'time' | 'xeo';

export interface GwFixtureRow {
  id: string;
  home: string;
  away: string;
  homeId: number;
  awayId: number;
  homeXEoFrac: number;
  awayXEoFrac: number;
  xEoFrac: number;
  kickoffMs: number | null;
  kickoffIso: string | null;
  homeFdrLabel: string | null;
  awayFdrLabel: string | null;
}

export interface KickoffEntry {
  homeId: number;
  awayId: number;
  home?: string;
  away?: string;
  kickoff: string | null;
}

export interface KickoffsFile {
  updatedAt?: string | null;
  byGw?: Record<string, KickoffEntry[]>;
}

const LS_KEY = 'planner_fpl_kickoffs_v3';
const TTL_MS = 6 * 60 * 60 * 1000;
const KICKOFFS_URL = 'https://livefpl.us/fixture-kickoffs.json';

let kickoffsCache: KickoffsFile | null = null;
let kickoffsPromise: Promise<KickoffsFile> | null = null;

function idPairKey(homeId: number, awayId: number): string {
  return `${homeId}|${awayId}`;
}

function namePairKey(home: string, away: string): string {
  return `${home.trim().toLowerCase()}|${away.trim().toLowerCase()}`;
}

function readLsCache(): KickoffsFile | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { t: number; data: KickoffsFile };
    if (!parsed?.t || Date.now() - parsed.t > TTL_MS) return null;
    if (!parsed.data?.byGw || !Object.keys(parsed.data.byGw).length) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeLsCache(data: KickoffsFile) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ t: Date.now(), data }));
  } catch {
    /* ignore */
  }
}

function isUseful(data: KickoffsFile | null | undefined): data is KickoffsFile {
  return !!(data?.byGw && Object.keys(data.byGw).length > 0);
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function teamIdToNameMap(
  teamNameByPid: Record<string | number, string> | null | undefined,
  teamNums: Record<string | number, number> | null | undefined
): Record<number, string> {
  const out: Record<number, string> = {};
  if (!teamNameByPid || !teamNums) return out;
  for (const [pidStr, teamNum] of Object.entries(teamNums)) {
    const id = Number(teamNum);
    const name = teamNameByPid[pidStr] || teamNameByPid[Number(pidStr)];
    if (name && Number.isFinite(id) && id > 0 && out[id] == null) out[id] = name;
  }
  return out;
}

async function loadHostedKickoffs(): Promise<KickoffsFile | null> {
  try {
    const data = (await fetchJson(KICKOFFS_URL)) as KickoffsFile;
    return isUseful(data) ? data : null;
  } catch {
    return null;
  }
}

/** Load kickoffs only from https://livefpl.us/fixture-kickoffs.json */
export async function loadFixtureKickoffs(
  onUpdate?: (data: KickoffsFile) => void
): Promise<KickoffsFile> {
  if (isUseful(kickoffsCache)) {
    void refreshHostedKickoffs(onUpdate);
    return kickoffsCache!;
  }

  const fromLs = readLsCache();
  if (fromLs) {
    kickoffsCache = fromLs;
    void refreshHostedKickoffs(onUpdate);
    return fromLs;
  }

  if (!kickoffsPromise) {
    kickoffsPromise = (async () => {
      const hosted = await loadHostedKickoffs();
      if (hosted) {
        writeLsCache(hosted);
        kickoffsCache = hosted;
        return hosted;
      }
      return { byGw: {} };
    })().finally(() => {
      kickoffsPromise = null;
    });
  }
  return kickoffsPromise;
}

async function refreshHostedKickoffs(onUpdate?: (data: KickoffsFile) => void) {
  try {
    const hosted = await loadHostedKickoffs();
    if (!hosted) return;
    writeLsCache(hosted);
    kickoffsCache = hosted;
    onUpdate?.(hosted);
  } catch {
    /* ignore */
  }
}

function parseFixturesNamesGw(fixturesNames: unknown, gw: number): [string, string][] {
  if (!Array.isArray(fixturesNames) || gw < 1) return [];
  const row = fixturesNames[gw - 1];
  if (!Array.isArray(row)) return [];
  const out: [string, string][] = [];
  for (const entry of row) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const home = String(entry[0] || '').trim();
    const away = String(entry[1] || '').trim();
    if (home && away) out.push([home, away]);
  }
  return out;
}

export function teamXEoFractions(
  predictedEos: Record<string, number> | null | undefined,
  teamNameByPid: Record<string | number, string> | null | undefined
): Record<string, number> {
  const sums: Record<string, number> = {};
  if (!predictedEos || !teamNameByPid) return sums;
  for (const [pidStr, raw] of Object.entries(predictedEos)) {
    const frac = Number(raw);
    if (!Number.isFinite(frac) || frac <= 0) continue;
    const team = teamNameByPid[pidStr] || teamNameByPid[Number(pidStr)];
    if (!team) continue;
    sums[team] = (sums[team] || 0) + frac;
  }
  return sums;
}

export function teamNameToCrestId(
  teamNameByPid: Record<string | number, string> | null | undefined,
  teamNums: Record<string | number, number> | null | undefined
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!teamNameByPid || !teamNums) return out;
  for (const [pidStr, teamNum] of Object.entries(teamNums)) {
    const name = teamNameByPid[pidStr] || teamNameByPid[Number(pidStr)];
    const id = Number(teamNum);
    if (name && Number.isFinite(id) && id > 0 && out[name] == null) out[name] = id;
  }
  return out;
}

function labelsForTeamGw(fdr: unknown, team: string, gw: number): string[] {
  if (!fdr || typeof fdr !== 'object' || !team || gw < 1) return [];
  const perGw = (fdr as Record<string, unknown[][]>)[team];
  if (!Array.isArray(perGw)) return [];
  const entries = (perGw[gw - 1] || []) as unknown[];
  return entries
    .map((entry) => (Array.isArray(entry) ? String(entry[0] || '') : String(entry || '')))
    .filter(Boolean);
}

export function fdrLabelForSide(
  fdr: unknown,
  team: string,
  gw: number,
  venue: 'H' | 'A'
): string | null {
  const labels = labelsForTeamGw(fdr, team, gw);
  if (!labels.length) return null;
  const needle = venue === 'H' ? '(H)' : '(A)';
  return labels.find((l) => l.includes(needle)) || labels[0] || null;
}

export function buildGwFixtureRows(opts: {
  gw: number;
  fixturesNames: unknown;
  fdr?: unknown;
  kickoffs: KickoffsFile | null | undefined;
  predictedEos: Record<string, number> | null | undefined;
  teamNameByPid: Record<string | number, string> | null | undefined;
  teamNums: Record<string | number, number> | null | undefined;
}): GwFixtureRow[] {
  const pairs = parseFixturesNamesGw(opts.fixturesNames, opts.gw);
  const xEoByTeam = teamXEoFractions(opts.predictedEos, opts.teamNameByPid);
  const crestOf = teamNameToCrestId(opts.teamNameByPid, opts.teamNums);
  const kickById = new Map<string, string | null>();
  const kickByName = new Map<string, string | null>();
  for (const row of opts.kickoffs?.byGw?.[String(opts.gw)] || []) {
    const hid = Number(row.homeId);
    const aid = Number(row.awayId);
    if (hid && aid) kickById.set(idPairKey(hid, aid), row.kickoff);
    if (row.home && row.away) kickByName.set(namePairKey(row.home, row.away), row.kickoff);
  }

  return pairs.map(([home, away], i) => {
    const homeId = crestOf[home] || 0;
    const awayId = crestOf[away] || 0;
    const kickoffIso =
      (homeId && awayId ? kickById.get(idPairKey(homeId, awayId)) : undefined) ??
      kickByName.get(namePairKey(home, away)) ??
      null;
    const kickoffMs = kickoffIso ? Date.parse(kickoffIso) : null;
    const homeXEoFrac = xEoByTeam[home] || 0;
    const awayXEoFrac = xEoByTeam[away] || 0;
    return {
      id: `${opts.gw}-${i}-${home}-${away}`,
      home,
      away,
      homeId: homeId || 1,
      awayId: awayId || 1,
      homeXEoFrac,
      awayXEoFrac,
      xEoFrac: homeXEoFrac + awayXEoFrac,
      kickoffMs: Number.isFinite(kickoffMs as number) ? kickoffMs : null,
      kickoffIso,
      homeFdrLabel: fdrLabelForSide(opts.fdr, home, opts.gw, 'H'),
      awayFdrLabel: fdrLabelForSide(opts.fdr, away, opts.gw, 'A'),
    };
  });
}

export function sortGwFixtures(rows: GwFixtureRow[], sort: GwFixtureSort): GwFixtureRow[] {
  const copy = rows.slice();
  if (sort === 'xeo') {
    copy.sort((a, b) => b.xEoFrac - a.xEoFrac || a.home.localeCompare(b.home));
    return copy;
  }
  copy.sort((a, b) => {
    const ta = a.kickoffMs ?? Number.POSITIVE_INFINITY;
    const tb = b.kickoffMs ?? Number.POSITIVE_INFINITY;
    if (ta !== tb) return ta - tb;
    return a.home.localeCompare(b.home);
  });
  return copy;
}

/** "Fri 21 Aug" */
export function formatKickoffDate(isoOrMs: string | number | null | undefined): string {
  if (isoOrMs == null || isoOrMs === '') return '';
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toDateString();
  }
}

/** "15:00" 24h local */
export function formatKickoffTime(isoOrMs: string | number | null | undefined): string {
  if (isoOrMs == null || isoOrMs === '') return '—';
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(ms));
  } catch {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatKickoffDateTime(isoOrMs: string | number | null | undefined): string {
  const date = formatKickoffDate(isoOrMs);
  const time = formatKickoffTime(isoOrMs);
  if (!date && time === '—') return '—';
  if (!date) return time;
  if (time === '—') return date;
  return `${date}, ${time}`;
}

export function formatKickoffShort(isoOrMs: string | number | null | undefined): string {
  return formatKickoffDateTime(isoOrMs);
}

/** Group sorted rows by local calendar date for PL-style layout. */
export function groupFixturesByDate(rows: GwFixtureRow[]): { dateKey: string; dateLabel: string; rows: GwFixtureRow[] }[] {
  const groups: { dateKey: string; dateLabel: string; rows: GwFixtureRow[] }[] = [];
  const index = new Map<string, number>();
  for (const row of rows) {
    const ms = row.kickoffMs;
    const dateKey =
      ms != null && Number.isFinite(ms)
        ? new Date(ms).toLocaleDateString('en-CA') // YYYY-MM-DD
        : 'unknown';
    const dateLabel = ms != null && Number.isFinite(ms) ? formatKickoffDate(ms) : '';
    let gi = index.get(dateKey);
    if (gi == null) {
      gi = groups.length;
      index.set(dateKey, gi);
      groups.push({ dateKey, dateLabel, rows: [] });
    }
    groups[gi].rows.push(row);
  }
  return groups;
}

export function formatXEoPct(frac: number): string {
  if (!Number.isFinite(frac) || frac < 0) return '—';
  const pct = frac * 100;
  return pct >= 1 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
}
