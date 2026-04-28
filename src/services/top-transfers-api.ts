/**
 * Top transfers API – https://livefpl.us/top_transfers.json
 * Response: array of [playerOutId, playerInId, count, pct] (out first, in second)
 */

import type { TopTransfer } from '@/data/prices-data';

const TOP_TRANSFERS_URL = 'https://livefpl.us/top_transfers.json';

export type RawTopTransferRow = [number, number, number, number];

function getPlayerLabel(id: number, map: Map<number, { name: string; teamId: number }>): { name: string; teamId: number } {
  const p = map.get(id);
  return p ?? { name: `#${id}`, teamId: 0 };
}

/**
 * Transform API rows into TopTransfer[] using a player id -> { name, teamId } map
 * (e.g. from prices response).
 */
export function transformTopTransfers(
  rows: RawTopTransferRow[],
  playerMap: Map<number, { name: string; teamId: number }>
): TopTransfer[] {
  return rows.slice(0, 50).map((row, index) => {
    const [playerOutId, playerInId, count, pct] = row;
    const outInfo = getPlayerLabel(Number(playerOutId), playerMap);
    const inInfo = getPlayerLabel(Number(playerInId), playerMap);
    return {
      rank: index + 1,
      playerIn: inInfo.name,
      playerOut: outInfo.name,
      playerInTeamId: inInfo.teamId,
      playerOutTeamId: outInfo.teamId,
      count: Math.round(count),
      pct: `${(Number(pct) * 100).toFixed(2)}%`,
    };
  });
}

export async function fetchTopTransfers(
  playerMap: Map<number, { name: string; teamId: number }>
): Promise<TopTransfer[]> {
  const res = await fetch(TOP_TRANSFERS_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Top transfers API: ${res.status}`);
  const json: RawTopTransferRow[] = await res.json();
  if (!Array.isArray(json)) return [];
  return transformTopTransfers(json, playerMap);
}
