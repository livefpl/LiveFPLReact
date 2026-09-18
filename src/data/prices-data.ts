/**
 * Static prices predictor data (sample from LiveFPL)
 */

export interface PricePlayer {
  id: number;
  name: string;
  team: string;
  teamId: number;
  pos: string;
  price: number; // e.g. 71 for £7.1
  progressNow: number; // 0-100+ or negative
  prediction: number;
  progressPerHr: number;
  timeframe: string; // "Tonight" | ">2 days" | "2 days"
  isRiser: boolean;
}

export interface TopTransfer {
  rank: number;
  playerIn: string;
  playerOut: string;
  playerInTeamId: number;
  playerOutTeamId: number;
  count: number;
  pct: string;
}

export interface SummaryPlayer {
  id: number;
  name: string;
  teamId: number;
  pos: string;
  price: number;
  prediction: number;
  /** Progress toward threshold now (0–100+ or negative). Shown and sorted by in summary. */
  progressNow?: number;
  isRiser: boolean;
}

export const PRICE_PLAYERS: PricePlayer[] = [
  { id: 5, name: 'Gabriel', team: 'Arsenal', teamId: 1, pos: 'DEF', price: 71, progressNow: 99.71, prediction: 100.18, progressPerHr: 0.02, timeframe: 'Tonight', isRiser: true },
  { id: 242, name: 'Dewsbury-Hall', team: 'Everton', teamId: 9, pos: 'MID', price: 49, progressNow: 95.97, prediction: 96.2, progressPerHr: 0.01, timeframe: '>2 days', isRiser: true },
  { id: 442, name: 'Maguire', team: 'Man Utd', teamId: 14, pos: 'DEF', price: 43, progressNow: 89.82, prediction: 89.78, progressPerHr: -0.0, timeframe: '>2 days', isRiser: true },
  { id: 440, name: 'Dalot', team: 'Man Utd', teamId: 14, pos: 'DEF', price: 45, progressNow: 86.93, prediction: 86.85, progressPerHr: -0.0, timeframe: '>2 days', isRiser: true },
  { id: 100, name: 'Kroupi.Jr', team: 'Bournemouth', teamId: 4, pos: 'FW', price: 47, progressNow: 84.24, prediction: 84.39, progressPerHr: 0.01, timeframe: '>2 days', isRiser: true },
  { id: 8, name: 'J.Timber', team: 'Arsenal', teamId: 1, pos: 'DEF', price: 64, progressNow: 84.25, prediction: 83.38, progressPerHr: -0.05, timeframe: '>2 days', isRiser: true },
  { id: 437, name: 'Martinez', team: 'Man Utd', teamId: 14, pos: 'DEF', price: 48, progressNow: 81.81, prediction: 81.96, progressPerHr: 0.01, timeframe: '>2 days', isRiser: true },
  { id: 547, name: 'E.Le Fée', team: 'Sunderland', teamId: 17, pos: 'MID', price: 49, progressNow: 80.35, prediction: 80.32, progressPerHr: -0.0, timeframe: '>2 days', isRiser: true },
  { id: 654, name: 'Strand Larsen', team: 'Crystal Palace', teamId: 8, pos: 'FW', price: 61, progressNow: 79.26, prediction: 80.11, progressPerHr: 0.04, timeframe: '>2 days', isRiser: true },
  { id: 458, name: 'Mainoo', team: 'Man Utd', teamId: 14, pos: 'MID', price: 46, progressNow: 77.81, prediction: 77.97, progressPerHr: 0.01, timeframe: '>2 days', isRiser: true },
  { id: 498, name: 'Senesi', team: 'Bournemouth', teamId: 4, pos: 'DEF', price: 48, progressNow: 76.96, prediction: 77.14, progressPerHr: 0.01, timeframe: '>2 days', isRiser: true },
  { id: 460, name: 'Barry', team: 'Man Utd', teamId: 14, pos: 'FW', price: 57, progressNow: 76.04, prediction: 75.99, progressPerHr: -0.0, timeframe: '>2 days', isRiser: true },
  { id: 617, name: 'Amad', team: 'Man Utd', teamId: 14, pos: 'MID', price: 62, progressNow: 74.55, prediction: 74.4, progressPerHr: -0.01, timeframe: '>2 days', isRiser: true },
  { id: 594, name: 'Madueke', team: 'Chelsea', teamId: 7, pos: 'MID', price: 68, progressNow: 69.0, prediction: 69.01, progressPerHr: 0.0, timeframe: '>2 days', isRiser: true },
  { id: 469, name: 'B.Fernandes', team: 'Newcastle', teamId: 15, pos: 'MID', price: 98, progressNow: 71.98, prediction: 73.61, progressPerHr: 0.08, timeframe: '>2 days', isRiser: true },
  { id: 581, name: 'Rayan', team: 'Burnley', teamId: 6, pos: 'MID', price: 55, progressNow: 71.82, prediction: 72.73, progressPerHr: 0.05, timeframe: '>2 days', isRiser: true },
  { id: 578, name: 'Igor Jesus', team: 'Brighton', teamId: 5, pos: 'FW', price: 58, progressNow: 70.32, prediction: 70.19, progressPerHr: -0.01, timeframe: '>2 days', isRiser: true },
  { id: 808, name: 'Abraham', team: 'Aston Villa', teamId: 2, pos: 'FW', price: 60, progressNow: -121.81, prediction: -121.77, progressPerHr: 0.3, timeframe: 'Tonight', isRiser: false },
  { id: 398, name: 'Haaland', team: 'Man City', teamId: 13, pos: 'FW', price: 149, progressNow: -59.23, prediction: -62.24, progressPerHr: -0.15, timeframe: '>2 days', isRiser: false },
  { id: 374, name: 'Foden', team: 'Man City', teamId: 13, pos: 'MID', price: 82, progressNow: -70.95, prediction: -72.01, progressPerHr: -0.05, timeframe: '>2 days', isRiser: false },
  { id: 596, name: 'Wilson', team: 'Newcastle', teamId: 15, pos: 'MID', price: 60, progressNow: -80.93, prediction: -81.55, progressPerHr: -0.03, timeframe: '>2 days', isRiser: false },
  { id: 513, name: 'Zubimendi', team: 'Arsenal', teamId: 1, pos: 'MID', price: 53, progressNow: -71.26, prediction: -71.05, progressPerHr: 0.01, timeframe: '>2 days', isRiser: false },
  { id: 509, name: 'Virgil', team: 'Liverpool', teamId: 12, pos: 'DEF', price: 59, progressNow: -74.02, prediction: -72.86, progressPerHr: 0.06, timeframe: '>2 days', isRiser: false },
  { id: 386, name: 'Gordon', team: 'Newcastle', teamId: 15, pos: 'MID', price: 72, progressNow: -56.6, prediction: -56.29, progressPerHr: 0.02, timeframe: '>2 days', isRiser: false },
  { id: 420, name: 'Palmer', team: 'Chelsea', teamId: 7, pos: 'MID', price: 106, progressNow: 3.26, prediction: 3.7, progressPerHr: 0.02, timeframe: '>2 days', isRiser: true },
  { id: 399, name: 'Watkins', team: 'Aston Villa', teamId: 2, pos: 'FW', price: 86, progressNow: 2.05, prediction: 2.67, progressPerHr: 0.03, timeframe: '>2 days', isRiser: true },
  { id: 392, name: 'M.Salah', team: 'Liverpool', teamId: 12, pos: 'MID', price: 140, progressNow: -6.62, prediction: -6.24, progressPerHr: 0.02, timeframe: '>2 days', isRiser: false },
  { id: 615, name: 'Semenyo', team: 'Bournemouth', teamId: 4, pos: 'MID', price: 79, progressNow: 69.24, prediction: 73.43, progressPerHr: 0.22, timeframe: '>2 days', isRiser: true },
  { id: 407, name: 'Bruno G.', team: 'Newcastle', teamId: 15, pos: 'MID', price: 70, progressNow: -20.04, prediction: -25.04, progressPerHr: -0.26, timeframe: '>2 days', isRiser: false },
];

export const TOP_TRANSFERS: TopTransfer[] = [
  { rank: 1, playerIn: 'Semenyo', playerOut: 'Bruno G.', playerInTeamId: 4, playerOutTeamId: 15, count: 543, pct: '2.1%' },
  { rank: 2, playerIn: 'Palmer', playerOut: 'Bruno G.', playerInTeamId: 7, playerOutTeamId: 15, count: 458, pct: '1.77%' },
  { rank: 3, playerIn: 'Rogers', playerOut: 'Bruno G.', playerInTeamId: 2, playerOutTeamId: 15, count: 393, pct: '1.52%' },
  { rank: 4, playerIn: 'João Pedro', playerOut: 'Haaland', playerInTeamId: 7, playerOutTeamId: 13, count: 383, pct: '1.48%' },
  { rank: 5, playerIn: 'B.Fernandes', playerOut: 'Bruno G.', playerInTeamId: 14, playerOutTeamId: 15, count: 286, pct: '1.11%' },
  { rank: 6, playerIn: 'Thiago', playerOut: 'Haaland', playerInTeamId: 5, playerOutTeamId: 13, count: 278, pct: '1.07%' },
  { rank: 7, playerIn: 'Mbeumo', playerOut: 'Bruno G.', playerInTeamId: 5, playerOutTeamId: 15, count: 259, pct: '1.0%' },
  { rank: 8, playerIn: 'Enzo', playerOut: 'Bruno G.', playerInTeamId: 7, playerOutTeamId: 15, count: 251, pct: '0.97%' },
  { rank: 9, playerIn: 'Ekitiké', playerOut: 'Haaland', playerInTeamId: 3, playerOutTeamId: 13, count: 213, pct: '0.83%' },
  { rank: 10, playerIn: 'Summerville', playerOut: 'Bruno G.', playerInTeamId: 19, playerOutTeamId: 15, count: 195, pct: '0.76%' },
];

export const SUMMARY_RISES_ALREADY: SummaryPlayer[] = [];
export const SUMMARY_RISES_PROJECTED: SummaryPlayer[] = [
  { id: 5, name: 'Gabriel', teamId: 1, pos: 'DEF', price: 71, prediction: 100.18, isRiser: true },
];
export const SUMMARY_FALLS_ALREADY: SummaryPlayer[] = [
  { id: 808, name: 'Abraham', teamId: 2, pos: 'FW', price: 60, prediction: -121.77, isRiser: false },
];
export const SUMMARY_FALLS_PROJECTED: SummaryPlayer[] = [];

export const TEAMS: Record<number, string> = {
  1: 'Arsenal', 2: 'Aston Villa', 3: 'Bournemouth', 4: 'Brentford', 5: 'Brighton', 6: 'Chelsea',
  7: 'Coventry City', 8: 'Crystal Palace', 9: 'Everton', 10: 'Fulham', 11: 'Hull City', 12: 'Ipswich Town',
  13: 'Leeds', 14: 'Liverpool', 15: 'Man City', 16: 'Man Utd', 17: 'Newcastle', 18: "Nott'm Forest", 19: 'Spurs', 20: 'Sunderland',
};

export const TEAM_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
