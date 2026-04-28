// Mock FPL Data - This serves as the fallback when window.__FPL_DATA__ is not provided
// This also documents the exact shape Flask should provide

import type { FPLData } from '@/types/fpl-data';

export const mockFPLData: FPLData = {
  // Manager info
  teamName: 'Mohamed Ragab',
  managerName: 'Mo',
  gameweek: 23,

  // Leagues
  leagues: [
    { id: 314, name: 'Overall' },
    { id: 1001, name: 'FPL Egypt' },
    { id: 2045, name: 'Reddit FPL' },
    { id: 3089, name: 'Work League' },
    { id: 5456, name: 'Premium Members' },
  ],

  // Status
  greenArrowStatus: {
    yourPoints: 40,
    safetyPoints: 43,
    newRank: 610067,
    oldRank: 850000, // Was outside the milestone range (worse than 750k)
    milestoneBracket: {
      above: { label: '500k', rank: 500000, pointsBehind: 5 },
      below: { label: '750k', rank: 750000, pointsAhead: 3 },
      positionPercent: 56, // 56% of the way from 750k toward 500k
    },
  },

  captainStatus: {
    name: 'Semenyo',
    points: 8,
    status: 'played',
    vsTop10k: 7.2,
    vsElite: 7.5,
  },

  playStatus: {
    inPlay: 0,
    toPlay: 0,
    inPlayTop10k: 0,
    toPlayTop10k: 0,
    templateMatch: 65,
    templateRating: 'Moderately Differential',
  },

  // Players
  players: {
    goalkeeper: { id: 'gk1', name: 'Dúbravka', clubId: 3, points: 5, status: 'played', ownership: { top10k: 6.2, local: 6.4, elite: 6.2 }, isDifferential: true, emoji: '⭐', events: { minutes: 90, goalsConceded: 2, saves: 9, bonus: 1 } },
    defenders: [
      { id: 'd1', name: 'Thiaw', clubId: 15, points: 1, status: 'played', ownership: { top10k: 18.9, local: 11.2, elite: 18.9 }, events: { minutes: 90, goalsConceded: 2 } },
      { id: 'd2', name: 'Chalobah', clubId: 4, points: 4, status: 'played', ownership: { top10k: 23.4, local: 25.0, elite: 23.4 }, events: { minutes: 90, cleanSheet: true } },
      { id: 'd3', name: 'Gabriel', clubId: 1, points: 1, status: 'played', ownership: { top10k: 80.0, local: 61.7, elite: 80.0 }, events: { minutes: 90, goalsConceded: 3 } },
    ],
    midfielders: [
      { id: 'm1', name: 'B.Fernandes', clubId: 14, points: 5, status: 'played', ownership: { top10k: 29.4, local: 21.9, elite: 29.4 }, emoji: '⭐', events: { minutes: 90, assists: 1 } },
      { id: 'm2', name: 'Semenyo', clubId: 13, points: 16, status: 'played', isCaptain: true, ownership: { top10k: 29.4, local: 21.9, elite: 29.4 }, emoji: '⭐', events: { minutes: 90, goals: 1, cleanSheet: true } },
      { id: 'm3', name: 'Cherki', clubId: 13, points: 3, status: 'played', ownership: { top10k: 37.8, local: 47.1, elite: 37.8 }, events: { minutes: 90 } },
      { id: 'm4', name: 'Rice', clubId: 1, points: 1, status: 'played', ownership: { top10k: 55.5, local: 49.4, elite: 55.5 }, events: { minutes: 90, goalsConceded: 3 } },
    ],
    forwards: [
      { id: 'f1', name: 'Ekitiké', clubId: 12, points: 1, status: 'played', ownership: { top10k: 43.5, local: 37.1, elite: 43.5 }, events: { minutes: 70 } },
      { id: 'f2', name: 'Thiago', clubId: 5, points: 2, status: 'played', isViceCaptain: true, ownership: { top10k: 82.6, local: 73.5, elite: 82.6 }, events: { minutes: 90 } },
      { id: 'f3', name: 'Haaland', clubId: 13, points: 1, status: 'played', ownership: { top10k: 173.0, local: 182.8, elite: 173.0 }, emoji: '🕵', events: { minutes: 90 } },
    ],
    bench: [
      { id: 'b1', name: 'Raya', clubId: 1, points: 1, status: 'played', ownership: { top10k: 45.2, local: 38.1, elite: 45.2 }, events: { minutes: 90, goalsConceded: 3 } },
      { id: 'b2', name: 'Wilson', clubId: 10, points: 10, status: 'played', ownership: { top10k: 12.3, local: 42.3, elite: 12.3 }, events: { minutes: 90, goals: 1, assists: 1, bonus: 2 } },
      { id: 'b3', name: 'Saka', clubId: 1, points: 2, status: 'played', ownership: { top10k: 31.2, local: 25.4, elite: 31.2 }, events: { minutes: 90 } },
      { id: 'b4', name: 'Senesi', clubId: 13, points: 3, status: 'played', ownership: { top10k: 8.7, local: 15.2, elite: 8.7 }, events: { minutes: 90 } },
    ],
  },

  // Differentials & Threats
  differentials: [
    { name: 'Semenyo', clubId: 13, points: 8, impact: 152.9, emoji: '⭐' },
    { name: 'Dúbravka', clubId: 3, points: 5, impact: 93.6, emoji: '⭐' },
    { name: 'Thiaw', clubId: 15, points: 1, impact: 88.8, emoji: '👎' },
    { name: 'Cherki', clubId: 13, points: 3, impact: 84.8, emoji: '👎' },
    { name: 'B.Fernandes', clubId: 14, points: 5, impact: 78.1, emoji: '⭐' },
  ],

  threats: [
    { name: 'Haaland', clubId: 13, points: 1, impact: -82.8, emoji: '😃' },
    { name: 'Rogers', clubId: 2, points: 8, impact: -43.6, emoji: '😔' },
    { name: 'Wilson', clubId: 10, points: 10, impact: -42.3, emoji: '😔' },
    { name: 'Guéhi', clubId: 13, points: 6, impact: -35.7, emoji: '😔' },
    { name: 'Foden', clubId: 13, points: 1, impact: -34.5, emoji: '😃' },
  ],

  // Matches & Events
  matches: [
    {
      id: '1',
      homeTeam: { name: 'Man City', clubId: 13, score: 2 },
      awayTeam: { name: 'Wolves', clubId: 20, score: 0 },
      status: 'done',
      scorers: { home: ['Semenyo', 'Marmoush'], away: [] },
      assists: { home: ['Matheus N.', 'Bernardo'], away: [] },
      bpsHome: [
        { name: 'Matheus N.', points: 36, bonus: 3 },
        { name: 'Marmoush', points: 31, bonus: 2 },
        { name: 'Donnarumma', points: 31, bonus: 2 },
        { name: 'Guéhi', points: 29, bonus: 0 },
        { name: 'Khusanov', points: 27, bonus: 0 },
      ],
      bpsAway: [
        { name: 'José Sá', points: 22, bonus: 0 },
        { name: 'S.Bueno', points: 18, bonus: 0 },
        { name: 'Mosquera', points: 15, bonus: 0 },
      ],
      defconHome: [
        { name: 'Rodrigo', rating: '11/12', bonusGained: 2 },
        { name: 'Bernardo', rating: '10/12', bonusGained: 1 },
        { name: 'Cherki', rating: '7/12' },
        { name: 'Khusanov', rating: '6/10' },
      ],
      defconAway: [
        { name: 'Gomes', rating: '13/12', bonusGained: 3 },
        { name: 'André', rating: '11/12', bonusGained: 1 },
        { name: 'Mosquera', rating: '8/10' },
      ],
    },
    {
      id: '2',
      homeTeam: { name: 'Arsenal', clubId: 1, score: 2 },
      awayTeam: { name: 'Man Utd', clubId: 14, score: 1 },
      status: 'done',
      scorers: { home: ['Gabriel', 'Saka'], away: ['Rashford'] },
      bpsHome: [
        { name: 'Gabriel', points: 34, bonus: 3 },
        { name: 'Saka', points: 28, bonus: 2 },
        { name: 'Raya', points: 25, bonus: 1 },
      ],
      bpsAway: [
        { name: 'Rashford', points: 22, bonus: 0 },
        { name: 'B.Fernandes', points: 20, bonus: 0 },
      ],
      defconHome: [
        { name: 'Gabriel', rating: '10/10', bonusGained: 2 },
        { name: 'Saliba', rating: '9/10', bonusGained: 1 },
      ],
      defconAway: [
        { name: 'Maguire', rating: '8/10' },
        { name: 'De Ligt', rating: '7/10' },
      ],
    },
  ],

  events: [
    {
      id: '1',
      type: 'goal',
      title: 'GOAL — Semenyo (Assist: Bernardo)',
      subtitle: 'Jan 15, 10:59 AM · Man City-Wolves · 2-0 · 45\'',
      time: '10:59 AM',
      dateTime: 'Jan 15, 10:59 AM',
      pointsImpact: 9.53,
      rankImpact: 50096,
      gameId: '1',
      details: [
        { name: 'Semenyo (Bonus, Goal)', delta: 6, you: 2.00, eo: 47.1, impact: 9.17 },
        { name: 'Guéhi (Bonus)', delta: -1, you: 0, eo: 35.7, impact: 0.36 },
      ],
    },
    {
      id: '2',
      type: 'save',
      title: 'Saves',
      subtitle: 'Jan 15, 10:42 AM · Burnley-Spurs · 0-1 · 39\'',
      time: '10:42 AM',
      dateTime: 'Jan 15, 10:42 AM',
      pointsImpact: 0.94,
      rankImpact: 11650,
      gameId: '2',
      details: [
        { name: 'Dúbravka (Saves)', delta: 1, you: 1.00, eo: 6.4, impact: 0.94 },
      ],
    },
    {
      id: '3',
      type: 'goal',
      title: 'GOAL — Van de Ven',
      subtitle: 'Jan 15, 10:42 AM · Burnley-Spurs · 0-1 · 39\'',
      time: '10:42 AM',
      dateTime: 'Jan 15, 10:42 AM',
      pointsImpact: 0,
      rankImpact: 0,
      gameId: '2',
      details: [
        { name: 'Dúbravka (Bonus)', delta: 2, you: 1.00, eo: 6.4, impact: 1.87 },
        { name: 'Van de Ven (Bonus, Goal)', delta: 9, you: 0, eo: 20.7, impact: -1.86 },
      ],
    },
  ],

  games: [
    { id: '1', name: 'Man City vs Wolves' },
    { id: '2', name: 'Arsenal vs Man Utd' },
  ],

  // Rank & Stats
  rankDetails: {
    managerName: 'Mohamed',
    safety: 43,
    points: 40,
    totalPoints: 1299,
    benched: 2,
    transferCost: 0,
    gwRank: 610067,
    top10kAvg: 39.44,
    eliteAvg: 42.23,
    overallAvg: 43.75,
    pointsGained: -3,
    ranksGained: -40825,
    rankPreSubs: 582324,
    oldRank: 569242,
    changePercent: 7.17,
    rankPostSubs: 610067,
    pointsToNextMilestone: 7,
    nextMilestone: '500k',
    pointsToTop10k: 101,
    star: { name: 'Semenyo', points: 8, gain: 12.23, effectivePts: 4.84, clubId: 13 },
    flop: { name: 'Thiaw', points: 1, gain: 0.89, effectivePts: 0.63, clubId: 15 },
    killer: { name: 'Wilson', points: 10, loss: 46530, effectivePts: -1.69, clubId: 10 },
    lastUpdated: '2026-01-27 09:59:58 GMT',
  },

  teamEventsPitch: {
    goalkeeper: { id: 'gk1', name: 'Dúbravka', clubId: 3, points: 5, events: { cleanSheet: true, saves: 4, bonus: 1 } },
    defenders: [
      { id: 'd1', name: 'Thiaw', clubId: 15, points: 1, events: { minutes: 90 } },
      { id: 'd2', name: 'Chalobah', clubId: 4, points: 4, events: { cleanSheet: true } },
      { id: 'd3', name: 'Gabriel', clubId: 1, points: 1, events: { yellowCard: true } },
    ],
    midfielders: [
      { id: 'm1', name: 'B.Fernandes', clubId: 14, points: 5, events: { assists: 1 } },
      { id: 'm2', name: 'Semenyo', clubId: 13, points: 16, events: { goals: 1, assists: 1, bonus: 3 } },
      { id: 'm3', name: 'Cherki', clubId: 13, points: 3, events: { minutes: 90 } },
      { id: 'm4', name: 'Rice', clubId: 1, points: 1, events: { minutes: 90 } },
    ],
    forwards: [
      { id: 'f1', name: 'Ekitiké', clubId: 12, points: 1, events: { minutes: 70 } },
      { id: 'f2', name: 'Thiago', clubId: 5, points: 2, events: { minutes: 90 } },
      { id: 'f3', name: 'Haaland', clubId: 13, points: 1, events: { minutes: 90 } },
    ],
  },

  teamComparison: [
    { stat: 'Final Scores', yourTeam: '40 (0) = 40', top10k: '39.44', overall: '44.06 (-0.31)', legendary: '42.43 (-0.20)' },
    { stat: 'Number of Fixtures', yourTeam: '12/12', top10k: '12.1/12.1', overall: '12.09/12.09', legendary: '12.0/12.0' },
    { stat: 'Budget to Play', yourTeam: '£0.0/£83.9', top10k: '£0.0/£79.8', overall: '£0.0/£74.3', legendary: '£0.0/£80.6' },
    { stat: 'Captain Points', yourTeam: '16', top10k: '3.12', overall: '4.33', legendary: '4.43' },
  ],

  rankGainsPitch: {
    goalkeeper: { name: 'Dúbravka', clubId: 3, points: 5, ranksPerPoint: 11175, totalRanks: 55876, priceProgress: 50.1, emoji: '⭐' },
    defenders: [
      { name: 'Thiaw', clubId: 15, points: 1, ranksPerPoint: 10596, totalRanks: 10596, priceProgress: 30.3, emoji: '⭐' },
      { name: 'Chalobah', clubId: 4, points: 4, ranksPerPoint: 8948, totalRanks: 35792, priceProgress: 11.6 },
      { name: 'Gabriel', clubId: 1, points: 1, ranksPerPoint: 4576, totalRanks: 4576, priceProgress: 0.1 },
    ],
    midfielders: [
      { name: 'B.Fernandes', clubId: 14, points: 5, ranksPerPoint: 9321, totalRanks: 46605, priceProgress: 21.3, emoji: '⭐' },
      { name: 'Semenyo', clubId: 13, points: 16, ranksPerPoint: 9121, totalRanks: 145942, priceProgress: 21.3, emoji: '⭐' },
      { name: 'Cherki', clubId: 13, points: 3, ranksPerPoint: 7500, totalRanks: 22500, priceProgress: -15.2 },
      { name: 'Rice', clubId: 1, points: 1, ranksPerPoint: 5000, totalRanks: 5000, priceProgress: 5.0 },
    ],
    forwards: [
      { name: 'Ekitiké', clubId: 12, points: 1, ranksPerPoint: 6200, totalRanks: 6200, priceProgress: -8.5 },
      { name: 'Thiago', clubId: 5, points: 2, ranksPerPoint: 4100, totalRanks: 8200, priceProgress: 12.3 },
      { name: 'Haaland', clubId: 13, points: 1, ranksPerPoint: 1500, totalRanks: 1500, priceProgress: -25.0, emoji: '🕵' },
    ],
  },

  threatsTeam: {
    goalkeeper: { name: 'Donnarumma', clubId: 13, points: 8, eo: 6.23, ranksLost: 7040, priceProgress: -2.7 },
    defenders: [
      { name: 'Van de Ven', clubId: 17, points: 7, eo: 20.68, ranksLost: 20436, priceProgress: -52.7, emoji: '😈' },
      { name: 'Virgil', clubId: 11, points: 9, eo: 11.34, ranksLost: 14412, priceProgress: -50.7 },
      { name: 'Tarkowski', clubId: 7, points: 4, eo: 21.22, ranksLost: 11983, priceProgress: 30.7 },
      { name: 'Andersen', clubId: 6, points: 10, eo: 9.69, ranksLost: 10938, priceProgress: -17.0, emoji: '💀' },
    ],
    midfielders: [
      { name: 'Rogers', clubId: 2, points: 8, eo: 43.59, ranksLost: 49218, priceProgress: -47.2 },
      { name: 'Enzo', clubId: 4, points: 8, eo: 19.67, ranksLost: 22214, priceProgress: 67.5 },
      { name: 'Saka', clubId: 1, points: 2, eo: 31.23, ranksLost: 8815, priceProgress: -14.0 },
      { name: 'Foden', clubId: 13, points: 1, eo: 34.52, ranksLost: 4872, priceProgress: -69.3 },
    ],
    forwards: [
      { name: 'Haaland', clubId: 13, points: 1, eo: 82.83, ranksLost: 11692, priceProgress: -12.0 },
      { name: 'Watkins', clubId: 2, points: 8, eo: 10.31, ranksLost: 11639, priceProgress: -42.4 },
      { name: 'João Pedro', clubId: 5, points: 12, eo: 6.85, ranksLost: 11608, priceProgress: 0.7 },
    ],
  },

  // Summary
  gwSummary: {
    gameweek: 23,
    points: 40,
    transferCost: 0,
    rank: 610067,
    mainStar: { name: 'Semenyo', points: 8, clubId: 13 },
    managerName: 'MOHAMED RAGAB',
    cardType: 'silver',
    formation: { fwd: 4, mid: 25, def: 6, gk: 5 },
    safety: 43,
    ptsGain: -3,
    rankChange: -7.17,
    template: 65.0,
  },

  teamRatings: {
    templateRating: 'Moderately Differential',
    templatePercentage: 65.0,
    positions: [
      { position: 'GoalKeeper', rating: 'Light', percentage: 15.0 },
      { position: 'Defence', rating: 'Light', percentage: 15.0 },
      { position: 'Midfield', rating: 'Heavy', percentage: 75.0 },
      { position: 'Attack', rating: 'Average', percentage: 28.0 },
    ],
  },

  // Transfers
  yourTransfers: {
    transfers: [
      { playerIn: { name: 'Semenyo', clubId: 13 }, playerOut: { name: 'Wirtz', clubId: 18 }, immediateGain: 8 },
      { playerIn: { name: 'B.Fernandes', clubId: 14 }, playerOut: { name: 'Foden', clubId: 13 }, immediateGain: 5 },
    ],
    totalGain: 10,
    transferCost: 0,
  },

  popularTransfers: [
    { percentage: 9.54, playerIn: { name: 'B.Fernandes', clubId: 14 }, playerOut: { name: 'Foden', clubId: 13 }, immediateGain: 4 },
    { percentage: 4.18, playerIn: { name: 'Semenyo', clubId: 13 }, playerOut: { name: 'Foden', clubId: 13 }, immediateGain: 8 },
    { percentage: 3.34, playerIn: { name: 'B.Fernandes', clubId: 14 }, playerOut: { name: 'Cunha', clubId: 20 }, immediateGain: -4 },
    { percentage: 2.85, playerIn: { name: 'Enzo', clubId: 4 }, playerOut: { name: 'Bruno G.', clubId: 16 }, immediateGain: 8 },
    { percentage: 2.69, playerIn: { name: 'Enzo', clubId: 4 }, playerOut: { name: 'Foden', clubId: 13 }, immediateGain: 8 },
  ],

  // Tables
  mainThreats: [
    { name: 'Wilson', clubId: 10, eo: 42.32, liveScore: 10, effectivePoints: 4.23 },
    { name: 'Rogers', clubId: 2, eo: 43.59, liveScore: 8, effectivePoints: 3.49 },
    { name: 'Guéhi', clubId: 6, eo: 35.66, liveScore: 6, effectivePoints: 2.14 },
    { name: 'Enzo', clubId: 4, eo: 19.67, liveScore: 8, effectivePoints: 1.57 },
    { name: 'Van de Ven', clubId: 17, eo: 20.68, liveScore: 7, effectivePoints: 1.45 },
    { name: 'Virgil', clubId: 11, eo: 11.34, liveScore: 9, effectivePoints: 1.02 },
    { name: 'Haaland', clubId: 13, eo: 82.83, liveScore: 1, effectivePoints: 0.83 },
  ],

  liveTotals: [
    { rank: '1', points: 1527, pointsPostAutoSubs: 1529, howFarAhead: 230 },
    { rank: '100', points: 1467, pointsPostAutoSubs: 1471, howFarAhead: 172 },
    { rank: '1K', points: 1436, pointsPostAutoSubs: 1438, howFarAhead: 139 },
    { rank: '5K', points: 1411, pointsPostAutoSubs: 1412, howFarAhead: 113 },
    { rank: '10K', points: 1399, pointsPostAutoSubs: 1400, howFarAhead: 101 },
    { rank: '25K', points: 1381, pointsPostAutoSubs: 1383, howFarAhead: 84 },
    { rank: '50K', points: 1367, pointsPostAutoSubs: 1369, howFarAhead: 70 },
    { rank: '100K', points: 1351, pointsPostAutoSubs: 1353, howFarAhead: 54 },
    { rank: '200K', points: 1333, pointsPostAutoSubs: 1335, howFarAhead: 36 },
    { rank: '500K', points: 1304, pointsPostAutoSubs: 1306, howFarAhead: 7 },
    { rank: '1M', points: 1276, pointsPostAutoSubs: 1278, howFarAhead: -21 },
    { rank: '2M', points: 1239, pointsPostAutoSubs: 1241, howFarAhead: -58 },
  ],

  plTeamEffect: [
    { team: 'Man City', clubId: 13, yourPoints: 20, avgPointsAroundYou: 10.22, gain: 9.78 },
    { team: 'Fulham', clubId: 9, yourPoints: 0, avgPointsAroundYou: 5.08, gain: -5.08 },
    { team: 'Aston Villa', clubId: 2, yourPoints: 0, avgPointsAroundYou: 4.86, gain: -4.86 },
    { team: 'Burnley', clubId: 3, yourPoints: 5, avgPointsAroundYou: 0.33, gain: 4.67 },
    { team: 'Man Utd', clubId: 14, yourPoints: 5, avgPointsAroundYou: 2.27, gain: 2.73 },
    { team: 'Spurs', clubId: 17, yourPoints: 0, avgPointsAroundYou: 1.65, gain: -1.65 },
    { team: 'Everton', clubId: 7, yourPoints: 0, avgPointsAroundYou: 1.51, gain: -1.51 },
    { team: 'Liverpool', clubId: 11, yourPoints: 1, avgPointsAroundYou: 2.20, gain: -1.20 },
    { team: 'Chelsea', clubId: 4, yourPoints: 4, avgPointsAroundYou: 4.41, gain: -0.41 },
    { team: 'Arsenal', clubId: 1, yourPoints: 2, avgPointsAroundYou: 2.48, gain: -0.48 },
  ],

  // Clones
  clonesInfo: {
    cloneCount: 1,
    averageClonesPerManager: 5.59,
    mostDuplicatedTeam: 327,
    sharedPlayers: 5.1,
    cloneRating: 46.5,
    overlapDistribution: [
      { players: 11, percentage: 0 },
      { players: 10, percentage: 0 },
      { players: 9, percentage: 0 },
      { players: 8, percentage: 1 },
      { players: 7, percentage: 10.1 },
      { players: 6, percentage: 37.9 },
      { players: 5, percentage: 72.2 },
      { players: 4, percentage: 92 },
      { players: 3, percentage: 98.7 },
      { players: 2, percentage: 99.9 },
    ],
  },
  
  // Unified threats - required by FPLData
  unifiedThreats: [],
};
