// Threats & Differentials Processing Service
// Processes player data to identify threats (players you don't own that hurt your rank)
// and differentials (players you own with low ownership that help your rank)

import { TEAM_ID_TO_NAME } from './fpl-static-data';
import type { 
  FlaskDCT, 
  PlayersJSON, 
  TeamsJSON, 
  TypesJSON,
  Top10kOwnership, 
  LocalOwnership 
} from '@/types/flask-dct';
import type { DifferentialPlayer, ThreatPlayer, MainThreat } from '@/types/fpl-data';

// Threshold for considering a player as a differential
const DIFFERENTIAL_THRESHOLD = 0.75; // 75% gain over local EO

// Threshold for considering a player as a threat
const THREAT_THRESHOLD = 0.05; // 5% EO

interface DangerPlayer {
  name: string;
  clubId: number;
  playerId: number;
  points: number;
  eo: number;
  effectivePoints: number;
  position: number;
}

// Calculate differentials from your team
export function calculateDifferentials(
  dct: FlaskDCT,
  players: PlayersJSON,
  teams: TeamsJSON,
  types: TypesJSON,
  local: LocalOwnership
): DifferentialPlayer[] {
  const captainId = dct.eo[dct.eo.length - 1];
  const isTC = dct.eo.length === 13 && dct.eo.filter(e => e === captainId).length === 3;
  const startingIds = [...new Set(dct.eo)].slice(0, 11);
  
  const differentials: DifferentialPlayer[] = [];
  
  for (const playerId of startingIds) {
    const localEO = local[String(playerId)] || 0;
    const multiplier = playerId === captainId ? (isTC ? 3 : 2) : 1;
    const gain = multiplier - localEO;
    
    if (gain >= DIFFERENTIAL_THRESHOLD) {
      const points = dct.calcplayerptsd[String(playerId)] || 0;
      const status = dct.status[String(playerId)] || 'd';
      
      let emoji = '🎲';
      if (status === 'y' || (status === 'l' && points < 5)) {
        emoji = '🎲';
      } else if (points >= 5) {
        emoji = '⭐';
      } else {
        emoji = '👎';
      }
      
      differentials.push({
        name: players[String(playerId)] || `Player #${playerId}`,
        clubId: teams[String(playerId)] || 0,
        points: points * multiplier,
        impact: gain * 100,
        emoji,
      });
    }
  }
  
  return differentials.sort((a, b) => b.impact - a.impact);
}

// Calculate threats from players you don't own
export function calculateThreats(
  dct: FlaskDCT,
  players: PlayersJSON,
  teams: TeamsJSON,
  types: TypesJSON,
  local: LocalOwnership,
  top10k: Top10kOwnership
): DangerPlayer[] {
  const yourPlayerIds = new Set([
    ...new Set(dct.eo),
    ...dct.benchzz,
    ...dct.auto,
  ].map(String));
  
  const threats: DangerPlayer[] = [];
  
  // Go through all players with local ownership
  for (const [playerId, eo] of Object.entries(local)) {
    if (yourPlayerIds.has(playerId)) continue; // Skip your own players
    if (eo < THREAT_THRESHOLD) continue; // Skip low ownership players
    
    const points = dct.calcplayerptsd[String(playerId)] || 0;
    const effectivePoints = eo * points; // Points you lose relative to average
    
    if (effectivePoints > 0.1) { // Only include meaningful threats
      threats.push({
        name: players[playerId] || `Player #${playerId}`,
        clubId: teams[playerId] || 0,
        playerId: Number(playerId),
        points,
        eo,
        effectivePoints,
        position: types[playerId] || 0,
      });
    }
  }
  
  return threats.sort((a, b) => b.effectivePoints - a.effectivePoints);
}

// Convert danger players to main threats format
export function dangerToMainThreats(dangers: DangerPlayer[], limit: number = 10): MainThreat[] {
  return dangers.slice(0, limit).map(d => ({
    name: d.name,
    clubId: d.clubId,
    eo: d.eo * 100, // Convert to percentage
    liveScore: d.points,
    effectivePoints: d.effectivePoints,
  }));
}

// Convert danger players to threats team format (organized by position)
export function dangerToThreatsTeam(
  dangers: DangerPlayer[]
): { goalkeeper: ThreatPlayer; defenders: ThreatPlayer[]; midfielders: ThreatPlayer[]; forwards: ThreatPlayer[] } {
  const gks: ThreatPlayer[] = [];
  const defs: ThreatPlayer[] = [];
  const mids: ThreatPlayer[] = [];
  const fwds: ThreatPlayer[] = [];
  
  for (const d of dangers) {
    const player: ThreatPlayer = {
      name: d.name,
      clubId: d.clubId,
      points: d.points,
      eo: d.eo * 100,
      ranksLost: Math.round(d.effectivePoints * 11000), // Estimate rank loss
      priceProgress: 0, // Would need price prediction data
      emoji: d.points >= 5 ? '😔' : '🙏',
    };
    
    switch (d.position) {
      case 1: gks.push(player); break;
      case 2: defs.push(player); break;
      case 3: mids.push(player); break;
      case 4: fwds.push(player); break;
    }
  }
  
  return {
    goalkeeper: gks[0] || { name: '', clubId: 0, points: 0, eo: 0, ranksLost: 0, priceProgress: 0 },
    defenders: defs.slice(0, 5),
    midfielders: mids.slice(0, 5),
    forwards: fwds.slice(0, 3),
  };
}

// Calculate PL team effect on your rank
export function calculatePLTeamEffect(
  dct: FlaskDCT,
  teams: TeamsJSON,
  local: LocalOwnership
): Array<{ team: string; clubId: number; yourPoints: number; avgPointsAroundYou: number; gain: number }> {
  const captainId = dct.eo[dct.eo.length - 1];
  const isTC = dct.eo.length === 13 && dct.eo.filter(e => e === captainId).length === 3;
  
  const yourPointsByTeam: Record<number, number> = {};
  const avgPointsByTeam: Record<number, number> = {};
  
  // Your players' points by team
  for (const playerId of [...new Set(dct.eo)].slice(0, 11)) {
    const teamId = teams[String(playerId)] || 0;
    const multiplier = playerId === captainId ? (isTC ? 3 : 2) : 1;
    const points = (dct.calcplayerptsd[String(playerId)] || 0) * multiplier;
    yourPointsByTeam[teamId] = (yourPointsByTeam[teamId] || 0) + points;
  }
  
  // Avg points from all players around your rank
  for (const [playerId, eo] of Object.entries(local)) {
    const teamId = teams[playerId] || 0;
    const points = (dct.calcplayerptsd[playerId] || 0) * eo;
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
}
