import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

interface TeamEffect {
  team: string;
  clubId: number;
  yourPoints: number;
  avgPointsAroundYou: number;
  gain: number;
}

interface PLTeamEffectProps {
  teams: TeamEffect[];
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

export function PLTeamEffect({ teams }: PLTeamEffectProps) {
  const { t } = useLanguage();

  // Sort by absolute gain descending
  const sortedTeams = [...teams].sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain));

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">🏟️</span>
        <h3 className="font-display font-bold">{t('plEffect.title')}</h3>
      </div>

      <div className="overflow-x-auto max-h-[400px]">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-4 py-2 font-medium">{t('plEffect.team')}</th>
              <th className="text-center px-3 py-2 font-medium">{t('plEffect.yourPts')}</th>
              <th className="text-center px-3 py-2 font-medium">{t('plEffect.avgAroundYou')}</th>
              <th className="text-center px-3 py-2 font-medium">{t('plEffect.gain')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sortedTeams.map((team, idx) => (
              <tr key={idx} className="hover:bg-muted/20">
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <img 
                      src={getShirtUrl(team.clubId)} 
                      alt={team.team}
                      className="h-5 w-5 object-contain"
                    />
                    <span className="font-medium">{team.team}</span>
                  </div>
                </td>
                <td className="px-3 py-2 text-center">{team.yourPoints}</td>
                <td className="px-3 py-2 text-center text-muted-foreground">{team.avgPointsAroundYou.toFixed(2)}</td>
                <td className={cn(
                  "px-3 py-2 text-center font-bold",
                  team.gain > 0.5 ? "text-emerald-600 dark:text-emerald-400" : 
                  team.gain < -0.5 ? "text-red-600 dark:text-red-400" : "text-muted-foreground"
                )}>
                  {team.gain > 0 ? '+' : ''}{team.gain.toFixed(2)}
                  {team.gain > 0.5 && ' 😃'}
                  {team.gain < -0.5 && ' 😡'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
