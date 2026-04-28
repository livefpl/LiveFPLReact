import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

interface TeamEvent {
  type: 'goal' | 'assist' | 'clean_sheet' | 'bonus' | 'card' | 'conceded' | 'save' | 'pen_saved' | 'pen_missed' | 'own_goal' | 'minutes';
  count: number;
}

interface TeamEventsProps {
  events: TeamEvent[];
}

const eventConfig: Record<TeamEvent['type'], { icon: string; label: string }> = {
  goal: { icon: '⚽', label: 'Goals' },
  assist: { icon: '🅰', label: 'Assists' },
  clean_sheet: { icon: '🛡', label: 'Clean Sheets' },
  bonus: { icon: '🎁', label: 'Bonus' },
  card: { icon: '🟨', label: 'Cards' },
  conceded: { icon: '😞', label: 'Goals Conceded' },
  save: { icon: '🧤', label: 'Saves' },
  pen_saved: { icon: '🥅', label: 'Penalties Saved' },
  pen_missed: { icon: '❌', label: 'Penalties Missed' },
  own_goal: { icon: '🙈', label: 'Own Goals' },
  minutes: { icon: '⏱', label: 'Minutes Played' },
};

export function TeamEvents({ events }: TeamEventsProps) {
  const { t } = useLanguage();

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">📋</span>
        <h3 className="font-display font-bold">Events in Your Team</h3>
      </div>

      <div className="p-4">
        <p className="text-xs text-muted-foreground mb-3">
          Monitor the count of Goals/Assists/Clean sheets/etc in your team
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {events.map((event) => (
            <div
              key={event.type}
              className={cn(
                "flex items-center gap-2 p-2.5 rounded-lg bg-muted/30",
                event.count > 0 && event.type !== 'conceded' && event.type !== 'card' && event.type !== 'pen_missed' && event.type !== 'own_goal' && "bg-emerald-50 dark:bg-emerald-900/20"
              )}
            >
              <span className="text-lg">{eventConfig[event.type].icon}</span>
              <div className="flex-1">
                <span className="text-xs text-muted-foreground block">{eventConfig[event.type].label}</span>
                <span className="font-bold">{event.count}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
