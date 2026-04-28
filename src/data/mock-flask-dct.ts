// Mock Flask DCT Data
// This mirrors the exact structure Flask provides via Jinja2/window.__FLASK_DCT__

import type { FlaskDCT } from '@/types/flask-dct';

export const mockFlaskDCT: FlaskDCT = {
  // Manager Info
  id: 1234567,
  name: 'Mohamed Ragab',
  curgw: 23,
  time: '2026-01-27 09:59:58',
  
  // Scores [raw, transferCost, net, total]
  scores: [40, 0, 40, 1259],
  bench: 0,
  
  // Player IDs in starting lineup (11 + captain duplicate for 2x)
  // Format: [gk, def, def, def, mid, mid, mid, mid, fwd, fwd, fwd, captain]
  eo: [400, 201, 202, 203, 301, 302, 303, 304, 401, 402, 403, 302],
  
  // Player points
  calcplayerptsd: {
    '400': 5,  // GK - Dúbravka
    '201': 1,  // DEF - Thiaw
    '202': 4,  // DEF - Chalobah
    '203': 1,  // DEF - Gabriel
    '301': 5,  // MID - B.Fernandes
    '302': 8,  // MID - Semenyo (Captain)
    '303': 3,  // MID - Cherki
    '304': 1,  // MID - Rice
    '401': 13,  // FWD - Ekitiké (set high to validate transfer gain example)
    '402': 2,  // FWD - Thiago
    '403': 1,  // FWD - Haaland
    // Bench
    '410': 1,  // Raya
    '411': 10, // Wilson
    '412': 2,  // Saka
    '413': 3,  // Senesi
    // Threats (players you don't own)
    '500': 7,  // Rogers
    '501': 6,  // Guéhi
    '502': 3,  // Enzo
    '503': 8,  // Van de Ven
    '504': 5,  // Virgil
    '505': 9,  // Watkins
    '506': 10,  // João Pedro (set to validate transfer gain example)
    '507': 4,  // Foden
    '508': 3,  // Donnarumma
    '509': 5,  // Tarkowski
    '510': 2,  // Andersen
  },
  
  // Status: d=done, l=live, y=yet to play, m=missed
  status: {
    '400': 'd',
    '201': 'd',
    '202': 'd',
    '203': 'd',
    '301': 'd',
    '302': 'd',
    '303': 'd',
    '304': 'd',
    '401': 'd',
    '402': 'd',
    '403': 'd',
    '410': 'd',
    '411': 'd',
    '412': 'd',
    '413': 'd',
  },
  
  // Events explanation: [event_name, count, points]
  explaind: {
    '400': [['minutes', 90, 2], ['saves', 9, 3], ['bonus', 1, 1], ['goals_conceded', 2, -1]],
    '201': [['minutes', 90, 2], ['goals_conceded', 2, -1]],
    '202': [['minutes', 90, 2], ['goals_conceded', 2, -1], ['defensive_contributions', 11, 0]],
    '203': [['minutes', 90, 2], ['goals_conceded', 3, -1], ['defensive_contributions', 12, 2]],
    '301': [['minutes', 90, 2], ['assists', 1, 3]],
    '302': [['minutes', 90, 2], ['goals_scored', 1, 5], ['clean_sheets', 1, 1], ['bonus', 3, 3]],
    '303': [['minutes', 90, 2]],
    '304': [['minutes', 90, 2], ['goals_conceded', 3, -1]],
    '401': [['minutes', 70, 1]],
    '402': [['minutes', 90, 2]],
    '403': [['minutes', 90, 2]],
    '410': [['minutes', 90, 2], ['goals_conceded', 3, -1]],
    '411': [['minutes', 90, 2], ['goals_scored', 1, 4], ['assists', 1, 3], ['bonus', 2, 2]],
    '412': [['minutes', 90, 2]],
    '413': [['minutes', 90, 2]],
  },
  
  // Vice captain
  vice: 402,
  
  // Autosubs (empty if none triggered)
  auto: [],
  
  // Bench player IDs
  benchzz: [410, 411, 412, 413],
  
  // Removed from starting XI (if autosubs triggered)
  removed: [],
  
  // Ranks
  rank_box: 610067,
  new: 582324,
  new_sim: 610067,
  old: 569242,
  GWrank: 610067,
  change: 7.17,
  rank_gain: -40825,
  
  // Arrows
  arrow_box: 'down.png',
  arrow_change: 'down.png',
  arrow_pre: 'down.png',
  arrow_post: 'down.png',
  
  // Safety & Milestones
  safety_score: 43,
  off_to: '500k',
  dist: 7,
  milestone_table: [
    ['1', 1527, 1529, 230],
    ['100', 1467, 1471, 172],
    ['1K', 1436, 1438, 139],
    ['5K', 1411, 1412, 113],
    ['10K', 1399, 1400, 101],
    ['25K', 1381, 1383, 84],
    ['50K', 1367, 1369, 70],
    ['100K', 1351, 1353, 54],
    ['200K', 1333, 1335, 36],
    ['500K', 1304, 1306, 7],
    ['1M', 1276, 1278, -21],
    ['2M', 1239, 1241, -58],
  ],
  
  // Averages
  t: '(0.00) = 39.44',
  t2: '(-0.31) = 44.06',
  e: '(-0.20) = 42.43',
  
  // Autosub averages
  a_t: '0.56',
  a_o: '0.31',
  a_e: '0.40',
  
  // Captain stats
  cap_pts: 16, // 8 * 2
  cap_t: 3.12,
  cap_o: 4.33,
  cap_e: 4.43,
  
  // Fixtures
  games_played: '12/12',
  fpt: '12.1/12.1',
  fpo: '12.09/12.09',
  fpe: '12.0/12.0',
  buds: [0.0, 0.0, 0.0, 0.0],
  
  // Template
  template: 65.0,
  reliances: [15.0, 15.0, 75.0, 28.0],
  
  // Transfers (empty array if no transfers)
  // Transfer tuples are [inId, outId]
  // NOTE: UI intentionally skips the first entry (placeholder)
  transfers: [
    [0, 0],
    [506, 401], // João Pedro in, Ekitiké out => UI shows Ekitiké -> João Pedro, gain = 10 - 13 = -3
  ],
  
  // Ranks per point at your level
  one_pt: 11175,
  idx: 4, // Local index (based on rank tier)
  
  // Autosubs finalized
  aut: true,
  
  // Leagues
  options: [
    [314, 'Overall'],
    [1001, 'FPL Egypt'],
    [2045, 'Reddit FPL'],
    [3089, 'Work League'],
    [5456, 'Premium Members'],
  ],
  
  // Popular transfers in Top 10k: [[in_id, out_id], percentage * 100]
  common: [
    [[500, 403], 452], // Rogers in, Haaland out - 4.52%
    [[505, 402], 312], // Watkins in, Thiago out - 3.12%
    [[501, 201], 287], // Guéhi in, Thiaw out - 2.87%
    [[507, 303], 234], // Foden in, Cherki out - 2.34%
    [[503, 304], 198], // Van de Ven in, Rice out - 1.98%
  ],
  
  // Games data (embedded JSON from Flask template)
  // This is the exact format from rank_4.html: dct["games"]
  games: JSON.stringify([
    {
      h: 'Arsenal', a: 'Aston Villa', hs: 2, as: 2, st: 'Done',
      goals: { h: [[203, 1], [304, 1]], a: [[505, 2]] },
      assists: { h: [[301, 1]], a: [[500, 1]] },
      bps: { h: [[203, 42], [304, 38], [400, 35]], a: [[505, 52], [500, 41]] },
    },
    {
      h: 'Bournemouth', a: 'Wolves', hs: 1, as: 0, st: 'Done',
      goals: { h: [[302, 1]] },
      assists: { h: [[303, 1]] },
      bps: { h: [[302, 48], [303, 39]], a: [] },
    },
    {
      h: 'Brighton', a: 'Chelsea', hs: 3, as: 1, st: 'Done',
      goals: { h: [[506, 2], [402, 1]], a: [[502, 1]] },
      assists: { h: [[402, 1]], a: [] },
      bps: { h: [[506, 55], [402, 42]], a: [[502, 31]] },
    },
    {
      h: 'Liverpool', a: 'Man City', hs: 2, as: 0, st: 'Done',
      goals: { h: [[504, 1]] },
      assists: { h: [] },
      bps: { h: [[504, 46], [508, 40]], a: [[403, 28], [507, 25]] },
    },
    {
      h: 'Man Utd', a: 'Newcastle', hs: 1, as: 1, st: 'Done',
      goals: { h: [], a: [[411, 1]] },
      assists: { h: [[301, 1]], a: [] },
      bps: { h: [[301, 36], [400, 42]], a: [[411, 48]] },
    },
    {
      h: 'Spurs', a: 'Everton', hs: 2, as: 0, st: 'Done',
      goals: { h: [[503, 1]] },
      assists: { h: [] },
      bps: { h: [[503, 44]], a: [[509, 32]] },
    },
  ]),
};

// Mock static data that would come from JSON files
export const mockPlayers: Record<string, string> = {
  '400': 'Dúbravka',
  '201': 'Thiaw',
  '202': 'Chalobah',
  '203': 'Gabriel',
  '301': 'B.Fernandes',
  '302': 'Semenyo',
  '303': 'Cherki',
  '304': 'Rice',
  '401': 'Ekitiké',
  '402': 'Thiago',
  '403': 'Haaland',
  '410': 'Raya',
  '411': 'Wilson',
  '412': 'Saka',
  '413': 'Senesi',
  // Threats
  '500': 'Rogers',
  '501': 'Guéhi',
  '502': 'Enzo',
  '503': 'Van de Ven',
  '504': 'Virgil',
  '505': 'Watkins',
  '506': 'João Pedro',
  '507': 'Foden',
  '508': 'Donnarumma',
  '509': 'Tarkowski',
  '510': 'Andersen',
};

export const mockTeams: Record<string, number> = {
  '400': 3,  // Newcastle
  '201': 15, // AC Milan (for display purposes, using Newcastle)
  '202': 4,  // Chelsea
  '203': 1,  // Arsenal
  '301': 14, // Man Utd
  '302': 13, // Man City
  '303': 13, // Man City
  '304': 1,  // Arsenal
  '401': 12, // Newcastle
  '402': 5,  // Brighton
  '403': 13, // Man City
  '410': 1,  // Arsenal
  '411': 10, // Fulham
  '412': 1,  // Arsenal
  '413': 13, // Man City
  // Threats
  '500': 2,  // Aston Villa
  '501': 6,  // Crystal Palace
  '502': 4,  // Chelsea
  '503': 17, // Spurs
  '504': 11, // Liverpool
  '505': 2,  // Aston Villa
  '506': 5,  // Brighton
  '507': 13, // Man City
  '508': 13, // Man City
  '509': 7,  // Everton
  '510': 6,  // Crystal Palace
};

export const mockTypes: Record<string, number> = {
  '400': 1, // GK
  '201': 2, // DEF
  '202': 2,
  '203': 2,
  '301': 3, // MID
  '302': 3,
  '303': 3,
  '304': 3,
  '401': 4, // FWD
  '402': 4,
  '403': 4,
  '410': 1,
  '411': 4,
  '412': 3,
  '413': 2,
  // Threats
  '500': 3,
  '501': 2,
  '502': 3,
  '503': 2,
  '504': 2,
  '505': 4,
  '506': 4,
  '507': 3,
  '508': 1,
  '509': 2,
  '510': 2,
};

export const mockTop10k: Record<string, number> = {
  '400': 0.064,
  '201': 0.112,
  '202': 0.250,
  '203': 0.617,
  '301': 0.219,
  '302': 0.219,
  '303': 0.471,
  '304': 0.494,
  '401': 0.371,
  '402': 0.735,
  '403': 1.828,
  '410': 0.381,
  '411': 0.423,
  '412': 0.254,
  '413': 0.152,
  // Threats
  '500': 0.436,
  '501': 0.357,
  '502': 0.197,
  '503': 0.207,
  '504': 0.113,
  '505': 0.103,
  '506': 0.069,
  '507': 0.345,
  '508': 0.062,
  '509': 0.212,
  '510': 0.097,
};

export const mockLocal: Record<string, number> = {
  '400': 0.064,
  '201': 0.112,
  '202': 0.250,
  '203': 0.617,
  '301': 0.219,
  '302': 0.294, // Slightly different for local
  '303': 0.471,
  '304': 0.494,
  '401': 0.371,
  '402': 0.735,
  '403': 0.828, // Lower EO locally
  '410': 0.381,
  '411': 0.423,
  '412': 0.254,
  '413': 0.152,
  // Threats
  '500': 0.436,
  '501': 0.357,
  '502': 0.197,
  '503': 0.207,
  '504': 0.113,
  '505': 0.103,
  '506': 0.069,
  '507': 0.345,
  '508': 0.062,
  '509': 0.212,
  '510': 0.097,
};

export const mockElite: Record<string, number> = {
  '400': 0.062,
  '201': 0.189,
  '202': 0.234,
  '203': 0.800,
  '301': 0.294,
  '302': 0.294,
  '303': 0.378,
  '304': 0.555,
  '401': 0.435,
  '402': 0.826,
  '403': 1.730,
  '410': 0.452,
  '411': 0.123,
  '412': 0.312,
  '413': 0.087,
};

// Mock fixtures data
export interface MockFixture {
  id: number;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  minutes: number; // 0 = not started, 90 = finished
  finished: boolean;
}

export const mockFixtures: MockFixture[] = [
  { id: 1, homeTeamId: 1, awayTeamId: 2, homeScore: 2, awayScore: 2, minutes: 90, finished: true },
  { id: 2, homeTeamId: 3, awayTeamId: 4, homeScore: 1, awayScore: 0, minutes: 90, finished: true },
  { id: 3, homeTeamId: 5, awayTeamId: 6, homeScore: 3, awayScore: 1, minutes: 90, finished: true },
  { id: 4, homeTeamId: 12, awayTeamId: 13, homeScore: 2, awayScore: 0, minutes: 90, finished: true },
  { id: 5, homeTeamId: 14, awayTeamId: 15, homeScore: 1, awayScore: 1, minutes: 90, finished: true },
  { id: 6, homeTeamId: 17, awayTeamId: 18, homeScore: 0, awayScore: 2, minutes: 90, finished: true },
];

// Mock events distilled data (simulating events_distilled.json)
export interface MockEvent {
  id: string;
  type: 'goal' | 'assist' | 'save' | 'card' | 'bonus' | 'other';
  title: string;
  subtitle: string;
  time: string;
  pointsImpact: number;
  rankImpact: number;
  gameId: string;
  details: Array<{
    name: string;
    delta: number;
    you: number;
    eo: number;
    impact: number;
  }>;
}

export const mockEvents: MockEvent[] = [
  {
    id: 'evt-1',
    type: 'goal',
    title: 'Semenyo Goal',
    subtitle: '19:30 · BOU 1-0 WOL · 23\'',
    time: '19:30',
    pointsImpact: 1.41,
    rankImpact: 15500,
    gameId: '2',
    details: [
      { name: 'Semenyo (Goal)', delta: 5, you: 2, eo: 0.29, impact: 8.55 },
    ],
  },
  {
    id: 'evt-2',
    type: 'bonus',
    title: 'Bonus Update',
    subtitle: '21:45 · BOU 1-0 WOL · FT',
    time: '21:45',
    pointsImpact: 4.26,
    rankImpact: 47000,
    gameId: '2',
    details: [
      { name: 'Semenyo (3 bonus)', delta: 3, you: 2, eo: 0.29, impact: 5.13 },
      { name: 'Rogers (2 bonus)', delta: 2, you: 0, eo: 0.44, impact: -0.88 },
    ],
  },
  {
    id: 'evt-3',
    type: 'goal',
    title: 'Wilson Goal',
    subtitle: '15:00 · FUL 2-1 EVE · 65\'',
    time: '15:00',
    pointsImpact: -1.73,
    rankImpact: -19000,
    gameId: '1',
    details: [
      { name: 'Wilson (Goal)', delta: 4, you: 0, eo: 0.42, impact: -1.68 },
    ],
  },
  {
    id: 'evt-4',
    type: 'assist',
    title: 'B.Fernandes Assist',
    subtitle: '17:30 · MUN 1-0 NEW · 34\'',
    time: '17:30',
    pointsImpact: 2.34,
    rankImpact: 26000,
    gameId: '5',
    details: [
      { name: 'B.Fernandes (Assist)', delta: 3, you: 1, eo: 0.22, impact: 2.34 },
    ],
  },
  {
    id: 'evt-5',
    type: 'goal',
    title: 'Rogers Goal',
    subtitle: '20:15 · AVL 3-2 BRI · 78\'',
    time: '20:15',
    pointsImpact: -2.18,
    rankImpact: -24000,
    gameId: '3',
    details: [
      { name: 'Rogers (Goal)', delta: 5, you: 0, eo: 0.44, impact: -2.2 },
    ],
  },
  {
    id: 'evt-6',
    type: 'save',
    title: 'Dúbravka Penalty Saved',
    subtitle: '17:50 · MUN 1-0 NEW · 55\'',
    time: '17:50',
    pointsImpact: 2.81,
    rankImpact: 31000,
    gameId: '5',
    details: [
      { name: 'Dúbravka (Pen Save)', delta: 5, you: 1, eo: 0.06, impact: 4.7 },
    ],
  },
];

// Mock games summary for GamesSection
export interface MockGame {
  id: string;
  homeTeam: string;
  homeTeamId: number;
  awayTeam: string;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  status: 'live' | 'finished' | 'scheduled';
  minutes?: number;
  kickoff: string;
  yourPlayers: number;
  yourPoints: number;
}

export const mockGames: MockGame[] = [
  { id: '1', homeTeam: 'Arsenal', homeTeamId: 1, awayTeam: 'Aston Villa', awayTeamId: 2, homeScore: 2, awayScore: 2, status: 'finished', kickoff: '15:00', yourPlayers: 3, yourPoints: 6 },
  { id: '2', homeTeam: 'Bournemouth', homeTeamId: 3, awayTeam: 'Brentford', awayTeamId: 4, homeScore: 1, awayScore: 0, status: 'finished', kickoff: '19:30', yourPlayers: 1, yourPoints: 16 },
  { id: '3', homeTeam: 'Brighton', homeTeamId: 5, awayTeam: 'Chelsea', awayTeamId: 6, homeScore: 3, awayScore: 1, status: 'finished', kickoff: '17:30', yourPlayers: 1, yourPoints: 2 },
  { id: '4', homeTeam: 'Liverpool', homeTeamId: 12, awayTeam: 'Man City', awayTeamId: 13, homeScore: 2, awayScore: 0, status: 'finished', kickoff: '16:30', yourPlayers: 4, yourPoints: 5 },
  { id: '5', homeTeam: 'Man Utd', homeTeamId: 14, awayTeam: 'Newcastle', awayTeamId: 15, homeScore: 1, awayScore: 1, status: 'finished', kickoff: '15:00', yourPlayers: 2, yourPoints: 10 },
  { id: '6', homeTeam: 'Southampton', homeTeamId: 17, awayTeam: 'Spurs', awayTeamId: 18, homeScore: 0, awayScore: 2, status: 'finished', kickoff: '14:00', yourPlayers: 0, yourPoints: 0 },
];
