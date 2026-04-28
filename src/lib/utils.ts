import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Player } from "@/types/fpl-data";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Ambiguous event titles to exclude from chart labels and top-events lists */
const AMBIGUOUS_EVENT_TITLES = [
  'other updates',
  'other',
  'updates',
  'miscellaneous',
  'general update',
  'bonus recalculated',
];

/** Returns true if the event title is too generic/ambiguous to show prominently */
export function isAmbiguousEventTitle(title: string | undefined): boolean {
  if (!title?.trim()) return true;
  const normalized = title.trim().toLowerCase();
  return (
    AMBIGUOUS_EVENT_TITLES.some((t) => normalized === t) ||
    normalized.includes('other updates')
  );
}

/** Build a map of player id -> Player from squad (goalkeeper, defenders, midfielders, forwards, bench). */
export function getPlayersById(players: {
  goalkeeper?: Player;
  defenders?: Player[];
  midfielders?: Player[];
  forwards?: Player[];
  bench?: Player[];
}): Map<string, Player> {
  const map = new Map<string, Player>();
  const add = (p: Player | undefined) => { if (p?.id) map.set(p.id, p); };
  if (players?.goalkeeper) add(players.goalkeeper);
  (players?.defenders || []).forEach(add);
  (players?.midfielders || []).forEach(add);
  (players?.forwards || []).forEach(add);
  (players?.bench || []).forEach(add);
  return map;
}
