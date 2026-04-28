import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import { cn } from '@/lib/utils';
import type { PlayerEvents } from '@/types/fpl-data';

/** When provided, popup shows these rows as-is (e.g. "Minutes", "Minutes Game 2" separate). */
export type EventsBreakdownRow = { label: string; count: number; points: number };

interface EventsTableProps {
  events: PlayerEvents;
  /** Raw explain rows: show "stat" and "stat Game 2" separately in popup */
  breakdown?: EventsBreakdownRow[];
}

export function EventsTable({ events, breakdown }: EventsTableProps) {
  const rows: { event: string; value: string | number; points: number | string }[] = [];

  if (breakdown && breakdown.length > 0) {
    for (const row of breakdown) {
      const pts = row.points;
      rows.push({
        event: row.label.trim() || '—',
        value: row.count,
        points: pts,
      });
    }
  } else {
    if (events.minutes) rows.push({ event: 'Minutes', value: events.minutes, points: events.minutes >= 60 ? 2 : 1 });
    if (events.goals) rows.push({ event: 'Goals', value: events.goals, points: events.goalPoints ?? events.goals * 5 });
    if (events.assists) rows.push({ event: 'Assists', value: events.assists, points: events.assists * 3 });
    if (events.cleanSheet) rows.push({ event: 'Clean Sheet', value: '✓', points: 4 });
    if (events.bonus) rows.push({ event: 'Bonus', value: events.bonus, points: events.bonus });
    if (events.saves) rows.push({ event: 'Saves', value: events.saves, points: Math.floor(events.saves / 3) });
    if (events.defensiveContributions) {
      const defconPts = events.defensiveContributions >= 10 ? 2 : 0;
      rows.push({ event: 'DefCons', value: events.defensiveContributions, points: defconPts });
    }
    if (events.goalsConceded) rows.push({ event: 'Goals Conceded', value: events.goalsConceded, points: -Math.floor(events.goalsConceded / 2) });
    if (events.yellowCard) rows.push({ event: 'Yellow Card', value: 1, points: -1 });
    if (events.redCard) rows.push({ event: 'Red Card', value: '🔴', points: -3 });
    if (events.penSaved) rows.push({ event: 'Pen Saved', value: '✓', points: 5 });
    if (events.penMissed) rows.push({ event: 'Pen Missed', value: '✗', points: -2 });
    if (events.ownGoal) rows.push({ event: 'Own Goal', value: events.ownGoal, points: events.ownGoal * -2 });
  }

  if (rows.length === 0) return <p className="text-xs text-muted-foreground">No events yet</p>;

  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-border">
          <th className="text-left py-1 font-medium">Event</th>
          <th className="text-center py-1 font-medium">Value</th>
          <th className="text-right py-1 font-medium">Pts</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, idx) => {
          const pts = typeof row.points === 'number' ? row.points : 0;
          const ptsDisplay = typeof row.points === 'string' ? row.points : (pts > 0 ? `+${pts}` : pts);
          return (
            <tr key={idx} className="border-b border-border/50 last:border-0">
              <td className="py-0.5">
                {row.event === 'DefCons' ? (
                  <span className="inline-flex items-center gap-1">
                    <Icon path={mdiWall} size={14/24} className="shrink-0" style={{ width: 14, height: 14 }} />
                    {row.event}
                  </span>
                ) : (
                  row.event
                )}
              </td>
              <td className="py-0.5 text-center">{row.value}</td>
              <td className={cn("py-0.5 text-right font-medium", pts > 0 ? "text-emerald-600" : pts < 0 ? "text-red-600" : "")}>
                {ptsDisplay}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
