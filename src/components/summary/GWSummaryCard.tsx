import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';
import { PlayerDetailsPopover } from '@/components/common/PlayerDetailsPopover';
import { MagnifyButton } from '@/contexts/PlayerMagnifyContext';

interface GWSummaryCardProps {
  gameweek: number;
  points: number;
  transferCost: number;
  rank: number;
  mainStar: { name: string; points: number; clubId: number };
  managerName: string;
  cardType: 'gold' | 'silver' | 'bronze';
  formation: { fwd: number; mid: number; def: number; gk: number };
  safety: number;
  ptsGain: number;
  rankChange: number;
  template: number;
}

const getShirtUrl = (clubId: number) => 
  `https://livefpl.us/figures/new_logos2/${clubId}.png`;

export function GWSummaryCard({
  gameweek,
  points,
  transferCost,
  rank,
  mainStar,
  managerName,
  cardType,
  formation,
  safety,
  ptsGain,
  rankChange,
  template,
}: GWSummaryCardProps) {
  const { t } = useLanguage();

  const cardBg = {
    gold: 'bg-gradient-to-br from-yellow-400 via-amber-500 to-yellow-600',
    silver: 'bg-gradient-to-br from-slate-300 via-slate-400 to-slate-500',
    bronze: 'bg-gradient-to-br from-amber-600 via-orange-700 to-amber-800',
  };

  const cardMessage = {
    gold: 'GW could not have gone better! 🎉',
    silver: 'GW could have gone better, but still not that bad ;)',
    bronze: 'Tough GW, but keep going! 💪',
  };

  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-muted/50 border-b border-border">
        <span className="text-lg">🏆</span>
        <h3 className="font-display font-bold text-sm md:text-base">{t('section.gwSummary')}</h3>
      </div>

      <p className="px-4 py-2 text-xs text-muted-foreground border-b border-border">
        So far you get the TOTW {cardType.charAt(0).toUpperCase() + cardType.slice(1)} card: {cardMessage[cardType]}
      </p>

      <div className="p-4">
        {/* Card */}
        <div className={cn(
          "relative rounded-xl overflow-hidden p-4 text-white shadow-lg max-w-xs mx-auto",
          cardBg[cardType]
        )}>
          {/* GW Header */}
          <div className="text-center mb-2">
            <span className="text-xs opacity-80">GW {gameweek}</span>
          </div>

          {/* Main Star */}
          <div className="relative group inline-block">
            {(() => {
              const mainStarMagnifyContent = () => (
                <div className="scale-[1.7] origin-center">
                  <div className="flex flex-col items-center mb-3">
                    <img
                      src={getShirtUrl(mainStar.clubId)}
                      alt={mainStar.name}
                      crossOrigin="anonymous"
                      className="h-16 w-16 object-contain drop-shadow-lg"
                    />
                    <span className="text-xs mt-1 opacity-80">MAIN STAR</span>
                    <span className="font-bold text-sm">{mainStar.name} [{mainStar.points}]</span>
                  </div>
                </div>
              );
              return (
                <>
                  <PlayerDetailsPopover
                    name={mainStar.name}
                    subtitle={`${mainStar.points} pts`}
                    renderMagnifyContent={mainStarMagnifyContent}
                  >
                    <div className="flex flex-col items-center mb-3 cursor-pointer">
                      <img 
                        src={getShirtUrl(mainStar.clubId)} 
                        alt={mainStar.name}
                        crossOrigin="anonymous"
                        className="h-16 w-16 object-contain drop-shadow-lg"
                      />
                      <span className="text-xs mt-1 opacity-80">MAIN STAR</span>
                      <span className="font-bold text-sm">{mainStar.name} [{mainStar.points}]</span>
                    </div>
                  </PlayerDetailsPopover>
                  <MagnifyButton renderModalContent={mainStarMagnifyContent} />
                </>
              );
            })()}
          </div>

          {/* Points and Rank */}
          <div className="flex justify-around text-center mb-3">
            <div>
              <span className="text-xl font-bold">
                {transferCost > 0 
                  ? `${points}(-${transferCost}) = ${points - transferCost}`
                  : points}
              </span>
            </div>
          </div>
          <div className="text-center">
            <span className="text-lg font-bold">{rank.toLocaleString()}</span>
          </div>

          {/* Manager Name */}
          <div className="text-center mt-2">
            <span className="text-xs font-medium uppercase tracking-wider">{managerName}</span>
          </div>
        </div>

        {/* Stats Grid Below Card */}
        <div className="grid grid-cols-3 gap-2 mt-4 text-center text-xs">
          <div className="p-2 bg-muted/30 rounded-lg">
            <span className="block text-muted-foreground">FWD</span>
            <span className="font-bold">{formation.fwd}</span>
          </div>
          <div className="p-2 bg-muted/30 rounded-lg">
            <span className="block text-muted-foreground">MID</span>
            <span className="font-bold">{formation.mid}</span>
          </div>
          <div className="p-2 bg-muted/30 rounded-lg">
            <span className="block text-muted-foreground">DEF</span>
            <span className="font-bold">{formation.def}</span>
          </div>
          <div className="p-2 bg-muted/30 rounded-lg">
            <span className="block text-muted-foreground">SAFETY</span>
            <span className="font-bold">{safety}</span>
          </div>
          <div className="p-2 bg-muted/30 rounded-lg">
            <span className="block text-muted-foreground">PTS GAIN</span>
            <span className={cn("font-bold", ptsGain >= 0 ? "text-emerald-600" : "text-red-600")}>
              {ptsGain >= 0 ? '+' : ''}{ptsGain}
            </span>
          </div>
          <div className="p-2 bg-muted/30 rounded-lg">
            <span className="block text-muted-foreground">RANK%</span>
            <span className={cn("font-bold", rankChange >= 0 ? "text-emerald-600" : "text-red-600")}>
              {rankChange >= 0 ? '+' : ''}{rankChange.toFixed(2)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
