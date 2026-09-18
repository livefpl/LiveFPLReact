// FPL Data Types - This defines the shape of data that Flask should provide via window.__FPL_DATA__

// Unified Threat type - single source of truth for all threat calculations
export interface UnifiedThreat {
  id: string;
  name: string;
  clubId: number;
  position: 1 | 2 | 3 | 4; // GK, DEF, MID, FWD
  points: number;
  myMul: number; // 0 = not owned/benched, 1 = starter, 2 = captain, 3 = TC
  localEO: number; // Local ownership as decimal (0.45 = 45%)
  relativeEO: number; // (myMul - localEO) * 100 - negative = threat, positive = differential
  effectivePointsLost: number; // (localEO - myMul) * points - positive for threats
  ranksLost: number; // effectivePointsLost * one_pt
  status: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
  isOwned: boolean;
  isAvailable: boolean; // Not missing
  events?: PlayerEvents; // For popover display (totals for events in my team)
  /** Raw explain rows for popover: "stat" and "stat Game 2" separate, as from source */
  eventsBreakdown?: { label: string; count: number; points: number }[];
  priceProgress?: number; // From prediction.json, undefined = no data
}

export interface PlayerOwnership {
  /** Top 10k managers EO % */
  top10k?: number;
  /** Near you (around your rank) EO % */
  local?: number;
  /** Elite managers EO % */
  elite?: number;
  /** @deprecated Use top10k - kept for backward compat */
  overall?: number;
}

export interface PlayerEvents {
  minutes?: number;
  goals?: number;
  /** Points for goals (from API - position-dependent: FWD=4, MID=5, DEF/GK=6 per goal) */
  goalPoints?: number;
  assists?: number;
  cleanSheet?: boolean;
  bonus?: number;
  yellowCard?: boolean;
  redCard?: boolean;
  saves?: number;
  penSaved?: boolean;
  penMissed?: boolean;
  ownGoal?: number;
  goalsConceded?: number;
  defensiveContributions?: number; // DEFCON - tackles, blocks, interceptions, clearances
}

/** Impact fields for popover - how this player affects your rank vs average */
export interface PlayerImpact {
  myMul: number;       // Your multiplier: 0=bench, 1=starter, 2=C, 3=TC
  localEO: number;     // Avg ownership near your rank (0-1)
  relativeEO: number;  // (myMul - localEO)*100: + = differential, - = template
  effectivePoints: number;  // (myMul - localEO) * rawPoints
  ranksGained: number; // effectivePoints * one_pt (approx rank change)
}

export interface Player {
  id: string;
  name: string;
  clubId: number;
  points: number;
  status: 'played' | 'bench' | 'not-playing' | 'playing' | 'to-play';
  ownership: PlayerOwnership;
  isDifferential?: boolean;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
  emoji?: string;
  events?: PlayerEvents;
  /** Raw explain rows for popover: "stat" and "stat Game 2" separate */
  eventsBreakdown?: { label: string; count: number; points: number }[];
  /** Impact on your rank - present when data available */
  impact?: PlayerImpact;
  /** Price change progress from prediction.json */
  priceProgress?: number;
}

export interface DifferentialPlayer {
  name: string;
  clubId: number;
  points: number;
  impact: number;
  emoji: string;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
}

export interface MatchTeam {
  name: string;
  clubId: number;
  score: number;
}

export interface BPSPlayer {
  name: string;
  points: number;
  bonus: number;
  pid?: number;
}

export interface DefconPlayer {
  name: string;
  rating: string;
  bonusGained?: number;
  pid?: number;
}

export interface Match {
  id: string;
  homeTeam: MatchTeam;
  awayTeam: MatchTeam;
  status: 'done' | 'live' | 'upcoming';
  scorers?: { home: string[]; away: string[] };
  assists?: { home: string[]; away: string[] };
  saves?: { home: Array<{ name: string; count: number }>; away: Array<{ name: string; count: number }> };
  bpsHome?: BPSPlayer[];
  bpsAway?: BPSPlayer[];
  defconHome?: DefconPlayer[];
  defconAway?: DefconPlayer[];
}

export interface FeedEventDetail {
  name: string;
  delta: number;
  you: number;
  eo: number;
  impact: number;
  pid?: number; // Player ID for calcPoints lookup
}

export interface FeedEvent {
  id: string;
  type: 'goal' | 'assist' | 'save' | 'card' | 'bonus' | 'kickoff' | 'sub' | 'defcon' | 'other';
  title: string;
  subtitle: string;
  time: string;
  /** Unix timestamp (seconds) for sorting and date formatting */
  ts?: number;
  /** Formatted date+time e.g. "Jan 15, 7:30 PM" */
  dateTime?: string;
  pointsImpact: number;
  rankImpact: number;
  gameId: string;
  details: FeedEventDetail[];
}

export interface GameInfo {
  id: string;
  name: string;
}

export interface MilestoneBracket {
  above: { label: string; rank: number; pointsBehind: number; points?: number } | null;
  below: { label: string; rank: number; pointsAhead: number; points?: number } | null;
  positionPercent: number; // 0-100, where 0 = at below milestone, 100 = at above milestone
}

export interface RankDetails {
  managerName: string;
  safety: number;
  points: number;
  totalPoints: number;
  benched: number;
  transferCost: number;
  gwRank: number;
  top10kAvg: number;
  eliteAvg: number;
  overallAvg: number;
  pointsGained: number;
  ranksGained: number;
  rankPreSubs: number;
  oldRank: number;
  changePercent: number;
  rankPostSubs: number;
  pointsToNextMilestone: number;
  nextMilestone: string;
  pointsToTop10k: number;
  star: { name: string; points: number; gain: number; effectivePts: number; clubId: number; events?: PlayerEvents; impact?: PlayerImpact };
  flop: { name: string; points: number; gain: number; effectivePts: number; clubId: number; events?: PlayerEvents; impact?: PlayerImpact };
  killer: { name: string; points: number; loss: number; effectivePts: number; clubId: number; events?: PlayerEvents; impact?: PlayerImpact };
  lastUpdated: string;
  milestoneBracket?: MilestoneBracket;
  /** Ranks-per-point scaled to match actual rank change (chart/feed interpolation) */
  scaledOnePt?: number;
  /** Scale factor k = (R0 - rankPostSubs) / sum(event.rankImpact); 1 when no events or zero gain */
  rankScaleFactor?: number;
}

export interface TeamEventPlayer {
  id: string;
  name: string;
  clubId: number;
  points: number;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
  emoji?: string;
  events: PlayerEvents;
  /** Raw explain rows for popover: "stat" and "stat Game 2" separate */
  eventsBreakdown?: { label: string; count: number; points: number }[];
  impact?: PlayerImpact;
  priceProgress?: number;
  /** True if this player is the GW captain */
  isCaptain?: boolean;
}

export interface TeamEventsPitchData {
  goalkeeper: TeamEventPlayer;
  /** When Bench Boost is active, all GKs (e.g. 2) for events pitch */
  goalkeepers?: TeamEventPlayer[];
  defenders: TeamEventPlayer[];
  midfielders: TeamEventPlayer[];
  forwards: TeamEventPlayer[];
}

export interface TeamComparisonRow {
  stat: string;
  yourTeam: string | number;
  top10k: string | number;
  overall: string | number;
  legendary: string | number;
}

export interface RankGainsPlayer {
  name: string;
  clubId: number;
  points: number;
  ranksPerPoint: number;
  totalRanks: number;
  priceProgress?: number; // undefined = no prediction data (don't show 0%)
  emoji?: string;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
  events?: PlayerEvents;
  eventsBreakdown?: { label: string; count: number; points: number }[];
  impact?: PlayerImpact;
}

export interface RankGainsPitchData {
  goalkeeper: RankGainsPlayer;
  /** When Bench Boost is active, all GKs for rank gains pitch/table */
  goalkeepers?: RankGainsPlayer[];
  defenders: RankGainsPlayer[];
  midfielders: RankGainsPlayer[];
  forwards: RankGainsPlayer[];
}

export interface ThreatPlayer {
  name: string;
  clubId: number;
  points: number;
  eo: number;
  ranksLost: number;
  priceProgress?: number; // undefined = no prediction data (don't show 0%)
  emoji?: string;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
  /** true if player status is not "d" (doubtful) or "m" (missing) */
  isAvailable?: boolean;
}

export interface ThreatsTeamData {
  goalkeeper: ThreatPlayer;
  goalkeepers?: ThreatPlayer[]; // Full list up to 6 for the pitch view
  defenders: ThreatPlayer[];
  midfielders: ThreatPlayer[];
  forwards: ThreatPlayer[];
}

export interface GWSummary {
  gameweek: number;
  points: number;
  transferCost: number;
  rank: number;
  mainStar: { name: string; points: number; clubId: number };
  managerName: string;
  cardType: 'gold' | 'silver' | 'bronze';
  formation: { fwd: number; mid: number; def: number; gk: number };
  safety: number;
  ptsGain: number;
  rankChange: number;
  template: number;
}

export interface PositionRating {
  position: string;
  rating: 'Light' | 'Average' | 'Heavy';
  percentage: number;
}

export interface TeamRatings {
  templateRating: string;
  templatePercentage: number;
  positions: PositionRating[];
}

export interface TransferPlayer {
  id?: string;
  name: string;
  clubId: number;
  points?: number;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
  /** Events (goals, assists, etc.) - populated for all players */
  events?: PlayerEvents;
  /** Impact on rank - populated for all players */
  impact?: PlayerImpact;
  /** Price change progress - populated when prediction data exists */
  priceProgress?: number;
}

export interface Transfer {
  playerIn: TransferPlayer;
  playerOut: TransferPlayer;
  immediateGain: number;
}

export interface YourTransfers {
  transfers: Transfer[];
  totalGain: number;
  transferCost: number;
}

export interface PopularTransfer {
  percentage: number;
  playerIn: TransferPlayer;
  playerOut: TransferPlayer;
  immediateGain: number;
}

export interface MainThreat {
  name: string;
  clubId: number;
  eo: number;
  liveScore: number;
  effectivePoints: number;
  status?: 'played' | 'playing' | 'to-play' | 'not-playing' | 'bench';
}

export interface LiveTotal {
  rank: string;
  points: number;
  pointsPostAutoSubs: number;
  howFarAhead: number;
}

export interface PLTeamEffectRow {
  team: string;
  clubId: number;
  yourPoints: number;
  avgPointsAroundYou: number;
  gain: number;
}

export interface ClonesInfoData {
  cloneCount: number;
  averageClonesPerManager: number;
  mostDuplicatedTeam: number;
  sharedPlayers: number;
  cloneRating: number;
  overlapDistribution: { players: number; percentage: number }[];
}

export interface GameweekInfo {
  number: number;
  points: number;
  rank: number;
  previousRank: number;
}

export interface GreenArrowStatusData {
  yourPoints: number;
  safetyPoints: number;
  newRank: number;
  oldRank: number;
  milestoneBracket?: MilestoneBracket;
}

export interface CaptainStatus {
  name: string;
  points: number;
  status: string;
  clubId?: number;   // For shirt image
  vsTop10k: number;  // Top 10k avg captain pts (for "vs X Top 10k" display)
  vsElite: number;   // Elite avg captain pts (for "· Y Elite" display)
  vsOverall?: number; // Overall avg captain pts
}

export interface PlayStatus {
  inPlay: number;
  toPlay: number;
  inPlayTop10k: number;
  toPlayTop10k: number;
  inPlayElite?: number;
  toPlayElite?: number;
  inPlayOverall?: number;
  toPlayOverall?: number;
  templateMatch: number;
  templateRating: string;
}

export interface League {
  id: number;
  name: string;
}

// Main FPL Data structure that Flask will provide
export interface FPLData {
  // Manager info
  teamName: string;
  managerName: string;
  gameweek: number;
  leagues: League[];
  activeChip?: string; // 'bboost' | '3xc' | 'wildcard' | 'freehit' | null
  
  // Status
  greenArrowStatus: GreenArrowStatusData;
  captainStatus: CaptainStatus;
  playStatus: PlayStatus;
  
  // Players
  players: {
    goalkeeper: Player;
    /** When Bench Boost is active, may have 2 GKs; pitch shows all in GK row */
    goalkeepers?: Player[];
    defenders: Player[];
    midfielders: Player[];
    forwards: Player[];
    bench: Player[];
  };
  
  // Differentials & Threats
  differentials: DifferentialPlayer[];
  threats: DifferentialPlayer[];
  /** False when EO maps are empty/absent — hide differentials/threats mega-claims */
  ownershipReady?: boolean;
  
  // Unified Threats (single source of truth for all threat displays)
  unifiedThreats: UnifiedThreat[];
  
  // Matches & Events
  matches: Match[];
  events: FeedEvent[];
  games: GameInfo[];
  /** calcplayerptsd / calcPoints: player ID -> live FPL points */
  calcPoints?: Record<string, number>;
  /** Pre-game points (e.g. calc_<gw>.json) for Live Battle live delta = calcplayerptsd - calcPointsPreGame */
  calcPointsPreGame?: Record<string, number>;

  // Rank & Stats
  rankDetails: RankDetails;
  teamEventsPitch: TeamEventsPitchData;
  teamComparison: TeamComparisonRow[];
  rankGainsPitch: RankGainsPitchData;
  threatsTeam: ThreatsTeamData;
  
  // Summary
  gwSummary: GWSummary;
  teamRatings: TeamRatings;
  
  // Transfers
  yourTransfers: YourTransfers;
  popularTransfers: PopularTransfer[];
  
  // Tables
  mainThreats: MainThreat[];
  liveTotals: LiveTotal[];
  plTeamEffect: PLTeamEffectRow[];
  
  // Clones
  clonesInfo: ClonesInfoData;
}

// Extend Window interface for TypeScript
declare global {
  interface Window {
    __FPL_DATA__?: FPLData;
  }
}
