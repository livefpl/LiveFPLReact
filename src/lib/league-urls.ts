import { getStoredManagerId } from '@/services/prices-my-team';

const LIVE_FPL_BASE = 'https://www.livefpl.net';

/** Context manager id when inside FPLDataProvider, else localStorage (rank/prices/planner share key). */
export function resolveManagerIdForLinks(contextManagerId?: number | null): number | null {
  if (contextManagerId != null && contextManagerId > 0) return contextManagerId;
  return getStoredManagerId();
}

/** Live league table on livefpl.net — optional manager id for session/highlight. */
export function liveLeagueTableUrl(leagueId: number | string, managerId?: number | null): string {
  const url = `${LIVE_FPL_BASE}/leagues/${leagueId}`;
  if (managerId != null && managerId > 0) return `${url}?id=${managerId}`;
  return url;
}

/** Live leagues hub (/leagues) — optional manager id for session. */
export function liveLeaguesHubUrl(managerId?: number | null): string {
  const url = `${LIVE_FPL_BASE}/leagues`;
  if (managerId != null && managerId > 0) return `${url}?id=${managerId}`;
  return url;
}
