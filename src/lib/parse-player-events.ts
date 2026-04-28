import type { PlayerEvents } from '@/types/fpl-data';

/** One row from explaind for popup display — keep "stat" and "stat Game 2" separate (no combining). */
export interface ExplainBreakdownRow {
  label: string;
  count: number;
  points: number;
}

/** Raw explaind rows for popups: stat and "stat Game 2" as separate rows, as from source. */
export function getExplainBreakdown(
  explaindArr: Array<[string, number, number]> | undefined
): ExplainBreakdownRow[] {
  if (!explaindArr) return [];
  const rows: ExplainBreakdownRow[] = [];
  for (const [eventName, count, points] of explaindArr) {
    const name = (eventName ?? '').trim();
    if (name.toLowerCase() === 'bps') continue;
    rows.push({ label: name, count: Number(count) || 0, points: Number(points) || 0 });
  }
  return rows;
}

/** Parse events from FPL explaind array format. Sums across games for totals (e.g. events in my team). */
export function parseEventsFromExplaind(
  explaindArr: Array<[string, number, number]> | undefined
): PlayerEvents {
  if (!explaindArr) return {};

  const events: PlayerEvents = {};

  const addNum = (k: keyof PlayerEvents, v: number) => {
    const cur = events[k];
    (events as Record<string, number>)[k] = (typeof cur === 'number' ? cur : 0) + v;
  };

  for (const [eventName, count, points] of explaindArr) {
    const name = eventName.toLowerCase().trim().replace(/\s+game\s+\d+$/i, '');
    if (name === 'bps') continue;
    if (name.includes('goal') && !name.includes('conceded') && !name.includes('own')) {
      addNum('goals', count);
      addNum('goalPoints', points);
    } else if (name.includes('assist')) {
      addNum('assists', count);
    } else if (name.includes('clean')) {
      events.cleanSheet = (events.cleanSheet || count > 0) as boolean;
    } else if (name.includes('bonus')) {
      addNum('bonus', count);
    } else if (name.includes('minute')) {
      addNum('minutes', count);
    } else if (name.includes('yellow')) {
      events.yellowCard = events.yellowCard || count > 0;
    } else if (name.includes('red')) {
      events.redCard = events.redCard || count > 0;
    } else if (name.includes('save') && !name.includes('pen')) {
      addNum('saves', count);
    } else if (name.includes('pen') && name.includes('save')) {
      events.penSaved = events.penSaved || count > 0;
    } else if (name.includes('pen') && name.includes('miss')) {
      events.penMissed = events.penMissed || count > 0;
    } else if (name.includes('own')) {
      addNum('ownGoal', count);
    } else if (name.includes('conceded')) {
      addNum('goalsConceded', count);
    } else if (name.includes('defcon') || name.includes('defensive_contribution')) {
      addNum('defensiveContributions', count);
    }
  }

  return events;
}
