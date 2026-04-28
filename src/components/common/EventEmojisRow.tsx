import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import type { PlayerEvents } from '@/types/fpl-data';

/** Convert player events to emoji array for display (goals, assists, CS, bonus, etc.) */
export function getEventsSummary(events: PlayerEvents | undefined): string[] {
  if (!events) return [];
  const icons: string[] = [];
  if (events.goals) for (let i = 0; i < events.goals; i++) icons.push('⚽');
  if (events.assists) for (let i = 0; i < events.assists; i++) icons.push('🅰️');
  if (events.cleanSheet) icons.push('🛡️');
  if (events.bonus) {
    const bonusEmojis: Record<number, string> = { 1: '1️⃣', 2: '2️⃣', 3: '3️⃣' };
    icons.push(bonusEmojis[events.bonus] || `${events.bonus}`);
  }
  if (events.defensiveContributions && events.defensiveContributions >= 10) icons.push('🧱');
  if (events.saves && events.saves >= 3) icons.push('🧤');
  if (events.yellowCard) icons.push('🟨');
  if (events.redCard) icons.push('🟥');
  if (events.penSaved) icons.push('🥅');
  if (events.penMissed) icons.push('❌');
  if (events.ownGoal) for (let i = 0; i < events.ownGoal; i++) icons.push('🙈');
  return icons;
}

/** Row of event emojis to show under a player card (e.g. in magnify modal) */
export function EventEmojisRow({ events, className = '' }: { events?: PlayerEvents; className?: string }) {
  const icons = getEventsSummary(events);
  if (icons.length === 0) return null;
  return (
    <div className={`flex flex-wrap justify-center gap-0.5 mt-1.5 text-sm ${className}`}>
      {icons.map((icon, idx) => (
        <span key={idx}>
          {icon === '🧱' ? (
            <Icon path={mdiWall} size={14/24} className="inline-block align-middle shrink-0" style={{ width: 14, height: 14 }} />
          ) : (
            icon
          )}
        </span>
      ))}
    </div>
  );
}
