// Mock Live Data - Simulates LiveFPL JSON endpoints
// This provides mock data for games.json and events_distilled.json

// Team name to ID mapping (matches tz from API)
const TEAM_NAME_TO_ID: Record<string, number> = {
  'Arsenal': 1, 'Aston Villa': 2, 'Bournemouth': 3, 'Brentford': 4,
  'Brighton': 5, 'Chelsea': 6, 'Coventry City': 7, 'Crystal Palace': 8,
  'Everton': 9, 'Fulham': 10, 'Hull City': 11, 'Ipswich Town': 12,
  'Leeds': 13, 'Liverpool': 14, 'Man City': 15, 'Man Utd': 16,
  'Newcastle': 17, "Nott'm Forest": 18, 'Spurs': 19, 'Sunderland': 20,
};

// Mock games.json structure - matches LiveFPL <gw>/games.json
// This is used for the Games section with BPS, DEFCON, goals, assists
export interface MockGameJSON {
  h: string;           // Home team name
  a: string;           // Away team name
  hs: number;          // Home score
  as: number;          // Away score
  st: string;          // Status (e.g., "Done", "Live 65'", "Scheduled")
  kickoff?: string;    // Kickoff time
  game_id: number;
  goals?: { 
    h?: [number, number][];  // [[player_id, count], ...]
    a?: [number, number][];
  };
  assists?: { 
    h?: [number, number][];
    a?: [number, number][];
  };
  bps?: { 
    h?: [number, number][];  // [[player_id, bps_value], ...]
    a?: [number, number][];
  };
  defcon?: { 
    h?: [number, number][];  // [[player_id, defcon_rating], ...]
    a?: [number, number][];
  };
}

export const mockGamesJSON: MockGameJSON[] = [
  {
    game_id: 1,
    h: 'Arsenal',
    a: 'Aston Villa',
    hs: 2,
    as: 2,
    st: 'Done',
    kickoff: '15:00',
    goals: { 
      h: [[203, 1], [304, 1]],  // Gabriel, Rice
      a: [[505, 2]]             // Watkins x2
    },
    assists: { 
      h: [[301, 1]],            // B.Fernandes
      a: [[500, 1]]             // Rogers
    },
    bps: { 
      h: [[203, 42], [304, 38], [400, 35]],
      a: [[505, 52], [500, 41]]
    },
    defcon: { 
      h: [[203, 8], [304, 6]],
      a: [[505, 9]]
    },
  },
  {
    game_id: 2,
    h: 'Bournemouth',
    a: 'Wolves',
    hs: 1,
    as: 0,
    st: 'Done',
    kickoff: '17:30',
    goals: { 
      h: [[302, 1]]  // Semenyo
    },
    assists: { 
      h: [[303, 1]]  // Cherki
    },
    bps: { 
      h: [[302, 48], [303, 39]],
      a: []
    },
    defcon: { 
      h: [[302, 7]],
      a: []
    },
  },
  {
    game_id: 3,
    h: 'Brighton',
    a: 'Chelsea',
    hs: 3,
    as: 1,
    st: 'Done',
    kickoff: '15:00',
    goals: { 
      h: [[506, 2], [402, 1]],  // João Pedro x2, Thiago
      a: [[502, 1]]              // Enzo
    },
    assists: { 
      h: [[402, 1]],
      a: []
    },
    bps: { 
      h: [[506, 55], [402, 42]],
      a: [[502, 31]]
    },
    defcon: { 
      h: [[506, 8]],
      a: [[502, 5]]
    },
  },
  {
    game_id: 4,
    h: 'Liverpool',
    a: 'Man City',
    hs: 2,
    as: 0,
    st: 'Done',
    kickoff: '16:30',
    goals: { 
      h: [[504, 1]]  // Virgil
    },
    assists: { 
      h: []
    },
    bps: { 
      h: [[504, 46], [508, 40]],  // Virgil, Donnarumma? (using placeholder)
      a: [[403, 28], [507, 25]]
    },
    defcon: { 
      h: [[504, 7]],
      a: []
    },
  },
  {
    game_id: 5,
    h: 'Man Utd',
    a: 'Newcastle',
    hs: 1,
    as: 1,
    st: 'Done',
    kickoff: '17:30',
    goals: { 
      h: [],
      a: [[411, 1]]  // Wilson
    },
    assists: { 
      h: [[301, 1]],
      a: []
    },
    bps: { 
      h: [[301, 36], [400, 42]],  // B.Fernandes, Dúbravka
      a: [[411, 48]]
    },
    defcon: { 
      h: [],
      a: [[411, 6]]
    },
  },
  {
    game_id: 6,
    h: 'Spurs',
    a: 'Everton',
    hs: 2,
    as: 0,
    st: 'Done',
    kickoff: '15:00',
    goals: { 
      h: [[503, 1]]  // Van de Ven
    },
    assists: { 
      h: []
    },
    bps: { 
      h: [[503, 44]],
      a: [[509, 32]]
    },
    defcon: { 
      h: [[503, 7]],
      a: []
    },
  },
];

// Mock events_distilled.json structure - matches LiveFPL <gw>/events_distilled.json
// This is used for the Events Feed with impact calculations
export interface MockDistilledPlayer {
  pid: number;
  name?: string;
  label?: string;
  stat?: string;
  delta: number;      // Point delta for this event
  delta_pts: number;  // Same as delta
  count?: number;
}

export interface MockDistilledGroup {
  kind: string;
  title?: string;
  ts: number;           // Unix timestamp
  gen?: number;
  game_id?: number;
  game_teams?: string;
  game_score?: string;
  game_minutes?: number;
  players?: MockDistilledPlayer[];
}

export interface MockDistilledBatch {
  ts: number;
  gen?: number;
  ts_str?: string;
  groups: MockDistilledGroup[];
}

export interface MockEventsDistilledJSON {
  batches?: MockDistilledBatch[];
  groups?: MockDistilledGroup[];
}

// Generate realistic timestamps (recent GW)
const BASE_TS = Math.floor(Date.now() / 1000) - 3600 * 24; // Yesterday

export const mockEventsDistilledJSON: MockEventsDistilledJSON = {
  batches: [
    {
      ts: BASE_TS,
      gen: 1,
      groups: [
        // Semenyo Goal - BOU vs WOL
        {
          kind: 'goal',
          title: 'Semenyo Goal',
          ts: BASE_TS + 1800,
          game_id: 2,
          game_teams: 'BOU vs WOL',
          game_score: '1-0',
          game_minutes: 23,
          players: [
            { pid: 302, name: 'Semenyo', label: 'Goal', delta: 5, delta_pts: 5 },
            { pid: 303, name: 'Cherki', label: 'Assist', delta: 3, delta_pts: 3 },
          ],
        },
        // Wilson Goal - MUN vs NEW
        {
          kind: 'goal',
          title: 'Wilson Goal',
          ts: BASE_TS + 3600,
          game_id: 5,
          game_teams: 'MUN vs NEW',
          game_score: '0-1',
          game_minutes: 34,
          players: [
            { pid: 411, name: 'Wilson', label: 'Goal', delta: 4, delta_pts: 4 },
          ],
        },
        // Watkins Goal - ARS vs AVL
        {
          kind: 'goal',
          title: 'Watkins Goal',
          ts: BASE_TS + 2400,
          game_id: 1,
          game_teams: 'ARS vs AVL',
          game_score: '0-1',
          game_minutes: 18,
          players: [
            { pid: 505, name: 'Watkins', label: 'Goal', delta: 5, delta_pts: 5 },
            { pid: 500, name: 'Rogers', label: 'Assist', delta: 3, delta_pts: 3 },
          ],
        },
      ],
    },
    {
      ts: BASE_TS + 5400,
      gen: 2,
      groups: [
        // Gabriel Goal - ARS vs AVL
        {
          kind: 'goal',
          title: 'Gabriel Goal',
          ts: BASE_TS + 5400,
          game_id: 1,
          game_teams: 'ARS vs AVL',
          game_score: '1-1',
          game_minutes: 45,
          players: [
            { pid: 203, name: 'Gabriel', label: 'Goal', delta: 6, delta_pts: 6 },
            { pid: 301, name: 'B.Fernandes', label: 'Assist', delta: 3, delta_pts: 3 },
          ],
        },
        // João Pedro Goal - BRI vs CHE
        {
          kind: 'goal',
          title: 'João Pedro Goal',
          ts: BASE_TS + 5600,
          game_id: 3,
          game_teams: 'BRI vs CHE',
          game_score: '1-0',
          game_minutes: 52,
          players: [
            { pid: 506, name: 'João Pedro', label: 'Goal', delta: 5, delta_pts: 5 },
          ],
        },
        // Van de Ven Goal - TOT vs EVE
        {
          kind: 'goal',
          title: 'Van de Ven Goal',
          ts: BASE_TS + 5800,
          game_id: 6,
          game_teams: 'TOT vs EVE',
          game_score: '1-0',
          game_minutes: 56,
          players: [
            { pid: 503, name: 'Van de Ven', label: 'Goal', delta: 6, delta_pts: 6 },
          ],
        },
      ],
    },
    {
      ts: BASE_TS + 7200,
      gen: 3,
      groups: [
        // Rogers Goal - AVL 2nd half
        {
          kind: 'goal',
          title: 'Rogers Goal',
          ts: BASE_TS + 7200,
          game_id: 1,
          game_teams: 'ARS vs AVL',
          game_score: '1-2',
          game_minutes: 67,
          players: [
            { pid: 500, name: 'Rogers', label: 'Goal', delta: 5, delta_pts: 5 },
          ],
        },
        // Dúbravka Penalty Save - MUN vs NEW
        {
          kind: 'save',
          title: 'Dúbravka Penalty Saved',
          ts: BASE_TS + 7400,
          game_id: 5,
          game_teams: 'MUN vs NEW',
          game_score: '0-1',
          game_minutes: 55,
          players: [
            { pid: 400, name: 'Dúbravka', label: 'Pen Save', delta: 5, delta_pts: 5 },
          ],
        },
        // Virgil Goal - LIV vs MCI
        {
          kind: 'goal',
          title: 'Virgil Goal',
          ts: BASE_TS + 7600,
          game_id: 4,
          game_teams: 'LIV vs MCI',
          game_score: '1-0',
          game_minutes: 72,
          players: [
            { pid: 504, name: 'Virgil', label: 'Goal', delta: 6, delta_pts: 6 },
          ],
        },
      ],
    },
    {
      ts: BASE_TS + 9000,
      gen: 4,
      groups: [
        // Bonus Update - BOU vs WOL
        {
          kind: 'bonus',
          title: 'Bonus Update',
          ts: BASE_TS + 9000,
          game_id: 2,
          game_teams: 'BOU vs WOL',
          game_score: '1-0 FT',
          game_minutes: 90,
          players: [
            { pid: 302, name: 'Semenyo', label: '3 bonus', delta: 3, delta_pts: 3 },
            { pid: 500, name: 'Rogers', label: '2 bonus', delta: 2, delta_pts: 2 },
            { pid: 303, name: 'Cherki', label: '1 bonus', delta: 1, delta_pts: 1 },
          ],
        },
        // Bonus Update - ARS vs AVL
        {
          kind: 'bonus',
          title: 'Bonus Update',
          ts: BASE_TS + 9100,
          game_id: 1,
          game_teams: 'ARS vs AVL',
          game_score: '2-2 FT',
          game_minutes: 90,
          players: [
            { pid: 505, name: 'Watkins', label: '3 bonus', delta: 3, delta_pts: 3 },
            { pid: 203, name: 'Gabriel', label: '2 bonus', delta: 2, delta_pts: 2 },
            { pid: 500, name: 'Rogers', label: '1 bonus', delta: 1, delta_pts: 1 },
          ],
        },
      ],
    },
  ],
};

// Mock calc_<gw>.json - Global live points for ALL players
// This is critical for threat calculation
export const mockCalcPoints: Record<string, number> = {
  // Your team
  '400': 5,  // Dúbravka
  '201': 1,  // Thiaw
  '202': 4,  // Chalobah
  '203': 8,  // Gabriel (goal + bonus)
  '301': 6,  // B.Fernandes (assist)
  '302': 11, // Semenyo (goal + bonus)
  '303': 4,  // Cherki (assist + bonus)
  '304': 4,  // Rice (goal)
  '401': 1,  // Ekitiké
  '402': 6,  // Thiago (goal)
  '403': 2,  // Haaland
  // Bench
  '410': 1,  // Raya
  '411': 10, // Wilson (goal + bonus)
  '412': 2,  // Saka
  '413': 3,  // Senesi
  // Threats (players not in your team)
  '500': 10, // Rogers (goal + assist + bonus)
  '501': 4,  // Guéhi
  '502': 6,  // Enzo (goal)
  '503': 8,  // Van de Ven (goal + bonus)
  '504': 8,  // Virgil (goal + bonus)
  '505': 13, // Watkins (2 goals + bonus)
  '506': 10, // João Pedro (2 goals)
  '507': 2,  // Foden
  '508': 6,  // Donnarumma
  '509': 2,  // Tarkowski
  '510': 1,  // Andersen
  // More threats for variety
  '520': 7,  // Isak
  '521': 5,  // Palmer
  '522': 4,  // Alexander-Arnold
  '523': 6,  // Salah
  '524': 3,  // Saka
  '525': 8,  // Solanke
  '526': 5,  // Mbeumo
  '527': 4,  // Wissa
};

// Extended ownership maps to include all relevant players
export const mockLocalExtended: Record<string, number> = {
  // Your team (you own these, so threat = eo - 1)
  '400': 0.064,
  '201': 0.112,
  '202': 0.250,
  '203': 0.617,
  '301': 0.219,
  '302': 0.294,
  '303': 0.471,
  '304': 0.494,
  '401': 0.371,
  '402': 0.735,
  '403': 0.828,
  '410': 0.381,
  '411': 0.423,
  '412': 0.254,
  '413': 0.152,
  // Threats (you don't own these, so threat = eo)
  '500': 0.436, // Rogers - high EO threat
  '501': 0.357, // Guéhi
  '502': 0.197, // Enzo
  '503': 0.207, // Van de Ven
  '504': 0.113, // Virgil
  '505': 0.383, // Watkins - high EO
  '506': 0.269, // João Pedro
  '507': 0.345, // Foden
  '508': 0.062, // Donnarumma
  '509': 0.212, // Tarkowski
  '510': 0.097, // Andersen
  // Additional threats
  '520': 0.312, // Isak
  '521': 0.456, // Palmer
  '522': 0.287, // Alexander-Arnold
  '523': 0.534, // Salah
  '524': 0.398, // Saka
  '525': 0.234, // Solanke
  '526': 0.189, // Mbeumo
  '527': 0.145, // Wissa
};

export const mockTop10kExtended: Record<string, number> = {
  ...mockLocalExtended,
  // Slightly different for top 10k
  '500': 0.521,
  '505': 0.456,
  '523': 0.612,
  '521': 0.534,
};

export const mockEliteExtended: Record<string, number> = {
  ...mockLocalExtended,
  // Elite has different metas
  '500': 0.387,
  '505': 0.298,
  '523': 0.721,
  '521': 0.623,
};

// Extended players map for all players
export const mockPlayersExtended: Record<string, string> = {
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
  '520': 'Isak',
  '521': 'Palmer',
  '522': 'Alexander-Arnold',
  '523': 'Salah',
  '524': 'Saka',
  '525': 'Solanke',
  '526': 'Mbeumo',
  '527': 'Wissa',
};

// Extended teams map
export const mockTeamsExtended: Record<string, number> = {
  '400': 15, // Newcastle
  '201': 14, // Man Utd
  '202': 6,  // Chelsea
  '203': 1,  // Arsenal
  '301': 14, // Man Utd
  '302': 3,  // Bournemouth
  '303': 3,  // Bournemouth
  '304': 1,  // Arsenal
  '401': 7,  // Crystal Palace
  '402': 5,  // Brighton
  '403': 13, // Man City
  '410': 1,  // Arsenal
  '411': 9,  // Fulham
  '412': 1,  // Arsenal
  '413': 3,  // Bournemouth
  // Threats
  '500': 2,  // Aston Villa
  '501': 7,  // Crystal Palace
  '502': 6,  // Chelsea
  '503': 18, // Spurs
  '504': 12, // Liverpool
  '505': 2,  // Aston Villa
  '506': 5,  // Brighton
  '507': 13, // Man City
  '508': 13, // Man City (placeholder)
  '509': 8,  // Everton
  '510': 7,  // Crystal Palace
  '520': 15, // Newcastle
  '521': 6,  // Chelsea
  '522': 12, // Liverpool
  '523': 12, // Liverpool
  '524': 1,  // Arsenal
  '525': 18, // Spurs
  '526': 4,  // Brentford
  '527': 4,  // Brentford
};

// Extended types map
export const mockTypesExtended: Record<string, number> = {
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
  '500': 3,  // Rogers - MID
  '501': 2,  // Guéhi - DEF
  '502': 3,  // Enzo - MID
  '503': 2,  // Van de Ven - DEF
  '504': 2,  // Virgil - DEF
  '505': 4,  // Watkins - FWD
  '506': 4,  // João Pedro - FWD
  '507': 3,  // Foden - MID
  '508': 1,  // Donnarumma - GK
  '509': 2,  // Tarkowski - DEF
  '510': 2,  // Andersen - DEF
  '520': 4,  // Isak - FWD
  '521': 3,  // Palmer - MID
  '522': 2,  // Alexander-Arnold - DEF
  '523': 3,  // Salah - MID
  '524': 3,  // Saka - MID
  '525': 4,  // Solanke - FWD
  '526': 3,  // Mbeumo - MID
  '527': 4,  // Wissa - FWD
};
