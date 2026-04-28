// Events Feed Service
// Processes events_distilled.json into the feed format used by React components

import type { 
  EventsDistilledJSON, 
  DistilledEventGroup, 
  DistilledEventPlayer,
  PlayersJSON,
  LocalOwnership
} from '@/types/flask-dct';
import type { FeedEvent, FeedEventDetail } from '@/types/fpl-data';

const IMPACT_THRESHOLD = 0.01;

interface ProcessedPlayer {
  pid: number;
  name: string;
  label: string;
  delta_pts: number;
  you: number;
  eo: number;
  imp: number;
}

// Get multiplier for a player (1 for regular, 2 for captain, 3 for TC)
type MulsMap = Map<number, number> | Record<string | number, number>;

function safeMul(pid: number, muls: MulsMap): number {
  if (!muls) return 0;
  
  if (typeof (muls as Map<number, number>).get === 'function') {
    const map = muls as Map<number, number>;
    return map.get(pid) || map.get(Number(pid)) || 0;
  }
  
  const obj = muls as Record<string | number, number>;
  return obj[pid] || obj[String(pid)] || 0;
}

// Get EO for a player
function safeEO(pid: number, local: LocalOwnership): number {
  const v = local[String(pid)] || 0;
  if (!Number.isFinite(v) || v <= 0) return 0;
  
  // Normalize to fraction (allow up to 3.00 for triple captained players)
  return v > 3.5 ? v / 100 : v;
}

// Calculate impact: (your_multiplier - eo) * delta_pts
function calculateImpact(
  deltaPts: number,
  pid: number,
  muls: MulsMap,
  local: LocalOwnership
): number {
  const you = safeMul(pid, muls);
  const eo = safeEO(pid, local);
  return (you - eo) * deltaPts;
}

// Process players in an event group
function processGroupPlayers(
  group: DistilledEventGroup,
  players: PlayersJSON,
  muls: MulsMap,
  local: LocalOwnership
): ProcessedPlayer[] {
  const result: ProcessedPlayer[] = [];
  
  for (const p of group.players || []) {
    const pid = p.pid;
    const deltaPts = Number(p.delta_pts || 0);
    const you = safeMul(pid, muls);
    const eo = safeEO(pid, local);
    const imp = (you - eo) * deltaPts;
    
    result.push({
      pid,
      name: p.name || players[String(pid)] || `#${pid}`,
      label: p.label || p.stat || '',
      delta_pts: deltaPts,
      you,
      eo,
      imp,
    });
  }
  
  return result.sort((a, b) => Math.abs(b.imp) - Math.abs(a.imp));
}

// Get icon for event type
function iconForKind(kind: string): string {
  const k = (kind || '').trim().toLowerCase();
  if (k.includes('goal')) return '⚽';
  if (k.includes('assist')) return '🎯';
  if (k.includes('bonus')) return '⭐';
  if (k.includes('save')) return '🧤';
  if (k.includes('card')) return '🟨';
  if (k.includes('kickoff') || k.includes('minute')) return '⏱️';
  if (k.includes('defcon') || k.includes('defensive_contribution')) return '🛡️';
  if (k.includes('clean')) return '🧹';
  return '📋';
}

// Convert kind to FeedEvent type
function kindToType(kind: string): FeedEvent['type'] {
  const k = (kind || '').trim().toLowerCase();
  if (k.includes('goal')) return 'goal';
  if (k.includes('assist')) return 'assist';
  if (k.includes('save')) return 'save';
  if (k.includes('card')) return 'card';
  if (k.includes('bonus')) return 'bonus';
  if (k.includes('kickoff')) return 'kickoff';
  if (k.includes('sub') || k.includes('appearance')) return 'sub';
  if (k.includes('defcon') || k.includes('defensive_contribution')) return 'defcon';
  return 'other';
}

// Format timestamp
function formatTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

// Transform distilled events to FeedEvents
export function transformDistilledEvents(
  data: EventsDistilledJSON,
  players: PlayersJSON,
  muls: MulsMap,
  local: LocalOwnership,
  onePt: number = 11000 // Ranks per point
): FeedEvent[] {
  const groups = data.groups || [];
  const result: FeedEvent[] = [];
  
  for (const group of groups) {
    const processedPlayers = processGroupPlayers(group, players, muls, local);
    const netImpact = processedPlayers.reduce((sum, p) => sum + p.imp, 0);
    
    // Filter by impact threshold
    if (Math.abs(netImpact) < IMPACT_THRESHOLD) continue;
    
    // Calculate rank impact
    const rankImpact = Math.round(Math.abs(netImpact) * onePt);
    
    const kindTrimmed = (group.kind || '').trim();
    const event: FeedEvent = {
      id: `${group.ts}-${kindTrimmed}-${group.game_id || 0}`,
      type: kindToType(group.kind),
      title: group.title || kindTrimmed || 'Event',
      subtitle: [
        formatTime(group.ts),
        group.game_teams,
        group.game_score,
        group.game_minutes ? `${group.game_minutes}'` : null,
      ].filter(Boolean).join(' · '),
      time: formatTime(group.ts),
      pointsImpact: netImpact,
      rankImpact: netImpact >= 0 ? rankImpact : -rankImpact,
      gameId: String(group.game_id || ''),
      details: processedPlayers.map(p => ({
        name: `${p.name}${p.label ? ` (${p.label})` : ''}`,
        delta: p.delta_pts,
        you: p.you,
        eo: p.eo * 100, // Convert to percentage
        impact: p.imp,
      })),
    };
    
    result.push(event);
  }
  
  // Sort by timestamp (newest first)
  return result.sort((a, b) => {
    const tsA = parseInt(a.id.split('-')[0]) || 0;
    const tsB = parseInt(b.id.split('-')[0]) || 0;
    return tsB - tsA;
  });
}

// Aggregate bonus events by game (merge multiple bonus recalculations)
export function aggregateBonusEvents(events: FeedEvent[]): FeedEvent[] {
  const bonusByGame = new Map<string, FeedEvent>();
  const result: FeedEvent[] = [];
  
  for (const event of events) {
    if (event.type === 'bonus' && event.gameId) {
      const existing = bonusByGame.get(event.gameId);
      if (existing) {
        // Merge with existing bonus event (keep the latest)
        existing.pointsImpact += event.pointsImpact;
        existing.rankImpact += event.rankImpact;
        // Keep the newer timestamp
        if (event.time > existing.time) {
          existing.time = event.time;
          existing.subtitle = event.subtitle;
        }
      } else {
        bonusByGame.set(event.gameId, { ...event });
      }
    } else {
      result.push(event);
    }
  }
  
  // Add aggregated bonus events
  for (const bonus of bonusByGame.values()) {
    result.push(bonus);
  }
  
  return result.sort((a, b) => {
    const tsA = parseInt(a.id.split('-')[0]) || 0;
    const tsB = parseInt(b.id.split('-')[0]) || 0;
    return tsB - tsA;
  });
}

// Filter events by game
export function filterEventsByGame(events: FeedEvent[], gameId: string | null): FeedEvent[] {
  if (!gameId || gameId === '__all__') return events;
  return events.filter(e => e.gameId === gameId);
}

// Filter events by impact (only show non-zero impact)
export function filterEventsByImpact(events: FeedEvent[], onlyNonZero: boolean): FeedEvent[] {
  if (!onlyNonZero) return events;
  return events.filter(e => Math.abs(e.pointsImpact) >= IMPACT_THRESHOLD);
}
