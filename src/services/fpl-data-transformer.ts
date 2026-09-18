// FPL Data Transformer
// Transforms Flask DCT structure into React-friendly FPLData format
// Updated for status-aware differentials, threats, and transfers - with isAvailable field

import type { FlaskDCT, PlayersJSON, TeamsJSON, TypesJSON, Top10kOwnership, LocalOwnership, EliteOwnership } from '@/types/flask-dct';
import type { FPLData, Player, PlayerEvents, PlayerImpact, DifferentialPlayer, RankDetails, ThreatPlayer, MainThreat, Match, Transfer, RankGainsPlayer } from '@/types/fpl-data';
import { getPlayerName, getPlayerClubId, getPlayerPosition, TEAM_ID_TO_NAME, TEAM_NAME_TO_ID } from './fpl-static-data';
import { processEventsDistilled } from './fpl-live-data';
import { processThreats, type UnifiedThreat } from './threats-processor';
import { parseEventsFromExplaind, getExplainBreakdown } from '@/lib/parse-player-events';
import {
  isNA,
  toSafeNumber,
  toSafeAvgString,
  toSafeFixtureStr,
  isOwnershipMapReady,
} from '@/lib/dct-normalize';

// Convert status code to player status
function convertStatus(statusCode: string): Player['status'] {
  switch (statusCode) {
    case 'd': return 'played';
    case 'l': return 'playing';
    case 'y': return 'to-play';
    case 'm': return 'not-playing';
    default: return 'played';
  }
}

// Parse events from explaind array (summed for totals / events in my team).
function parseEvents(explaindArr: Array<[string, number, number]> | undefined): PlayerEvents {
  return parseEventsFromExplaind(explaindArr);
}

// Raw breakdown for popups: "stat" and "stat Game 2" as separate rows.
function getBreakdown(explaindArr: Array<[string, number, number]> | undefined): { label: string; count: number; points: number }[] {
  return getExplainBreakdown(explaindArr);
}

// Calculate player emoji based on ownership differential
// IMPORTANT: Benched players (mul=0) should NOT show emojis
function calculateEmoji(
  playerId: number,
  points: number,
  status: string,
  impactPct: number, // This is (myMul - eo) * 100
  isInTeam: boolean,
  isBenched: boolean = false
): string {
  // No emoji for benched players
  if (isBenched) return '';
  
  if (!isInTeam) {
    // Threat player
    if (points >= 5) return '😔';
    if (status === 'l' || status === 'y') return '🙏';
    return '😃';
  }
  
  // Own player - impactPct is (myMul - eo) * 100
  const gain = impactPct / 100; // Convert back to 0-1 scale for threshold checks
  if (gain >= 0.75) {
    // Differential
    if (status === 'y' || (status === 'l' && points < 5)) return '🎲';
    if (points >= 5) return '⭐';
    return '👎';
  } else if (gain <= 0.15 && gain >= 0) {
    return '😴'; // Template
  } else if (gain < 0) {
    return '🕵'; // Spy
  } else if (points > 9) {
    return '🔥';
  }
  
  return '';
}

// Transform Flask DCT to FPLData
export function transformFlaskDCTToFPLData(
  dct: FlaskDCT,
  staticData: {
    players: PlayersJSON;
    teams: TeamsJSON;
    types: TypesJSON;
    top10k: Top10kOwnership;
    local: LocalOwnership;
    elite: EliteOwnership;
    /** Price predictions from https://livefpl.us/prediction.json - keys are player id strings */
    predictions?: Record<string, number>;
  },
  liveData?: {
    // calc_<gw>.json (global live points for all players)
    calcPoints?: Record<string, number>;
    // <gw>/games.json
    games?: Array<{
      h: string;
      a: string;
      hs: number;
      as: number;
      st: string;
      kickoff?: string;
      game_id?: number;
      /** Live minute (API may send minute, Minute, min, or Min) */
      minute?: number;
      goals?: { h?: [number, number][]; a?: [number, number][] };
      assists?: { h?: [number, number][]; a?: [number, number][] };
      saves?: { h?: [number, number][]; a?: [number, number][] };
      bps?: { h?: [number, number][]; a?: [number, number][] };
      defcon?: { h?: [number, number][]; a?: [number, number][] };
    }>;
    // <gw>/events_distilled.json (raw)
    eventsDistilled?: unknown;
  }
): FPLData {
  const { players: playerNames, teams, types, top10k, local, elite, predictions } = staticData;
  // prediction.json uses string keys (player ids) - lookup by String(id) for consistency
  const getPriceProgress = (playerId: string | number): number | undefined => {
    const key = String(playerId);
    const pred = predictions?.[key];
    return pred !== undefined ? pred * 100 : undefined; // Values are -1..1, we show as %
  };

  // Prefer DCT calcplayerptsd for pitch/threats/differentials so live points stay in sync with manager data.
  // Fall back to liveData.calcPoints (calc_<gw>.json) only when DCT has no calcplayerptsd.
  const dctCalc = dct.calcplayerptsd && Object.keys(dct.calcplayerptsd).length > 0 ? dct.calcplayerptsd : null;
  const liveCalc = liveData?.calcPoints && Object.keys(liveData.calcPoints).length > 0 ? liveData.calcPoints : null;
  const calcPts = (dctCalc ?? liveCalc ?? {}) as Record<string, number>;

  // Coerce placeholder "NA" / bad types at the boundary (do not assume backend stops sending them)
  const templatePct = toSafeNumber(dct.template, 0);
  const capT = toSafeNumber(dct.cap_t, 0);
  const capE = toSafeNumber(dct.cap_e ?? dct.cap_t, 0);
  const capO = toSafeNumber(dct.cap_o, 0);
  const capPts = toSafeNumber(dct.cap_pts, 0);
  const avgT = toSafeAvgString(dct.t);
  const avgT2 = toSafeAvgString(dct.t2);
  const avgE = dct.e != null && !isNA(dct.e) ? toSafeAvgString(dct.e) : undefined;
  const gamesPlayedStr = toSafeFixtureStr(dct.games_played);
  const fptStr = toSafeFixtureStr(dct.fpt);
  const fpoStr = toSafeFixtureStr(dct.fpo);
  const fpeStr = toSafeFixtureStr(dct.fpe);
  const localReady = isOwnershipMapReady(local);
  const top10kReady = isOwnershipMapReady(top10k);
  const ownershipReady = localReady || top10kReady;
  
  // Extract captain from eo array
  const eoList = Array.isArray(dct.eo) ? dct.eo : [];
  const captainId = eoList[eoList.length - 1];
  const viceId = dct.vice;
  
  // Detect active chip
  const isBenchBoost = dct.chip === 'bboost';
  const isTC = dct.chip === '3xc';
  
  // Get unique starting player IDs
  // For bench boost: all 15 players are starters (benchzz is empty)
  // For normal/TC: first 11 unique IDs are starters
  const uniqueEoIds = [...new Set(eoList)];
  const startingIds = isBenchBoost ? uniqueEoIds : uniqueEoIds.slice(0, 11);

  // Build live fixture counts per team (so we can treat "live" as "played" when match is done)
  const liveFixturesByTeam: Record<number, number> = {};
  if (liveData?.games?.length) {
    for (const g of liveData.games) {
      const st = String((g as { st?: string }).st ?? '').toLowerCase();
      const isDone = st.includes('done') || st.includes('finished') || st.includes('official');
      const isLive = !isDone && (st.includes('live') || st.includes("'"));
      if (isLive) {
        const homeId = TEAM_NAME_TO_ID[(g as { h?: string }).h ?? ''] ?? 0;
        const awayId = TEAM_NAME_TO_ID[(g as { a?: string }).a ?? ''] ?? 0;
        if (homeId) liveFixturesByTeam[homeId] = (liveFixturesByTeam[homeId] ?? 0) + 1;
        if (awayId) liveFixturesByTeam[awayId] = (liveFixturesByTeam[awayId] ?? 0) + 1;
      }
    }
  }
  const effectiveStatus = (statusCode: string, clubId: number): Player['status'] => {
    if (statusCode === 'l' && (liveFixturesByTeam[clubId] ?? 0) === 0) return 'played';
    return convertStatus(statusCode);
  };

  // Build players by position
  const goalkeepers: Player[] = [];
  const defenders: Player[] = [];
  const midfielders: Player[] = [];
  const forwards: Player[] = [];
  const bench: Player[] = [];
  
  const allPlayerIds = [...startingIds, ...(dct.benchzz || [])];
  const autoIds = dct.auto || [];
  const removedIds = dct.removed || [];
  
  for (let i = 0; i < allPlayerIds.length; i++) {
    const playerId = allPlayerIds[i];
    const isStarting = i < startingIds.length;
    const isBench = !isStarting;
    const isAutosubIn = autoIds.includes(playerId);
    const isAutosubOut = removedIds.includes(playerId);
    
    const name = getPlayerName(playerId, playerNames);
    const clubId = getPlayerClubId(playerId, teams);
    const position = getPlayerPosition(playerId, types);
     const points = calcPts[String(playerId)] || dct.calcplayerptsd?.[String(playerId)] || 0;
    const statusCode = dct.status?.[String(playerId)] || 'd';
    
    const localOwnership = localReady ? (local[String(playerId)] || 0) : 0;
    const top10kOwnership = top10kReady ? (top10k[String(playerId)] || 0) : 0;
    const eliteOwnership = isOwnershipMapReady(elite) ? (elite[String(playerId)] || 0) : 0;

    // EO is normalized to 0-3 scale at source (FPLDataContext); * 100 for display %
    
    // Calculate impact: (myMul - EO) * 100
    // myMul: 0 for bench, 1 for starter, 2 for captain, 3 for triple captain
    let myMul = isBench ? 0 : 1;
    if (playerId === captainId && statusCode !== 'm') {
      myMul = isTC ? 3 : 2;
    }
    const impactPct = localReady ? (myMul - localOwnership) * 100 : 0;
    const onePt = toSafeNumber(dct.one_pt, 11000);
    const effectivePts = localReady ? (myMul - localOwnership) * points : 0;
    const ranksGained = Math.round(effectivePts * onePt);

    const impact: PlayerImpact = {
      myMul,
      localEO: localOwnership,
      relativeEO: impactPct,
      effectivePoints: Math.round(effectivePts * 10) / 10,
      ranksGained,
    };

    const player: Player = {
      id: String(playerId),
      name,
      clubId,
      // Bench players show raw points (not multiplied by 0)
      points: isBench ? points : points * myMul,
      status: effectiveStatus(statusCode, clubId),
      ownership: {
        top10k: top10kOwnership * 100,
        local: localOwnership * 100,
        elite: eliteOwnership * 100,
        overall: localOwnership * 100, // backward compat
      },
      isDifferential: localReady && impactPct >= 75, // avoid mega-diffs when EO missing
      isCaptain: playerId === captainId,
      isViceCaptain: playerId === viceId,
      emoji: (isAutosubIn || isAutosubOut) ? '🔃' : (localReady ? calculateEmoji(playerId, points, statusCode, impactPct, true, isBench) : ''),
      events: parseEvents(dct.explaind?.[String(playerId)]),
      eventsBreakdown: getBreakdown(dct.explaind?.[String(playerId)]),
      impact,
      priceProgress: getPriceProgress(String(playerId)),
    };
    
    if (isBench) {
      bench.push(player);
    } else if (position === 1) {
      goalkeepers.push(player);
    } else if (position === 2) {
      defenders.push(player);
    } else if (position === 3) {
      midfielders.push(player);
    } else if (position === 4) {
      forwards.push(player);
    }
  }
  
  // Calculate differentials and threats using impact = (myMul - EO) * 100
  // Skip entirely when EO maps are empty — eo=0 would make every starter look like a mega differential
  const differentials: DifferentialPlayer[] = [];
  const threats: DifferentialPlayer[] = [];
  
  // Set of player IDs in your team (starting + bench)
  const yourPlayerIds = new Set([...startingIds, ...(dct.benchzz || [])].map(String));
  
  // Build multiplier map for all your players
  const yourMuls = new Map<number, number>();
  for (let i = 0; i < startingIds.length; i++) {
    const pid = startingIds[i];
    let mul = 1;
    if (pid === captainId) mul = isTC ? 3 : 2;
    yourMuls.set(pid, mul);
  }
  for (const pid of dct.benchzz || []) {
    yourMuls.set(pid, 0); // Benched = 0 multiplier
  }
  
  if (localReady) {
  // Process your starting players for differentials (only starters can be differentials)
  for (const playerId of startingIds) {
    const eo = local[String(playerId)] || 0;
    const myMul = yourMuls.get(playerId) || 1;
    const impactPct = (myMul - eo) * 100; // e.g., (2 - 0.5) * 100 = +150%
    
    if (impactPct >= 75) {
      const points = calcPts[String(playerId)] || dct.calcplayerptsd?.[String(playerId)] || 0;
      const statusCode = dct.status?.[String(playerId)] || 'd';
      
      differentials.push({
        name: getPlayerName(playerId, playerNames),
        clubId: getPlayerClubId(playerId, teams),
        points, // Raw points without multiplier
        impact: impactPct,
        emoji: calculateEmoji(playerId, points, statusCode, impactPct, true, false),
        status: convertStatus(statusCode),
      });
    }
  }
  
  // Calculate threats:
  // 1) Non-owned players: impact = (0 - EO) * 100 = -EO * 100
  // 2) OWNED players can ALSO be threats if (myMul - EO) < 0 (e.g., EO 1.5 vs your mul 1)
  // Include "yet to play" players - they're still a threat!

  // (1) Threats from players you DON'T own
  for (const [pidStr, eo] of Object.entries(local)) {
    if (yourPlayerIds.has(pidStr)) continue; // handled in owned loop
    if (eo < 0.05) continue; // Skip low ownership players

    const pid = parseInt(pidStr);
    const points = calcPts[pidStr] || dct.calcplayerptsd?.[pidStr] || 0;
    const statusCode = dct.status?.[pidStr] || 'd';

    const impactPct = (0 - eo) * 100;

    threats.push({
      name: getPlayerName(pid, playerNames),
      clubId: getPlayerClubId(pid, teams),
      points,
      impact: impactPct,
      emoji: calculateEmoji(pid, points, statusCode, impactPct, false, false),
      status: convertStatus(statusCode),
    });
  }

  // (2) Threats from players you DO own (when EO exceeds your multiplier)
  for (const pidStr of yourPlayerIds) {
    const pid = parseInt(pidStr);
    if (Number.isNaN(pid)) continue;

    const eo = local[pidStr] || 0;
    const myMul = yourMuls.get(pid) ?? 1;
    const impactPct = (myMul - eo) * 100;

    // Only include owned players that are actually hurting you by this definition
    if (impactPct >= 0) continue;

    const points = calcPts[pidStr] || dct.calcplayerptsd?.[pidStr] || 0;
    const statusCode = dct.status?.[pidStr] || 'd';
    const isBenched = myMul === 0;

    threats.push({
      name: getPlayerName(pid, playerNames),
      clubId: getPlayerClubId(pid, teams),
      points, // Raw points without multiplier
      impact: impactPct,
      // Owned threats should still follow the emoji rules (and benched = no emoji)
      emoji: calculateEmoji(pid, points, statusCode, impactPct, true, isBenched),
      status: isBenched ? 'bench' : convertStatus(statusCode),
    });
  }
  
  // Sort by impact (differentials: highest positive first, threats: most negative first)
  differentials.sort((a, b) => b.impact - a.impact);
  threats.sort((a, b) => a.impact - b.impact); // Most dangerous first (most negative)
  }
  
  // Parse averages from string format "42.43 (-0.20) = 42.23" (also handles "NA")
  const parseAvg = (str: string): number => {
    if (!str || isNA(str)) return 0;
    const parts = str.split('=');
    const n = parseFloat(parts[parts.length - 1].trim());
    return Number.isFinite(n) ? n : 0;
  };

  // --- Build events early so we can compute rank scale factor (interpolate to actual rank change)
  const muls = new Map<number, number>();
  const eoRaw = dct.eo || [];
  for (let i = 0; i < eoRaw.length; i++) {
    const pid = eoRaw[i];
    if (typeof pid !== 'number') continue;
    muls.set(pid, (muls.get(pid) || 0) + 1);
  }
  const processedFeedEvents = (() => {
    const raw = liveData?.eventsDistilled as any;
    if (!raw) return [];
    try {
      return processEventsDistilled(raw, playerNames, muls, local, dct.one_pt || 11000, staticData.teams);
    } catch {
      return [];
    }
  })();
  const onePt = dct.one_pt ?? 11000;
  const transferCostForScale = Math.abs(dct.scores[1]);
  const hitRankImpactForScale = transferCostForScale > 0 ? Math.round(transferCostForScale * onePt) : 0;
  const R0 = dct.old + hitRankImpactForScale;
  const estimatedGain = processedFeedEvents.reduce((s, e) => s + e.rankImpact, 0);
  const delta = R0 - dct.new_sim;
  // Only scale when direction agrees; otherwise we'd flip signs (e.g. +pts events showing negative rank)
  const signsAgree = (delta >= 0 && estimatedGain >= 0) || (delta <= 0 && estimatedGain <= 0);
  const rankScaleFactor = estimatedGain !== 0 && signsAgree ? delta / estimatedGain : 1;
  const scaledOnePt = rankScaleFactor * onePt;

  // --- Milestone bracket and one_pt from nearest milestone (alternative to interpolation)
  const milestoneBracket = (() => {
    const table = dct.milestone_table;
    if (!table || table.length < 2) return undefined;

    const parseRankFromLabel = (label: string): number => {
      const str = String(label).toLowerCase().trim();
      if (str.includes('m')) return parseFloat(str.replace('m', '')) * 1000000;
      if (str.includes('k')) return parseFloat(str.replace('k', '')) * 1000;
      return parseInt(str) || 0;
    };

    let above: { label: string; rank: number; pointsBehind: number; points: number } | null = null;
    let below: { label: string; rank: number; pointsAhead: number; points: number } | null = null;

    for (let i = 0; i < table.length; i++) {
      const [label, pts, _ptsPost, howFar] = table[i];
      const labelStr = String(label);
      const rank = parseRankFromLabel(labelStr);
      const points = typeof pts === 'number' ? pts : 0;

      if (howFar > 0) {
        above = { label: labelStr, rank, pointsBehind: howFar, points };
      } else if (howFar <= 0 && !below) {
        below = { label: labelStr, rank, pointsAhead: Math.abs(howFar), points };
      }
    }

    let positionPercent = 50;
    if (above && below) {
      const totalDistance = above.pointsBehind + below.pointsAhead;
      if (totalDistance > 0) positionPercent = Math.round((below.pointsAhead / totalDistance) * 100);
    } else if (!above) positionPercent = 100;
    else if (!below) positionPercent = 0;

    return { above, below, positionPercent };
  })();

  // one_pt from nearest milestone: delta_rank / delta_points between above and below
  const onePtFromMilestone = (() => {
    const a = milestoneBracket?.above;
    const b = milestoneBracket?.below;
    if (!a || !b || a.points == null || b.points == null || a.points <= b.points) return onePt;
    const deltaRank = b.rank - a.rank;
    const deltaPoints = a.points - b.points;
    if (deltaPoints <= 0 || deltaRank <= 0) return onePt;
    const computed = Math.round(deltaRank / deltaPoints);
    // Negative/zero would flip event & killer signs for a subset of managers — fall back
    return computed > 0 ? computed : onePt;
  })();

  /** When false, use one_pt from nearest milestone; when true, use interpolation (scale to actual rank change). */
  const USE_RANK_INTERPOLATION = false;
  const effectiveOnePt = USE_RANK_INTERPOLATION ? scaledOnePt : onePtFromMilestone;
  const eventScale = USE_RANK_INTERPOLATION ? rankScaleFactor : onePtFromMilestone / onePt;
  // Guard: never apply a negative/zero scale (inverts gains↔losses and killer selection)
  const safeEventScale =
    Number.isFinite(eventScale) && eventScale > 0 ? eventScale : 1;
  for (const e of processedFeedEvents) {
    e.rankImpact = Math.round(safeEventScale * e.rankImpact);
  }

  // Calculate rank details with star/flop/killer (use effective one_pt: milestone or interpolated)
  const allStartingPlayers = [...goalkeepers, ...defenders, ...midfielders, ...forwards];

  // Find star (highest point gain), flop (lowest scorer among d/m/l starters; tie-break: highest gain), killer (biggest loss — starter you didn't captain, benched player you didn't play, or threat you don't own)
  const playerGains = allStartingPlayers.map((p) => {
    const localEo = local[p.id] || 0;
    const multiplier = p.isCaptain ? (isTC ? 3 : 2) : 1;
    const rawPts = p.points / (multiplier || 1);
    const effectivePts = p.impact?.effectivePoints ?? (multiplier - localEo) * rawPts;
    const gainRanks = effectivePts * effectiveOnePt;
    /** From DCT only — no `|| 'd'` default (missing key must not count as finished for flop). */
    const rawDctStatus = dct.status[String(p.id)];
    return { ...p, gainValue: gainRanks, effectivePts, rawPts, rawDctStatus };
  });

  // Star: highest point gain (effective pts), not necessarily highest scorer
  const starPlayer = playerGains.reduce((best, p) => p.effectivePts > best.effectivePts ? p : best, playerGains[0]);

  const pickFlopWorst = (candidates: typeof playerGains) =>
    candidates.reduce((worst, p) => {
      if (p.rawPts < worst.rawPts) return p;
      if (p.rawPts === worst.rawPts && p.effectivePts > worst.effectivePts) return p;
      return worst;
    }, candidates[0]);

  // Flop: lowest scorer among starters already involved in the GW (`d`, `m`, or live `l`). Exclude `y` and missing keys.
  // UI `status` can be wrong when `dct.status[id]` is missing (defaults to 'd' in the player loop) — raw codes avoid that for `y`.
  // Flop must be a genuine dud: at most 5 raw GW points (no 6+ pt "flops").
  const FLOP_MAX_RAW_PTS = 5;
  const flopEligible = (p: (typeof playerGains)[0]) =>
    (p.rawDctStatus === 'd' || p.rawDctStatus === 'm' || p.rawDctStatus === 'l') &&
    p.rawPts <= FLOP_MAX_RAW_PTS;
  const playedPlayers = playerGains.filter(flopEligible);
  const playedExcludingStar = playedPlayers.filter((p) => p.id !== starPlayer.id);

  let flopPlayer: (typeof playerGains)[0] | null = null;
  if (playedExcludingStar.length > 0) {
    flopPlayer = pickFlopWorst(playedExcludingStar);
  } else if (playedPlayers.length > 0) {
    // Only played starter(s) are the star — no separate flop
    flopPlayer = null;
  }
  
  // Killer: player who cost you the most (biggest loss) — own players or threats. Loss = when EO > myMul (e.g. you didn't captain Haaland, everyone did).
  let killerPlayer: { name: string; points: number; loss: number; effectivePts: number; clubId: number; events?: PlayerEvents; impact?: PlayerImpact } = { name: '', points: 0, loss: 0, effectivePts: 0, clubId: 0 };
  // 1) Your starting XI: loss when effectivePts < 0 (EO > myMul)
  for (const p of playerGains) {
    if ((p.effectivePts ?? 0) >= 0) continue;
    const lossRanks = -(p.effectivePts ?? 0) * effectiveOnePt;
    if (lossRanks > killerPlayer.loss) {
      killerPlayer = {
        name: p.name,
        points: Math.round((p.rawPts ?? 0) * 10) / 10,
        loss: lossRanks,
        effectivePts: p.effectivePts ?? 0,
        clubId: p.clubId,
        events: p.events,
        impact: p.impact,
      };
    }
  }
  // 2) Threats (not in your team): loss = EO * pts
  for (const [pidStr, eo] of Object.entries(local)) {
    if (yourPlayerIds.has(pidStr)) continue;
    const pts = calcPts[pidStr] || dct.calcplayerptsd[pidStr] || 0;
    const lossRanks = eo * pts * effectiveOnePt;
    const effectivePtsLost = eo * pts;
    if (lossRanks > killerPlayer.loss) {
      killerPlayer = {
        name: getPlayerName(parseInt(pidStr), playerNames),
        points: pts,
        loss: lossRanks,
        effectivePts: -effectivePtsLost,
        clubId: getPlayerClubId(parseInt(pidStr), teams),
        events: parseEvents(dct.explaind[pidStr]),
        impact: {
          myMul: 0,
          localEO: eo,
          relativeEO: (0 - eo) * 100,
          effectivePoints: -effectivePtsLost,
          ranksGained: -lossRanks,
        },
      };
    }
  }
  // 3) Benched: you got 0 from them this GW, so they can be the killer (same loss formula as threats)
  for (const p of bench) {
    const pidStr = p.id;
    const eo = local[pidStr] || 0;
    const pts = calcPts[pidStr] ?? dct.calcplayerptsd[pidStr] ?? 0;
    if (pts <= 0) continue;
    const lossRanks = eo * pts * effectiveOnePt;
    const effectivePtsLost = eo * pts;
    if (lossRanks > killerPlayer.loss) {
      killerPlayer = {
        name: p.name,
        points: pts,
        loss: lossRanks,
        effectivePts: -effectivePtsLost,
        clubId: p.clubId,
        events: p.events,
        impact: p.impact ?? {
          myMul: 0,
          localEO: eo,
          relativeEO: (0 - eo) * 100,
          effectivePoints: -effectivePtsLost,
          ranksGained: -lossRanks,
        },
      };
    }
  }

  const benchedPoints = (dct.benchzz || []).reduce(
    (sum, pid) => sum + (calcPts[String(pid)] || dct.calcplayerptsd[String(pid)] || 0),
    0
  );

  const rankDetails: RankDetails = {
    managerName: dct.name,
    safety: typeof dct.safety_score === 'number' ? dct.safety_score : 0,
    points: dct.scores[0] + dct.bench, // Gross points (before hit)
    totalPoints: dct.scores[3] + dct.bench,
    benched: benchedPoints,
    transferCost: Math.abs(dct.scores[1]),
    gwRank: dct.GWrank || -1,
    top10kAvg: parseAvg(avgT),
    eliteAvg: avgE ? parseAvg(avgE) : 0,
    overallAvg: parseAvg(avgT2),
    pointsGained: typeof dct.safety_score === 'number' 
      ? dct.scores[2] + dct.bench - dct.safety_score 
      : 0,
    ranksGained: dct.rank_gain,
    rankPreSubs: dct.new,
    oldRank: dct.old,
    // Sign of change % must match ranksGained: positive = improvement (up), negative = drop (down)
    changePercent: dct.rank_gain > 0 ? Math.abs(dct.change) : dct.rank_gain < 0 ? -Math.abs(dct.change) : 0,
    rankPostSubs: dct.new_sim,
    pointsToNextMilestone: dct.dist,
    nextMilestone: dct.off_to,
    pointsToTop10k: dct.milestone_table?.[4]?.[3] || 0,
    star: starPlayer ? { 
      name: starPlayer.name, 
      points: Math.round(starPlayer.rawPts * 10) / 10, // Real points × 1 (no myMul/captain)
      gain: starPlayer.gainValue, 
      effectivePts: starPlayer.effectivePts ?? starPlayer.impact?.effectivePoints ?? 0,
      clubId: starPlayer.clubId,
      events: starPlayer.events,
      impact: starPlayer.impact,
    } : { name: '', points: 0, gain: 0, effectivePts: 0, clubId: 0 },
    flop: flopPlayer ? { 
      name: flopPlayer.name, 
      points: Math.round(flopPlayer.rawPts * 10) / 10, // Real points × 1 (no myMul/captain)
      gain: flopPlayer.gainValue, 
      effectivePts: flopPlayer.effectivePts ?? flopPlayer.impact?.effectivePoints ?? 0,
      clubId: flopPlayer.clubId,
      events: flopPlayer.events,
      impact: flopPlayer.impact,
    } : { name: '', points: 0, gain: 0, effectivePts: 0, clubId: 0 },
    killer: killerPlayer.name ? killerPlayer : { name: '', points: 0, loss: 0, effectivePts: 0, clubId: 0 },
    lastUpdated: dct.time,
    milestoneBracket,
    scaledOnePt: effectiveOnePt,
    rankScaleFactor,
  };
  
  // Build FPLData structure (muls and processedFeedEvents already built above for scale factor)

  // --- Games/matches (legacy uses server-provided snapshot; we mirror structure from games.json)
  const matchesFromGames: Match[] = (liveData?.games || []).map((g, idx) => {
    const homeId = TEAM_NAME_TO_ID[g.h] || 0;
    const awayId = TEAM_NAME_TO_ID[g.a] || 0;

    const mapScorerList = (arr?: [number, number][]) =>
      (arr || []).flatMap(([pid, c]) => {
        const name = getPlayerName(pid, playerNames);
        return Array.from({ length: Math.max(0, Number(c) || 0) }, () => name);
      });

    const mapBps = (arr?: Array<[number, number] | [number, number, number]>) => (arr || []).map((entry) => {
      const [pid, val, bonus] = entry;
      return {
        name: getPlayerName(pid, playerNames),
        points: Number(val) || 0,
        bonus: typeof bonus === 'number' ? bonus : 0,
        pid,
      };
    });

    const mapDefcon = (arr?: Array<[number, number | string] | [number, number | string, number]>) => (arr || []).map((entry) => {
      const [pid, val, bonusGained] = entry;
      return {
        name: getPlayerName(pid, playerNames),
        rating: String(val),
        ...(typeof bonusGained === 'number' && { bonusGained }),
        pid,
      };
    });

    const mapSaves = (arr?: [number, number][]) => (arr || []).map(([pid, count]) => ({
      name: getPlayerName(pid, playerNames),
      count: Number(count) || 0,
    }));

    // Status mapping (best-effort)
    const st = String(g.st || '').toLowerCase();
    const status: Match['status'] = st.includes('done') || st.includes('finished') || st.includes('official')
      ? 'done'
      : (st.includes('live') || st.includes("'") ? 'live' : 'upcoming');

    // Live minute from API (same field fallbacks as mobile Rank.js: g?.minute ?? g?.Minute ?? g?.min ?? g?.Min)
    const gAny = g as { minute?: number; Minute?: number; min?: number; Min?: number };
    const rawMinute = gAny.minute ?? gAny.Minute ?? gAny.min ?? gAny.Min;
    const n = typeof rawMinute === 'number' ? rawMinute : parseInt(String(rawMinute ?? ''), 10);
    const minuteVal = Number.isFinite(n) && n >= 0 ? n : undefined;

    return {
      id: String(g.game_id ?? idx + 1),
      homeTeam: { name: g.h, clubId: homeId, score: Number(g.hs) || 0 },
      awayTeam: { name: g.a, clubId: awayId, score: Number(g.as) || 0 },
      status,
      ...(minuteVal !== undefined && { minute: minuteVal }),
      scorers: {
        home: mapScorerList(g.goals?.h),
        away: mapScorerList(g.goals?.a),
      },
      assists: {
        home: mapScorerList(g.assists?.h),
        away: mapScorerList(g.assists?.a),
      },
      saves: {
        home: mapSaves(g.saves?.h),
        away: mapSaves(g.saves?.a),
      },
      ownGoals: (g as { own_goals?: { h?: [number, number][]; a?: [number, number][] } }).own_goals
        ? {
            home: mapScorerList((g as { own_goals?: { h?: [number, number][]; a?: [number, number][] } }).own_goals?.h),
            away: mapScorerList((g as { own_goals?: { h?: [number, number][]; a?: [number, number][] } }).own_goals?.a),
          }
        : undefined,
      bpsHome: mapBps(g.bps?.h),
      bpsAway: mapBps(g.bps?.a),
      defconHome: mapDefcon(g.defcon?.h),
      defconAway: mapDefcon(g.defcon?.a),
    };
  });

  const gamesInfo = matchesFromGames.map(m => ({ id: m.id, name: `${m.homeTeam.name} vs ${m.awayTeam.name}` }));

   const fplData: FPLData = {
    teamName: dct.name,
    managerName: dct.name,
    gameweek: dct.curgw,
    activeChip: dct.chip || undefined,
    leagues: dct.options?.map(([id, name]) => ({ id, name })) || [],
    
    greenArrowStatus: {
       yourPoints: dct.scores[0] + dct.bench, // Gross points (before hit)
      safetyPoints: typeof dct.safety_score === 'number' ? dct.safety_score : 0,
      newRank: dct.new_sim,
      oldRank: dct.old,
      milestoneBracket,
    },
    
    captainStatus: {
      name: getPlayerName(captainId, playerNames),
      points: (calcPts[String(captainId)] ?? dct.calcplayerptsd?.[String(captainId)] ?? 0) * (isTC ? 3 : 2),
      status: convertStatus(dct.status?.[String(captainId)] || 'd'),
      clubId: getPlayerClubId(captainId, teams),
      vsTop10k: capT,
      vsElite: capE,
      vsOverall: Number.isFinite(capO) ? capO : undefined,
    },
    
    playStatus: (() => {
      // Build fixture counts per team from games data (for Top10k/Elite EO-weighted counts)
      const liveFixturesByTeam: Record<number, number> = {};
      if (liveData?.games) {
        for (const g of liveData.games) {
          const homeId = TEAM_NAME_TO_ID[g.h] || 0;
          const awayId = TEAM_NAME_TO_ID[g.a] || 0;
          const st = String(g.st || '').toLowerCase();
          const isDone = st.includes('done') || st.includes('finished') || st.includes('official');
          const isLive = !isDone && (st.includes('live') || st.includes("'"));
          if (isLive) {
            liveFixturesByTeam[homeId] = (liveFixturesByTeam[homeId] || 0) + 1;
            liveFixturesByTeam[awayId] = (liveFixturesByTeam[awayId] || 0) + 1;
          }
        }
      }
      const hasGameData = liveData?.games && liveData.games.length > 0;

      // User's inPlay / toPlay: from same source as comparison table "Players" row (dct.games_played e.g. "7/12" => 5 to play)
      let inPlay = 0;
      let toPlay = 0;
      if (dct.games_played && !isNA(dct.games_played)) {
        const gpParts = gamesPlayedStr.split('/');
        if (gpParts.length === 2) {
          const played = parseFloat(gpParts[0]) || 0;
          const total = parseFloat(gpParts[1]) || 0;
          toPlay = Math.max(0, Math.round((total - played) * 10) / 10);
          inPlay = startingIds.filter((pid) => (dct.status || {})[String(pid)] === 'l').length;
        }
      }
      if (inPlay === 0 && toPlay === 0) {
        const statusMap = dct.status || {};
        inPlay = startingIds.filter((pid) => statusMap[String(pid)] === 'l').length;
        toPlay = startingIds.filter((pid) => statusMap[String(pid)] === 'y').length;
      }

      // Top 10k / Elite in-play: sum EO of players with live status (same logic as Live Battle)
      const calcInPlayFromEO = (eoRecord: Record<string, number>) => {
        let sum = 0;
        const statusMap = dct.status || {};
        for (const pidStr of Object.keys(eoRecord)) {
          if (statusMap[pidStr] !== 'l') continue;
          const eoVal = Number(eoRecord[pidStr]) || 0;
          if (eoVal <= 0) continue;
          let liveCount = 1;
          if (hasGameData) {
            const pid = parseInt(pidStr, 10);
            if (!Number.isNaN(pid)) {
              const teamId = getPlayerClubId(pid, teams);
              liveCount = liveFixturesByTeam[teamId] || 1;
            }
          }
          sum += eoVal * liveCount;
        }
        return Math.round(sum * 10) / 10;
      };
      let inPlayTop10k = calcInPlayFromEO(top10k);
      let inPlayElite = calcInPlayFromEO(elite);
      let inPlayOverall = calcInPlayFromEO(local);

      // Parse fpt/fpe the same way the table does: "played/total" → to play = remaining (total - played).
      // Top10k/Elite to-play are read from the same source as the table (dct.fpt, dct.fpe); we do not
      // subtract our EO-derived inPlay here so the top always matches the table during live games.
      const parseRemainingFromTable = (fStr: string | undefined): number => {
        if (!fStr) return 0;
        const parts = String(fStr).split('/');
        if (parts.length === 2) {
          const playedT = parseFloat(parts[0]) || 0;
          const totalT = parseFloat(parts[1]) || 0;
          return Math.round(Math.max(0, totalT - playedT) * 10) / 10;
        }
        const n = parseFloat(String(fStr));
        return Number.isFinite(n) ? Math.max(0, n) : 0;
      };
      const toPlayTop10k = parseRemainingFromTable(fptStr);
      const toPlayElite = parseRemainingFromTable(fpeStr);
      const toPlayOverall = parseRemainingFromTable(fpoStr);

      return {
        inPlay,
        toPlay,
        inPlayTop10k,
        toPlayTop10k,
        inPlayElite,
        toPlayElite,
        inPlayOverall,
        toPlayOverall,
        templateMatch: templatePct,
        templateRating: templatePct > 80 ? 'Very Template' 
          : templatePct > 70 ? 'Moderately Template'
          : templatePct > 50 ? 'Moderately Differential'
          : 'Very Differential',
      };
    })(),
    
    players: {
      goalkeeper: goalkeepers[0] || { id: '0', name: '', clubId: 0, points: 0, status: 'not-playing', ownership: { top10k: 0, local: 0, elite: 0 } },
      goalkeepers, // full array so Bench Boost can show both GKs on pitch
      defenders,
      midfielders,
      forwards,
      bench,
    },
    
    differentials,
    threats,
    /** False until Top10k/local EO maps have real values — UI should hide mega-diff claims */
    ownershipReady,
    
    // Unified threats - single source of truth (empty when EO not ready)
    unifiedThreats: ownershipReady ? processThreats({
      dct,
      players: playerNames,
      teams,
      types,
      local: localReady ? local : {},
      top10k: top10kReady ? top10k : {},
      calcPoints: calcPts,
      predictions,
    }) : [],
    
    matches: matchesFromGames,
    events: processedFeedEvents,
    games: gamesInfo,
    calcPoints: calcPts,
    calcPointsPreGame: liveData?.calcPoints ?? {},

    rankDetails,
    
    // Team pitch: use getBreakdown(dct.explaind) so popups show "stat" and "stat Game 2" separate (same as differentials/threats)
    teamEventsPitch: (() => {
      const mapGk = (p: Player) => ({
        id: p.id,
        name: p.name,
        clubId: p.clubId,
        points: p.points,
        status: p.status,
        emoji: p.emoji,
        events: p.events || {},
        eventsBreakdown: getBreakdown(dct.explaind?.[p.id]) ?? p.eventsBreakdown,
        impact: p.impact,
        priceProgress: p.priceProgress,
        isCaptain: p.isCaptain,
      });
      return {
      goalkeeper: goalkeepers[0] ? mapGk(goalkeepers[0]) : { id: '0', name: '', clubId: 0, points: 0, status: 'played' as const, events: {} },
      goalkeepers: isBenchBoost && goalkeepers.length > 0 ? goalkeepers.map(mapGk) : undefined,
      defenders: defenders.map(p => ({
        id: p.id,
        name: p.name,
        clubId: p.clubId,
        points: p.points,
        status: p.status,
        emoji: p.emoji,
        events: p.events || {},
        eventsBreakdown: getBreakdown(dct.explaind?.[p.id]) ?? p.eventsBreakdown,
        impact: p.impact,
        priceProgress: p.priceProgress,
        isCaptain: p.isCaptain,
      })),
      midfielders: midfielders.map(p => ({
        id: p.id,
        name: p.name,
        clubId: p.clubId,
        points: p.points,
        status: p.status,
        emoji: p.emoji,
        events: p.events || {},
        eventsBreakdown: getBreakdown(dct.explaind?.[p.id]) ?? p.eventsBreakdown,
        impact: p.impact,
        priceProgress: p.priceProgress,
        isCaptain: p.isCaptain,
      })),
      forwards: forwards.map(p => ({
        id: p.id,
        name: p.name,
        clubId: p.clubId,
        points: p.points,
        status: p.status,
        emoji: p.emoji,
        events: p.events || {},
        eventsBreakdown: getBreakdown(dct.explaind?.[p.id]) ?? p.eventsBreakdown,
        impact: p.impact,
        priceProgress: p.priceProgress,
        isCaptain: p.isCaptain,
      })),
    };
    })(),
    
    teamComparison: (() => {
      // Extract net score from string (e.g. "44.06 (-0.31) = 43.75" -> "43.75", "39.44" -> "39.44")
      const netScore = (s: string): string => {
        if (!s || isNA(s)) return '0';
        const eq = s.indexOf(' = ');
        if (eq >= 0) return s.slice(eq + 3).trim();
        const m = s.match(/[\d.]+/);
        return m ? m[0] : '0';
      };
      const buds = Array.isArray(dct.buds) ? dct.buds : [];
      return [
        {
          stat: 'Score',
          yourTeam: String((dct.scores?.[2] ?? 0) + (dct.bench ?? 0)),
          top10k: netScore(avgT),
          overall: netScore(avgT2),
          legendary: netScore(avgE || ''),
        },
        {
          stat: 'Players',
          yourTeam: gamesPlayedStr,
          top10k: fptStr,
          overall: fpoStr,
          legendary: fpeStr,
        },
        (() => {
          // buds from API are "£56.5/£83" = to play (remaining) / total; show "Budget played so far" as played/total = (total - remaining)/total
          const budgetPlayedSoFar = (v: string | number | undefined): string => {
            if (isNA(v)) return '£0.0';
            if (typeof v === 'string' && v.includes('/')) {
              const parts = v.split('/').map((s) => parseFloat(s.replace(/^£\s*/, '').trim()));
              const remaining = Number.isFinite(parts[0]) ? parts[0] : 0;
              const total = Number.isFinite(parts[1]) ? parts[1] : 0;
              const played = Math.max(0, Math.round((total - remaining) * 10) / 10);
              return `£${played.toFixed(1)}/£${total.toFixed(1)}`;
            }
            const n = typeof v === 'number' ? v : (typeof v === 'string' ? parseFloat(v.replace(/^£\s*/, '')) : NaN);
            return Number.isFinite(n) ? `£${n.toFixed(1)}` : '£0.0';
          };
          return {
            stat: 'comparison.budgetPlayedSoFar',
            yourTeam: budgetPlayedSoFar(buds[0]),
            top10k: budgetPlayedSoFar(buds[1]),
            overall: budgetPlayedSoFar(buds[2]),
            legendary: budgetPlayedSoFar(buds[3]),
          };
        })(),
        {
          stat: '(c) pts',
          yourTeam: capPts,
          top10k: capT,
          overall: capO,
          legendary: capE,
        },
        // Autosubs row: only when autosubs not yet finalized (!aut)
        // Your autosub increase = sum of points from auto array; benchmarks = a_t, a_o, a_e
        // When aut=true, these are already baked into Score row – no separate row
        ...(dct.aut !== true
          ? [
              {
                stat: 'comparison.autosubs',
                yourTeam: (dct.auto || []).reduce(
                  (sum, pid) => sum + (calcPts[String(pid)] ?? dct.calcplayerptsd?.[String(pid)] ?? 0),
                  0
                ),
                top10k: dct.a_t ?? '',
                overall: dct.a_o ?? '',
                legendary: dct.a_e ?? dct.a_t ?? '',
              },
            ]
          : []),
      ];
    })(),
    
    // Rank gains pitch - only include players with POSITIVE impact (myMul > eo)
    // Players with negative impact are threats, not gains
    // Use raw points for totalRanks: (myMul - eo) * rawPts * one_pt. p.points is display (raw*myMul), so don't double-count captain.
    rankGainsPitch: (() => {
      const makeGainPlayer = (p: Player) => {
        const pid = parseInt(p.id);
        const eo = local[p.id] || 0;
        const myMul = p.isCaptain ? (isTC ? 3 : 2) : 1;
        const impactPct = (myMul - eo) * 100;
        
        // Skip if negative impact (they're a threat, not a gain)
        if (impactPct < 0) return null;
        
        const rawPts = myMul > 0 ? p.points / myMul : 0;
        const totalRanks = Math.round((myMul - eo) * rawPts * effectiveOnePt);
        return {
          name: p.name,
          clubId: p.clubId,
          points: p.points,
          ranksPerPoint: Math.round(effectiveOnePt * (myMul - eo)),
          totalRanks,
          priceProgress: getPriceProgress(p.id),
          status: p.status,
          emoji: p.emoji,
          events: p.events,
          eventsBreakdown: p.eventsBreakdown,
          impact: p.impact,
        };
      };
      
      const gkGains = goalkeepers.map(makeGainPlayer).filter(Boolean) as RankGainsPlayer[];
      const gkGain = gkGains[0] || null;
      
      return {
        goalkeeper: gkGain || { name: '', clubId: 0, points: 0, ranksPerPoint: 0, totalRanks: 0, priceProgress: 0 },
        goalkeepers: isBenchBoost && gkGains.length > 0 ? gkGains : undefined,
        defenders: defenders.map(makeGainPlayer).filter(Boolean) as RankGainsPlayer[],
        midfielders: midfielders.map(makeGainPlayer).filter(Boolean) as RankGainsPlayer[],
        forwards: forwards.map(makeGainPlayer).filter(Boolean) as RankGainsPlayer[],
      };
    })(),
    
    threatsTeam: (() => {
      // Build threats by position from all threats
      // Uses BOTH local and top10k ownership to catch all significant threats
      const threatGks: ThreatPlayer[] = [];
      const threatDefs: ThreatPlayer[] = [];
      const threatMids: ThreatPlayer[] = [];
      const threatFwds: ThreatPlayer[] = [];
      const addedThreatIds = new Set<string>();
      
      const addThreatByPosition = (pidStr: string, eo: number, myMul: number = 0) => {
        if (addedThreatIds.has(pidStr)) return;
        // 5% threshold - for non-owned OR owned with negative impact
        const impactPct = (myMul - eo) * 100;
        if (impactPct > -5) return; // Only include threats (negative impact)
        
        const pid = parseInt(pidStr);
        const points = calcPts[pidStr] || dct.calcplayerptsd[pidStr] || 0;
        const position = getPlayerPosition(pid, types);
        const effectivePts = eo * points;
        const statusCode = dct.status[pidStr] || 'd';
        const isBenched = myMul === 0 && yourPlayerIds.has(pidStr);
        
        const threatPlayer: ThreatPlayer = {
          name: getPlayerName(pid, playerNames),
          clubId: getPlayerClubId(pid, teams),
          points,
          eo: eo * 100,
          ranksLost: Math.round(effectivePts * effectiveOnePt),
          priceProgress: getPriceProgress(pidStr),
          emoji: points >= 5 ? '😔' : '🙏',
          status: isBenched ? 'bench' : convertStatus(statusCode),
          isAvailable: statusCode !== 'd' && statusCode !== 'm', // d=doubtful, m=missing
        };
        
        switch (position) {
          case 1: threatGks.push(threatPlayer); break;
          case 2: threatDefs.push(threatPlayer); break;
          case 3: threatMids.push(threatPlayer); break;
          case 4: threatFwds.push(threatPlayer); break;
        }
        addedThreatIds.add(pidStr);
      };
      
      // (1) Threats from local ownership (around your rank) - NON-OWNED
      for (const [pidStr, eo] of Object.entries(local)) {
        if (yourPlayerIds.has(pidStr)) continue;
        addThreatByPosition(pidStr, eo, 0);
      }
      
      // (2) Threats from top10k ownership (fallback for yet-to-play) - NON-OWNED
      for (const [pidStr, eo] of Object.entries(top10k)) {
        if (yourPlayerIds.has(pidStr)) continue;
        if (eo < 0.05) continue; // 5% threshold for top10k fallback
        addThreatByPosition(pidStr, eo, 0);
      }
      
      // (3) OWNED players with negative impact (EO > myMul) - e.g., Haaland, Wilson
      for (const pidStr of yourPlayerIds) {
        const pid = parseInt(pidStr);
        if (Number.isNaN(pid)) continue;
        
        // Use local first, fallback to top10k
        const eo = local[pidStr] || top10k[pidStr] || 0;
        const myMul = yourMuls.get(pid) ?? 1;
        
        // Only include if negative impact (EO > myMul)
        if ((myMul - eo) >= 0) continue;
        
        addThreatByPosition(pidStr, eo, myMul);
      }
      
      // Sort each by ranks lost
      threatGks.sort((a, b) => b.ranksLost - a.ranksLost);
      threatDefs.sort((a, b) => b.ranksLost - a.ranksLost);
      threatMids.sort((a, b) => b.ranksLost - a.ranksLost);
      threatFwds.sort((a, b) => b.ranksLost - a.ranksLost);
      
      return {
        goalkeeper: threatGks[0] || { name: '', clubId: 0, points: 0, eo: 0, ranksLost: 0, priceProgress: 0 },
        defenders: threatDefs.slice(0, 6),
        midfielders: threatMids.slice(0, 6),
        forwards: threatFwds.slice(0, 6),
        // Also return full GK list for the new pitch view
        goalkeepers: threatGks.slice(0, 6),
      };
    })(),
    
    gwSummary: (() => {
      // Find main star (top scorer from your team)
      const allStarting = [...goalkeepers, ...defenders, ...midfielders, ...forwards];
      const mainStar = allStarting.reduce((best, p) => 
        p.points > best.points ? p : best, 
        { name: '', points: 0, clubId: 0 } as { name: string; points: number; clubId: number }
      );
      
      return {
        gameweek: dct.curgw,
        points: dct.scores[2] + dct.bench,
        transferCost: Math.abs(dct.scores[1]),
        rank: dct.new_sim,
        mainStar: { name: mainStar.name, points: mainStar.points, clubId: mainStar.clubId },
        managerName: dct.name.toUpperCase(),
        cardType: dct.new_sim <= 10000 ? 'gold' : dct.new_sim <= 100000 ? 'silver' : 'bronze',
        formation: {
          fwd: forwards.reduce((sum, p) => sum + p.points, 0),
          mid: midfielders.reduce((sum, p) => sum + p.points, 0),
          def: defenders.reduce((sum, p) => sum + p.points, 0),
          gk: goalkeepers.reduce((sum, p) => sum + p.points, 0),
        },
        safety: typeof dct.safety_score === 'number' ? dct.safety_score : 0,
        ptsGain: typeof dct.safety_score === 'number' 
          ? dct.scores[2] + dct.bench - dct.safety_score 
          : 0,
        rankChange: toSafeNumber(dct.change, 0),
        template: templatePct,
      };
    })(),
    
    teamRatings: {
      templateRating: templatePct > 80 ? 'Very Template' 
        : templatePct > 70 ? 'Moderately Template'
        : templatePct > 50 ? 'Moderately Differential'
        : 'Very Differential',
      templatePercentage: templatePct,
      positions: (() => {
        const getRelRating = (pct: number): 'Light' | 'Average' | 'Heavy' => 
          pct > 35 ? 'Heavy' : pct < 20 ? 'Light' : 'Average';
        const r0 = toSafeNumber(dct.reliances?.[0], 0);
        const r1 = toSafeNumber(dct.reliances?.[1], 0);
        const r2 = toSafeNumber(dct.reliances?.[2], 0);
        const r3 = toSafeNumber(dct.reliances?.[3], 0);
        return [
          { position: 'GoalKeeper', rating: getRelRating(r0), percentage: r0 },
          { position: 'Defence', rating: getRelRating(r1), percentage: r1 },
          { position: 'Midfield', rating: getRelRating(r2), percentage: r2 },
          { position: 'Attack', rating: getRelRating(r3), percentage: r3 },
        ];
      })(),
    },
    
    yourTransfers: (() => {
      // Build enriched transfer player (events, impact, priceProgress) for any player
      const enrichTransferPlayer = (playerId: number) => {
        const pidStr = String(playerId);
        const pts = calcPts[pidStr] || dct.calcplayerptsd[pidStr] || 0;
        const localEo = local[pidStr] ?? elite[pidStr] ?? 0;
        const myMul = yourPlayerIds.has(pidStr) ? (yourMuls.get(playerId) ?? 1) : 0;
        const impactPct = (myMul - localEo) * 100;
        const effectivePts = (myMul - localEo) * pts;
        const impact: PlayerImpact = {
          myMul,
          localEO: localEo,
          relativeEO: impactPct,
          effectivePoints: Math.round(effectivePts * 10) / 10,
          ranksGained: Math.round(effectivePts * effectiveOnePt),
        };
        return {
          id: pidStr,
          name: getPlayerName(playerId, playerNames),
          clubId: getPlayerClubId(playerId, teams),
          points: pts,
          status: convertStatus(dct.status[pidStr] || 'd'),
          events: parseEvents(dct.explaind[pidStr]),
          impact,
          priceProgress: getPriceProgress(playerId),
        };
      };
      // NOTE: DCT provides transfers as [inId, outId] (API order is reversed)
      // Gain is simple: inPts - outPts (direct point difference)
      const transfers = dct.transfers.map(([inId, outId]) => {
        const inPts = calcPts[String(inId)] || dct.calcplayerptsd[String(inId)] || 0;
        const outPts = calcPts[String(outId)] || dct.calcplayerptsd[String(outId)] || 0;
        return {
          playerIn: enrichTransferPlayer(inId),
          playerOut: enrichTransferPlayer(outId),
          immediateGain: inPts - outPts,
        };
      });
      
      const totalGain = transfers.reduce((sum, t) => sum + t.immediateGain, 0);
      
      return {
        transfers,
        totalGain,
        transferCost: Math.abs(dct.scores[1]),
      };
    })(),
    
    popularTransfers: (() => {
      // Build enriched transfer player (events, impact, priceProgress) for any player
      const enrichTransferPlayer = (playerId: number) => {
        const pidStr = String(playerId);
        const pts = calcPts[pidStr] || dct.calcplayerptsd[pidStr] || 0;
        const localEo = local[pidStr] ?? elite[pidStr] ?? 0;
        const myMul = yourPlayerIds.has(pidStr) ? (yourMuls.get(playerId) ?? 1) : 0;
        const impactPct = (myMul - localEo) * 100;
        const effectivePts = (myMul - localEo) * pts;
        const impact: PlayerImpact = {
          myMul,
          localEO: localEo,
          relativeEO: impactPct,
          effectivePoints: Math.round(effectivePts * 10) / 10,
          ranksGained: Math.round(effectivePts * effectiveOnePt),
        };
        return {
          id: pidStr,
          name: getPlayerName(playerId, playerNames),
          clubId: getPlayerClubId(playerId, teams),
          points: pts,
          status: convertStatus(dct.status[pidStr] || 'd'),
          events: parseEvents(dct.explaind[pidStr]),
          impact,
          priceProgress: getPriceProgress(playerId),
        };
      };
      // dct.common = [[[inId, outId], count], ...] - count is frequency not percentage
      // Gain is simple: inPts - outPts (direct point difference)
      if (!dct.common || !Array.isArray(dct.common)) return [];
      
      return dct.common.slice(0, 10).map(([[inId, outId], count]) => {
        const inPts = calcPts[String(inId)] || dct.calcplayerptsd[String(inId)] || 0;
        const outPts = calcPts[String(outId)] || dct.calcplayerptsd[String(outId)] || 0;
        return {
          percentage: count, // This is the count/frequency
          playerIn: enrichTransferPlayer(inId),
          playerOut: enrichTransferPlayer(outId),
          immediateGain: inPts - outPts,
        };
      });
    })(),
    
    // Main threats table - includes both non-owned AND owned players with negative impact
    // eo = (myMul - EO) * 100 (negative for threats), effectivePoints = negative points lost
    // Uses BOTH local ownership AND top10k to catch all significant threats
    mainThreats: (() => {
      const mainThreatsList: MainThreat[] = [];
      const addedPlayerIds = new Set<string>();
      
      // Helper to add a threat player
      const addThreat = (pidStr: string, eo: number, myMul: number) => {
        if (addedPlayerIds.has(pidStr)) return;
        
        const pid = parseInt(pidStr);
        if (Number.isNaN(pid)) return;
        
        const impactPct = (myMul - eo) * 100;
        
        // Only include if impact <= -5% (i.e., abs(EO - myMul) >= 5%)
        if (impactPct > -5) return;
        
        const points = calcPts[pidStr] || dct.calcplayerptsd[pidStr] || 0;
        const statusCode = dct.status[pidStr] || 'd';
        const isBenched = myMul === 0 && yourPlayerIds.has(pidStr);
        
        // Points lost = negative (eo - myMul) * points
        const pointsLost = -((eo - myMul) * points);
        
        mainThreatsList.push({
          name: getPlayerName(pid, playerNames),
          clubId: getPlayerClubId(pid, teams),
          eo: impactPct, // (myMul - EO) * 100
          liveScore: points,
          effectivePoints: pointsLost, // negative points lost
          status: isBenched ? 'bench' : convertStatus(statusCode),
        });
        
        addedPlayerIds.add(pidStr);
      };
      
      // (1) Non-owned players as threats from LOCAL ownership (around your rank)
      for (const [pidStr, eo] of Object.entries(local)) {
        if (yourPlayerIds.has(pidStr)) continue;
        addThreat(pidStr, eo, 0);
      }
      
      // (2) Non-owned players from TOP10K ownership (fallback for yet-to-play players)
      for (const [pidStr, eo] of Object.entries(top10k)) {
        if (yourPlayerIds.has(pidStr)) continue;
        if (eo < 0.05) continue; // 5% threshold for top10k fallback
        if (addedPlayerIds.has(pidStr)) continue; // Already added from local
        addThreat(pidStr, eo, 0);
      }
      
      // (3) Owned players with negative impact (EO > myMul)
      for (const pidStr of yourPlayerIds) {
        const pid = parseInt(pidStr);
        if (Number.isNaN(pid)) continue;
        
        // Use local first, fallback to top10k
        const eo = local[pidStr] || top10k[pidStr] || 0;
        const myMul = yourMuls.get(pid) ?? 1;
        
        // Only include if negative impact
        if ((myMul - eo) * 100 >= 0) continue;
        
        addThreat(pidStr, eo, myMul);
      }
      
      // Sort by most negative points lost (most dangerous first)
      return mainThreatsList.sort((a, b) => a.effectivePoints - b.effectivePoints).slice(0, 20);
    })(),
    
    liveTotals: dct.milestone_table?.map(([rank, points, postSubs, ahead]) => ({
      rank,
      points,
      pointsPostAutoSubs: postSubs,
      howFarAhead: ahead,
    })) || [],
    
    // PL Team Effect calculation
    plTeamEffect: (() => {
      const yourPointsByTeam: Record<number, number> = {};
      const avgPointsByTeam: Record<number, number> = {};
      
      // Your players' points by team
      for (const playerId of startingIds) {
        const teamId = getPlayerClubId(playerId, teams);
        const multiplier = playerId === captainId ? (isTC ? 3 : 2) : 1;
        const points = (calcPts[String(playerId)] || dct.calcplayerptsd[String(playerId)] || 0) * multiplier;
        yourPointsByTeam[teamId] = (yourPointsByTeam[teamId] || 0) + points;
      }
      
      // Avg points from all players around your rank
      for (const [playerId, eo] of Object.entries(local)) {
        const teamId = getPlayerClubId(parseInt(playerId), teams);
        const points = (calcPts[playerId] || dct.calcplayerptsd[playerId] || 0) * eo;
        avgPointsByTeam[teamId] = (avgPointsByTeam[teamId] || 0) + points;
      }
      
      const result = [];
      for (let i = 1; i <= 20; i++) {
        const yourPoints = yourPointsByTeam[i] || 0;
        const avgPoints = avgPointsByTeam[i] || 0;
        result.push({
          team: TEAM_ID_TO_NAME[i] || `Team ${i}`,
          clubId: i,
          yourPoints,
          avgPointsAroundYou: avgPoints,
          gain: yourPoints - avgPoints,
        });
      }
      
      return result.sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));
    })(),
    
    clonesInfo: (() => {
      // Parse clones data from dct
      // dct.clones = [count, [clone_ids...]]
      // dct.clone_info = [avg_similarity, most_duplicated_team_id, shared_players] - shared_players is decimal (e.g. 6.7)
      // dct.cumulatives = overlap distribution array
      const cloneCount = Array.isArray(dct.clones) && dct.clones[0] ? dct.clones[0] : 0;
      const cloneInfo = Array.isArray(dct.clone_info) ? dct.clone_info : [];
      const avgSimilarity = typeof dct.avg_similarity === 'number' ? dct.avg_similarity : (cloneInfo[0] || 0);
      const mostDuplicatedTeam = typeof cloneInfo[1] === 'number' ? cloneInfo[1] : 0;
      const rawShared = typeof cloneInfo[2] === 'number' ? cloneInfo[2] : 0;
      const sharedPlayers = rawShared >= 0 ? rawShared : avgSimilarity;
      
      // Build overlap distribution from cumulatives
      const cumulatives = Array.isArray(dct.cumulatives) ? dct.cumulatives : [];
      const overlapDistribution = cumulatives.map((pct, idx) => ({
        players: 15 - idx,
        percentage: typeof pct === 'number' ? pct : 0,
      })).filter(d => d.percentage > 0);
      
      return {
        cloneCount,
        averageClonesPerManager: avgSimilarity,
        mostDuplicatedTeam,
        sharedPlayers,
        cloneRating: Math.round(avgSimilarity * 100) / 100,
        overlapDistribution,
      };
    })(),
  };
  
  return fplData;
}
