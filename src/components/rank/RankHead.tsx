import { useLanguage } from '@/contexts/LanguageContext';
import { liveLeagueTableUrl } from '@/lib/league-urls';
import { Edit3, Trophy, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export interface League {
  id: number;
  name: string;
}

interface RankHeadProps {
  teamName: string;
  gameweek: number;
  leagues?: League[];
  managerId?: number | null;
  onChangeId?: () => void;
  onLeagueSelect?: (leagueId: number) => void;
}

export function RankHead({ teamName, gameweek, leagues = [], managerId, onChangeId, onLeagueSelect }: RankHeadProps) {
  const { t } = useLanguage();
  
  return (
    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 dark:bg-card dark:border dark:border-border dark:rounded-lg dark:px-4 dark:py-3 dark:shadow-md">
      <div>
        <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground dark:text-slate-200">
          {teamName}
        </h1>
        <p className="text-muted-foreground dark:text-slate-400 text-sm md:text-base">
          {t('misc.gameweek')} {gameweek}
        </p>
      </div>
      
      <div className="flex items-center gap-2 self-start md:self-auto">
        {/* Leagues Dropdown */}
        {leagues.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5" title={t('nav.leaguesHint')}>
                <Trophy className="h-4 w-4" />
                <span>{t('nav.leagues')}</span>
                <ChevronDown className="h-3 w-3 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 max-h-80 overflow-y-auto bg-popover z-50">
              <div className="px-2 py-1.5 text-[10px] text-muted-foreground border-b border-border mb-1">
                {t('nav.leaguesHint')}
              </div>
              {leagues.map((league) => (
                <DropdownMenuItem
                  key={league.id}
                  asChild
                  className="cursor-pointer"
                >
                  <a href={liveLeagueTableUrl(league.id, managerId)} target="_blank" rel="noopener noreferrer">
                    <span className="truncate">{league.name}</span>
                  </a>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Change ID Button */}
        <Button 
          variant="outline" 
          size="sm" 
          onClick={onChangeId}
        >
          <Edit3 className="h-4 w-4 mr-2" />
          {t('action.changeId')}
        </Button>
      </div>
    </div>
  );
}
