/**
 * Detect season rollover to GW1 in this browser and force FPL ID re-entry once.
 * Preseason alone does not trigger this — only when current GW is 1 and the
 * browser previously recorded a different gameweek (e.g. 38 → 1).
 */

const LAST_CURGW_KEY = 'livefpl_last_seen_curgw';
const AWAITING_GW1_ID_KEY = 'livefpl_awaiting_gw1_id';
const GW1_ID_CONFIRMED_KEY = 'livefpl_gw1_id_confirmed';

function lsGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function lsSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function lsRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function getLastSeenCurgw(): number | null {
  const raw = lsGet(LAST_CURGW_KEY);
  if (raw == null) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function setLastSeenCurgw(gw: number): void {
  if (!Number.isFinite(gw) || gw <= 0) return;
  lsSet(LAST_CURGW_KEY, String(gw));
}

export function isAwaitingGw1Id(): boolean {
  return lsGet(AWAITING_GW1_ID_KEY) === '1';
}

export function setAwaitingGw1Id(awaiting: boolean): void {
  if (awaiting) lsSet(AWAITING_GW1_ID_KEY, '1');
  else lsRemove(AWAITING_GW1_ID_KEY);
}

export function isGw1IdConfirmed(): boolean {
  return lsGet(GW1_ID_CONFIRMED_KEY) === '1';
}

export function setGw1IdConfirmed(confirmed: boolean): void {
  if (confirmed) lsSet(GW1_ID_CONFIRMED_KEY, '1');
  else lsRemove(GW1_ID_CONFIRMED_KEY);
}

/**
 * True when DCT says GW1 and this browser last saw a different GW,
 * and the user has not yet confirmed their ID for this rollover.
 */
export function shouldForceIdOnGw1Flip(curgw: number): boolean {
  if (curgw !== 1) return false;
  if (isGw1IdConfirmed()) return false;
  const last = getLastSeenCurgw();
  return last != null && last !== 1;
}

/** Call after a successful rank data load with a known curgw. */
export function recordSeenCurgw(curgw: number): void {
  if (!Number.isFinite(curgw) || curgw <= 0) return;
  if (curgw !== 1) {
    // Past GW1: clear confirmation so next season's 38→1 flip can prompt again
    setGw1IdConfirmed(false);
    setAwaitingGw1Id(false);
  }
  setLastSeenCurgw(curgw);
}

/** User submitted an ID after the GW1 flip prompt — allow load. */
export function confirmGw1IdEntry(): void {
  setGw1IdConfirmed(true);
  setAwaitingGw1Id(false);
  setLastSeenCurgw(1);
}
