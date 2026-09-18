// Unified Threats Processor
// Single source of truth for all threat calculations: top threats, main threats table, team of threats
// Uses consistent relative EO calculation: impact = (myMul - localEO) * 100

import type { FlaskDCT, PlayersJSON, TeamsJSON, TypesJSON, LocalOwnership, Top10kOwnership } from '@/types/flask-dct';
import type { UnifiedThreat } from '@/types/fpl-data';
import { getPlayerName, getPlayerClubId, getPlayerPosition } from './fpl-static-data';
import { parseEventsFromExplaind, getExplainBreakdown } from '@/lib/parse-player-events';

// Re-export the type for convenience
export type { UnifiedThreat };

export interface ThreatsProcessorInput {
  dct: FlaskDCT;
  players: PlayersJSON;
  teams: TeamsJSON;
  types: TypesJSON;
  local: LocalOwnership;
  top10k: Top10kOwnership;
  calcPoints: Record<string, number>;
  /** Price predictions from prediction.json - keys are player id strings */
  predictions?: Record<string, number>;
}

// Convert status code to player status
function convertStatus(statusCode: string): UnifiedThreat['status'] {
  switch (statusCode) {
    case 'd': return 'played';
    case 'l': return 'playing';
    case 'y': return 'to-play';
    case 'm': return 'not-playing';
    default: return 'played';
  }
}

// Get threat emoji based on danger level
export function getThreatEmoji(threat: UnifiedThreat): string | null {
  const absEO = threat.localEO * 100; // Convert to percentage
  const pointsLost = threat.effectivePointsLost;
  
  // Skull: EO > 50% AND available, OR effective points lost > 3
  if ((absEO > 50 && threat.isAvailable) || pointsLost > 3) {
    return '💀';
  }
  
  // Devil: EO > 30% AND available, OR effective points lost > 2
  if ((absEO > 30 && threat.isAvailable) || pointsLost > 2) {
    return '😈';
  }
  
  return null;
}

/**
 * Process all threats from the data
 * Returns a unified list of threats sorted by danger (most dangerous first)
 */
export function processThreats(input: ThreatsProcessorInput): UnifiedThreat[] {
  const { dct, players, teams, types, local, top10k, calcPoints, predictions } = input;

  // Empty EO maps → no threats (avoids absurd impacts from eo=0)
  const localHasEO = local && Object.values(local).some((v) => Number(v) > 0);
  const top10kHasEO = top10k && Object.values(top10k).some((v) => Number(v) > 0);
  if (!localHasEO && !top10kHasEO) return [];

  const getPriceProgress = (playerId: string): number | undefined => {
    const pred = predictions?.[playerId];
    return pred !== undefined ? pred * 100 : undefined;
  };
  
  // Build set of your player IDs and their multipliers
  const yourPlayerIds = new Set<string>();
  const yourMuls = new Map<number, number>();
  
  const captainId = Array.isArray(dct.eo) && dct.eo.length > 0 ? dct.eo[dct.eo.length - 1] : 0;
  const isTC = dct.chip === '3xc' || (dct.eo.length === 13 && dct.eo.filter(e => e === captainId).length === 3);
  const isBenchBoost = dct.chip === 'bboost';
  
  // Starting XI (first 11 unique entries, or all 15 if bench boost)
  const uniqueEoIds = [...new Set(dct.eo)];
  const startingIds = isBenchBoost ? uniqueEoIds : uniqueEoIds.slice(0, 11);
  for (const pid of startingIds) {
    yourPlayerIds.add(String(pid));
    const mul = pid === captainId ? (isTC ? 3 : 2) : 1;
    yourMuls.set(pid, mul);
  }
  
  // Bench (mul = 0) — skip if bench boost since they're already starters
  if (!isBenchBoost) {
    for (const pid of dct.benchzz || []) {
      yourPlayerIds.add(String(pid));
      yourMuls.set(pid, 0);
    }
  }
  
  const threats: UnifiedThreat[] = [];
  const processedIds = new Set<string>();
  
  const addThreat = (pidStr: string, eo: number, isFromTop10k: boolean = false) => {
    if (processedIds.has(pidStr)) return;
    
    const pid = parseInt(pidStr);
    if (Number.isNaN(pid)) return;
    
    const isOwned = yourPlayerIds.has(pidStr);
    const myMul = isOwned ? (yourMuls.get(pid) ?? 1) : 0;
    const localEO = local[pidStr] || (isFromTop10k ? eo : 0);
    
    // Calculate relative EO: (myMul - localEO) * 100
    // Negative = threat (EO higher than your ownership)
    // Positive = differential (you have more than others)
    const relativeEO = (myMul - localEO) * 100;
    
    // Skip if not a threat (relative EO >= -5%)
    if (relativeEO > -5) return;
    
    const points = calcPoints[pidStr] || dct.calcplayerptsd[pidStr] || 0;
    const statusCode = dct.status[pidStr] || 'd';
    const position = getPlayerPosition(pid, types) as 1 | 2 | 3 | 4;
    
    // Effective points lost = (localEO - myMul) * points
    // This is positive for threats (they have more ownership than you)
    const effectivePointsLost = (localEO - myMul) * points;
    const ranksLost = Math.round(effectivePointsLost * (dct.one_pt || 11000));
    
    const isBenched = isOwned && myMul === 0;
    const events = parseEventsFromExplaind(dct.explaind?.[pidStr]);
    const eventsBreakdown = getExplainBreakdown(dct.explaind?.[pidStr]);
    
    threats.push({
      id: pidStr,
      name: getPlayerName(pid, players),
      clubId: getPlayerClubId(pid, teams),
      position,
      points,
      myMul,
      localEO,
      relativeEO,
      effectivePointsLost,
      ranksLost,
      status: convertStatus(statusCode),
      isOwned,
      // Available = not "m" (missed/didn't play) - these are players who didn't feature in the match
      isAvailable: statusCode !== 'm',
      events: Object.keys(events).length > 0 ? events : undefined,
      eventsBreakdown: eventsBreakdown.length > 0 ? eventsBreakdown : undefined,
      priceProgress: getPriceProgress(pidStr),
    });
    
    processedIds.add(pidStr);
  };
  
  // 1. Non-owned players from LOCAL ownership (around your rank)
  for (const [pidStr, eo] of Object.entries(local)) {
    if (!yourPlayerIds.has(pidStr)) {
      addThreat(pidStr, eo, false);
    }
  }
  
  // 2. Non-owned players from TOP10K ownership (fallback for yet-to-play like Mukiele, Saka)
  for (const [pidStr, eo] of Object.entries(top10k)) {
    if (!yourPlayerIds.has(pidStr) && eo >= 0.05) {
      addThreat(pidStr, eo, true);
    }
  }
  
  // 3. Owned players with negative relative EO (EO > myMul, like Haaland if captained by many but not you)
  for (const pidStr of yourPlayerIds) {
    const eo = local[pidStr] || top10k[pidStr] || 0;
    addThreat(pidStr, eo, false);
  }
  
  // Sort by most dangerous first: effective points lost desc, then EO desc as tiebreaker
  return threats.sort((a, b) => {
    const ptsLostDiff = b.effectivePointsLost - a.effectivePointsLost;
    if (Math.abs(ptsLostDiff) > 0.001) return ptsLostDiff;
    return a.relativeEO - b.relativeEO; // more negative relativeEO = higher EO threat
  });
}

/**
 * Get top N threats for the header display
 */
export function getTopThreats(threats: UnifiedThreat[], count: number = 5): UnifiedThreat[] {
  return threats.slice(0, count);
}

/**
 * Get threats organized by position for the pitch view.
 * Prefer excluding played + low-impact, but backfill to show at least 5 per row when available.
 */
function fillPositionRow(threats: UnifiedThreat[], position: 1 | 2 | 3 | 4, minPerRow: number = 5): UnifiedThreat[] {
  const byPos = threats
    .filter(t => t.position === position)
    .sort((a, b) => b.effectivePointsLost - a.effectivePointsLost); // most damage first
  const priority = byPos.filter(t => !(t.status === 'played' && t.effectivePointsLost < 1));
  const fallback = byPos.filter(t => t.status === 'played' && t.effectivePointsLost < 1);
  const taken = priority.slice(0, minPerRow);
  if (taken.length < minPerRow && fallback.length > 0) {
    const need = minPerRow - taken.length;
    taken.push(...fallback.slice(0, need));
  }
  return taken;
}

export function getThreatsByPosition(threats: UnifiedThreat[]): {
  goalkeepers: UnifiedThreat[];
  defenders: UnifiedThreat[];
  midfielders: UnifiedThreat[];
  forwards: UnifiedThreat[];
} {
  return {
    goalkeepers: fillPositionRow(threats, 1),
    defenders: fillPositionRow(threats, 2),
    midfielders: fillPositionRow(threats, 3),
    forwards: fillPositionRow(threats, 4),
  };
}

/**
 * Get all threats for the main threats table (up to 20)
 */
export function getMainThreatsTable(threats: UnifiedThreat[], count: number = 20): UnifiedThreat[] {
  return threats.slice(0, count);
}
