import { TrendingUp, TrendingDown, Target, Users, Award, ArrowUp, ArrowDown } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  icon?: React.ReactNode;
  highlight?: boolean;
}

function StatCard({ label, value, subValue, trend, trendValue, icon, highlight }: StatCardProps) {
  return (
    <div className={cn(
      "stat-card flex flex-col gap-1",
      highlight && "ring-2 ring-primary/20 bg-primary/5"
    )}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{label}</span>
        {icon && <span className="text-muted-foreground">{icon}</span>}
      </div>
      <div className="flex items-baseline gap-2">
        <span className={cn(
          "text-2xl md:text-3xl font-bold font-display tabular-nums",
          highlight && "text-primary"
        )}>
          {value}
        </span>
        {subValue && (
          <span className="text-sm text-muted-foreground">{subValue}</span>
        )}
      </div>
      {trend && trendValue && (
        <div className={cn(
          "flex items-center gap-1 text-xs font-medium",
          trend === 'up' && "text-emerald-500",
          trend === 'down' && "text-red-500",
          trend === 'neutral' && "text-muted-foreground"
        )}>
          {trend === 'up' && <ArrowUp className="h-3 w-3" />}
          {trend === 'down' && <ArrowDown className="h-3 w-3" />}
          {trendValue}
        </div>
      )}
    </div>
  );
}

interface StatsOverviewProps {
  data: {
    livePoints: number;
    liveRank: number;
    previousRank: number;
    average: number;
    top10k: number;
    highest: number;
    captain: { name: string; points: number };
    gameweek: number;
    transferCost: number;
  };
}

export function StatsOverview({ data }: StatsOverviewProps) {
  const { t } = useLanguage();
  
  const rankDiff = data.previousRank - data.liveRank;
  const rankTrend = rankDiff > 0 ? 'up' : rankDiff < 0 ? 'down' : 'neutral';

  const formatRank = (rank: number) => {
    if (rank >= 1000000) return `${(rank / 1000000).toFixed(2)}M`;
    if (rank >= 1000) return `${(rank / 1000).toFixed(0)}K`;
    return rank.toLocaleString();
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
      <StatCard
        label={t('stats.livePoints')}
        value={data.livePoints}
        subValue={data.transferCost > 0 ? `(-${data.transferCost})` : undefined}
        highlight
        icon={<Target className="h-4 w-4" />}
      />
      <StatCard
        label={t('stats.liveRank')}
        value={formatRank(data.liveRank)}
        trend={rankTrend}
        trendValue={rankDiff !== 0 ? `${Math.abs(rankDiff).toLocaleString()} places` : undefined}
        icon={rankTrend === 'up' ? <TrendingUp className="h-4 w-4 text-emerald-500" /> : <TrendingDown className="h-4 w-4 text-red-500" />}
      />
      <StatCard
        label={t('stats.average')}
        value={data.average}
        icon={<Users className="h-4 w-4" />}
      />
      <StatCard
        label={t('stats.top10k')}
        value={data.top10k}
      />
      <StatCard
        label={t('stats.highest')}
        value={data.highest}
        icon={<Award className="h-4 w-4" />}
      />
      <StatCard
        label={t('stats.captain')}
        value={data.captain.points}
        subValue={data.captain.name}
      />
    </div>
  );
}
