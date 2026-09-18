// Flask DCT Types - This defines the exact shape of data Flask provides via Jinja2/window.__FPL_DATA__
// This matches the structure used in the legacy rank_4.html

export interface FlaskDCT {
  // Manager Info
  id: number;
  name: string;
  curgw: number;
  time: string; // Last updated time, e.g., "2026-01-27 09:59:58 GMT"
  
  // Scores Array [raw, transferCost, net, total]
  // scores[0] = raw GW points (before autosubs)
  // scores[1] = transfer cost (negative hits)
  // scores[2] = net GW points
  // scores[3] = total season points (before this GW's autosubs)
  scores: [number, number, number, number];
  bench: number; // Autosub points gained
  
  // Player Data
  eo: number[]; // Player IDs in lineup (11 starters + captain dupe normally, 15 + captain dupe for bench boost)
  calcplayerptsd: Record<string, number>; // Player ID -> points
  status: Record<string, 'd' | 'l' | 'y' | 'm'>; // d=done, l=live, y=yet to play, m=missed
  explaind: Record<string, Array<[string, number, number]>>; // Player ID -> [[event_name, count, points], ...]
  
  // Captain & Vice
  vice: number; // Vice captain player ID
  // Captain is last element of eo array
  
  // Autosubs & Bench
  auto: number[]; // Player IDs that came on as autosubs
  benchzz: number[]; // Player IDs on bench (empty for bench boost)
  removed?: number[]; // Players removed from starting XI due to autosubs
  
  // Active chip for this gameweek
  chip?: string; // 'bboost' | '3xc' | 'wildcard' | 'freehit' | null
  
  // Ranks
  rank_box: number; // Current live rank
  new: number; // Rank pre-subs (-1 if calculating)
  new_sim: number; // Rank post-subs (simulated with autosubs)
  old: number; // Previous GW rank
  GWrank?: number; // Gameweek rank (optional, may be -1)
  change: number; // Percentage change in rank
  rank_gain: number; // Absolute rank gain/loss
  
  // Arrows
  arrow_box: 'up.png' | 'down.png' | 'same.png';
  arrow_change: 'up.png' | 'down.png' | 'same.png';
  arrow_pre: 'up.png' | 'down.png' | 'same.png';
  arrow_post: 'up.png' | 'down.png' | 'same.png';
  
  // Safety & Milestones
  safety_score: number | string; // Can be "Calculating..." initially
  off_to: string; // Next milestone name (e.g., "500k")
  dist: number; // Distance to off_to milestone
  milestone_table?: Array<[string, number, number, number]>; // [[rank_label, points, points_post_subs, how_far_ahead], ...]
  
  // Averages - Format: "42.43 (-0.20) = 42.23" or similar
  t: string; // Top 10k average string
  t2: string; // Overall average string
  e?: string; // Elite/Legendary average string
  
  // Autosub Averages
  a_t: string; // Top 10k autosub increase
  a_o: string; // Overall autosub increase
  a_e?: string; // Elite autosub increase
  
  // Captain Stats (API may send "NA" during placeholder window)
  cap_pts: number | string; // Your captain's points
  cap_t: number | string; // Top 10k avg captain points
  cap_o: number | string; // Overall avg captain points
  cap_e: number | string; // Elite avg captain points
  
  // Fixtures (may be "NA" early post-deadline)
  games_played: string; // e.g., "12/12" or "NA"
  fpt: string; // Top 10k fixtures to play
  fpo: string; // Overall fixtures to play
  fpe: string; // Elite fixtures to play
  buds: Array<number | string>; // Budget to play [you, top10k, overall, elite]
  
  // Template Rating (may be "NA" when Top10k EO/temps missing)
  template: number | string; // Template percentage (0-100) or "NA"
  reliances?: Array<number | string>; // [gk_pct, def_pct, mid_pct, fwd_pct]
  
  // Transfers
  transfers: Array<[number, number]>; // [[player_in_id, player_out_id], ...]
  
  // Rank Calculation
  one_pt: number; // Ranks per point at your level
  idx?: number; // Local index (0-11 based on rank tier)
  
  // EO/Ownership Data (from livedata)
  local?: Record<string | number, number>; // Local ownership around your rank
  top10k?: Record<string | number, number>; // Top 10k ownership
  elite?: Record<string | number, number>; // Elite ownership
  
  // Common Transfers in Top 10k
  common?: Array<[[number, number], number]>; // [[[in_id, out_id], percentage * 100], ...]
  
  // Price Predictions
  predictions?: Record<string, number>; // Player ID -> price progress fraction
  
  // Games snapshot (JSON string for frontend parsing)
  games?: string; // Stringified games data

  // Cache key for games API (api/games.json?_=cache)
  cache?: string;
  
  // Clones
  clones?: [number, number[]]; // [clone_count, [clone_ids...]]
  cumulatives?: number[]; // Clone cumulative percentages
  avg_similarity?: number; // Average clone similarity
  clone_info?: unknown; // Global clone info
  
  // Counter data
  counter?: Record<string, number>; // Totals counter for rank calculation
  
  // Session/Preferences
  aut: boolean; // Whether autosubs are finalized
  
  // Leagues
  options?: Array<[number, string]>; // [[league_id, league_name], ...]
  
  // Edited name flag
  use_edit?: boolean;
  edited_name?: string;
  overall_flag?: boolean;
}

// External JSON file types
export interface PlayersJSON {
  [playerId: string]: string; // ID -> Player name
}

export interface TeamsJSON {
  [playerId: string]: number; // ID -> Club ID (1-20)
}

export interface TypesJSON {
  [playerId: string]: number; // ID -> Position (1=GK, 2=DEF, 3=MID, 4=FWD, 5=Manager)
}

export interface FDRFixture {
  h: number; // Home team ID
  a: number; // Away team ID
  s: [number, number]; // Scores [home, away]
  st: string; // Status string
}

export interface FDRJSON {
  [teamName: string]: FDRFixture[][]; // Team name -> fixtures by gameweek
}

// Events distilled JSON structure
export interface DistilledEventPlayer {
  pid: number;
  name?: string;
  label?: string;
  stat?: string;
  delta: number;
  delta_pts: number;
  count?: number;
}

export interface DistilledEventGroup {
  kind: string;
  title?: string;
  ts: number; // Unix timestamp
  gen?: number;
  game_id?: number;
  game_teams?: string;
  game_score?: string;
  game_minutes?: number;
  players?: DistilledEventPlayer[];
}

export interface EventsDistilledJSON {
  groups?: DistilledEventGroup[];
  [key: string]: unknown;
}

// Fixture data from live feed
export interface LiveFixture {
  h: string; // Home team name
  a: string; // Away team name
  hs: number; // Home score
  as: number; // Away score
  st: string; // Status
  goals?: {
    h?: Array<[number, number]>; // [player_id, count]
    a?: Array<[number, number]>;
  };
  assists?: {
    h?: Array<[number, number]>;
    a?: Array<[number, number]>;
  };
  bps?: {
    h?: Array<[number, number]>; // [player_id, bps_value]
    a?: Array<[number, number]>;
  };
  defcon?: {
    h?: Array<[number, number]>; // [player_id, defcon_rating]
    a?: Array<[number, number]>;
  };
}

// Top 10k ownership data
export interface Top10kOwnership {
  [playerId: string]: number; // Fractional ownership (0-1)
}

// Local ownership data (around your rank)
export interface LocalOwnership {
  [playerId: string]: number; // Fractional ownership (0-1)
}

// Elite ownership data
export interface EliteOwnership {
  [playerId: string]: number; // Fractional ownership (0-1)
}

// Popular transfers in Top 10k
export interface PopularTransfer {
  transfer: [number, number]; // [player_in_id, player_out_id]
  count: number; // Percentage * 100
}

// Window extension for Flask data
declare global {
  interface Window {
    __FLASK_DCT__?: FlaskDCT;
    __FPL_DATA__?: import('./fpl-data').FPLData;
  }
}
