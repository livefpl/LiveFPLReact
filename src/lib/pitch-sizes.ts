/**
 * Single source of truth for all pitch and player card sizes across the app.
 * Used by: PitchView (rank pitch), RankGainsPitch, TeamEventsPitch, ThreatsTeamPitch,
 * DifferentialsGrid, and PlayerCard. Change here to affect all pitches at once.
 */

/** Player card on pitch (main rank, rank gains, team events, threats, differentials) */
export const pitchCard = {
  /** Card container width */
  wrapper: 'w-[68px] sm:w-[76px] md:w-[92px]',
  /** Shirt image height */
  shirt: 'h-11 sm:h-12 md:h-[56px]',
  /** Player name (and primary label) */
  name: 'text-[11px] sm:text-xs md:text-sm leading-tight',
  /** Points number */
  points: 'text-[10px] sm:text-xs md:text-sm leading-tight',
  /** Subtext under name (EO %, "Each pt", etc.) */
  subtext: 'text-[9px] sm:text-[10px] md:text-xs leading-tight',
  /** Smallest row (ranks, event icons, % impact) */
  extra: 'text-[9px] sm:text-[10px] md:text-xs leading-tight',
  /** Small inline arrow/icon next to numbers */
  arrow: 'h-2 w-2 sm:h-2.5 sm:w-2.5',
  /** Emoji / badge position and size */
  emoji: 'text-[11px] sm:text-xs md:text-sm top-6 right-0.5',
  badge: 'top-4 sm:top-4 left-0.5 w-4 h-4 sm:w-5 sm:h-5 text-[9px] sm:text-[10px]',
} as const;

/** Smaller player card for threats pitch only */
export const pitchCardCompact = {
  wrapper: 'w-[52px] sm:w-[58px] md:w-[68px]',
  shirt: 'h-8 sm:h-9 md:h-10',
  name: 'text-[9px] sm:text-[10px] md:text-xs leading-tight',
  points: 'text-[9px] sm:text-[10px] md:text-xs leading-tight',
  subtext: 'text-[8px] sm:text-[9px] md:text-[10px] leading-tight',
  extra: 'text-[8px] sm:text-[9px] md:text-[10px] leading-tight',
  arrow: 'h-1.5 w-1.5 sm:h-2 sm:w-2',
  emoji: 'text-[9px] sm:text-[10px] top-5 right-0.5',
  badge: 'top-3 left-0.5 w-3 h-3 sm:w-3.5 sm:h-3.5 text-[8px] sm:text-[9px]',
} as const;

/** Gameweek / section header bar above the pitch (rank, rank gains, team events) */
export const pitchHeader = {
  /** Outer bar padding */
  bar: 'px-2 sm:px-3 py-2 sm:py-2.5 rounded-t-lg sm:rounded-t-xl',
  /** Grid base text size */
  gridText: 'text-xs sm:text-sm md:text-base',
  /** Left column title (manager name / section name) */
  title: 'text-sm sm:text-base font-bold truncate leading-tight',
  /** Subtitle (Gameweek N) */
  subtitle: 'text-xs sm:text-sm font-medium',
  /** Chip badge (BB, TC, etc.) */
  chip: 'text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-px rounded uppercase',
  /** Center score */
  score: 'text-lg md:text-xl font-bold leading-tight',
  /** Center rank */
  rank: 'text-base md:text-lg font-bold leading-tight',
  /** Rank arrow in header */
  rankArrow: 'h-3 w-3 md:h-3.5 md:w-3.5',
  /** Right column stats (Safety, Top10k, etc.) */
  rightStats: 'text-xs sm:text-sm md:text-base',
} as const;

/** Floating stats box on the pitch (score + rank + change) */
export const pitchStatsBox = {
  /** Box container */
  box: 'absolute top-10 right-1.5 sm:top-10 sm:right-2 z-10 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 text-center shadow-md min-w-[58px] sm:min-w-[64px] md:min-w-[68px] lg:min-w-[80px]',
  /** Toggle label (Pre/Post subs) */
  label: 'text-[10px] sm:text-xs',
  /** Main score */
  score: 'text-sm sm:text-base md:text-base font-bold leading-tight',
  /** Rank line */
  rank: 'text-xs sm:text-sm md:text-sm font-bold leading-tight',
  /** Rank arrow in box */
  rankArrow: 'h-2.5 w-2.5 sm:h-3 sm:w-3 md:h-3.5 md:w-3.5',
  /** Rank change line */
  rankChange: 'text-[9px] sm:text-[10px] font-medium',
  rankChangeArrow: 'h-2 w-2 sm:h-2.5 sm:w-2.5 md:h-3 md:w-3',
} as const;

/** Pitch content area (padding around player rows) */
export const pitchContent = {
  /** Padding for the starting XI / player rows */
  padding: 'p-2 sm:p-3 md:p-4 pb-1 sm:pb-2 pt-2 sm:pt-3',
  /** Gap between player cards in a row */
  gap: 'gap-3 sm:gap-4 md:gap-5',
  /** Margin below a row (e.g. below defenders) */
  rowMargin: 'mb-2 sm:mb-3',
} as const;

/** EO legend (Top10k / Near U) and bench area */
export const pitchLegend = {
  /** Legend text (Top10k, Near U) */
  text: 'text-[10px] sm:text-xs',
  /** Bench / bottom area padding */
  benchPadding: 'px-2 sm:px-4 pt-2 sm:pt-3 pb-3 sm:pb-4',
  benchBoostText: 'text-xs sm:text-sm font-medium',
} as const;
