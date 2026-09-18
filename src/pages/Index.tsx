import { useState, useMemo, useEffect, useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { FPLDataProvider, useFPLData, useFPLContext } from '@/contexts/FPLDataContext';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { RankHead } from '@/components/rank/RankHead';
import { ChangeIdModal } from '@/components/rank/ChangeIdModal';
import { DifferentialsGrid } from '@/components/differentials/DifferentialsGrid';
import { PitchView } from '@/components/team/PitchView';
import { PitchLegend } from '@/components/team/PitchLegend';
import { GamesSection } from '@/components/games/GamesSection';
import { WhatIfSimulator } from '@/components/whatif/WhatIfSimulator';
import { EventsFeed } from '@/components/events/EventsFeed';
import { LiveBattle, LiveBattleHint } from '@/components/events/LiveBattle';
import { ClonesInfo } from '@/components/clones/ClonesInfo';
import { useLanguage } from '@/contexts/LanguageContext';
import { usePlayerMagnify } from '@/contexts/PlayerMagnifyContext';
import { RankDetails } from '@/components/rank/RankDetails';
import { LocalsChipsCaptains } from '@/components/rank/LocalsChipsCaptains';
import { TeamEventsPitch } from '@/components/events/TeamEventsPitch';
import { TeamComparison } from '@/components/comparison/TeamComparison';
import { RankGainsPitch } from '@/components/rank/RankGainsPitch';
import { RankGains } from '@/components/rank/RankGains';
import { ThreatsTeamPitch } from '@/components/threats/ThreatsTeamPitch';
import { TeamRatings } from '@/components/ratings/TeamRatings';
import { YourTransfers } from '@/components/transfers/YourTransfers';
import { PopularTransfers } from '@/components/transfers/PopularTransfers';
import { MainThreats } from '@/components/threats/MainThreats';
import { LiveTotals } from '@/components/rank/LiveTotals';
import { PLTeamEffect } from '@/components/teams/PLTeamEffect';
import { GreenArrowStatus } from '@/components/rank/GreenArrowStatus';
import { RankChart } from '@/components/rank/RankChart';
import { StickyTabs } from '@/components/navigation/StickyTabs';
import { StoryDivider } from '@/components/navigation/StoryDivider';
import { EnterIdScreen } from '@/components/onboarding/EnterIdScreen';
import { RankToggleProvider } from '@/contexts/RankToggleContext';
import { EOPreferenceProvider } from '@/contexts/EOPreferenceContext';

import { useManagerName } from '@/hooks/useManagerName';
import Icon from '@mdi/react';
import { mdiWall } from '@mdi/js';
import { Loader2 } from 'lucide-react';
import { cn, isAmbiguousEventTitle } from '@/lib/utils';
import { statusColors } from '@/components/common/PlayerShirtWithPoints';
import { RankInlineAd, RankLeaderboardAd } from '@/components/ads/RankAds';
import { isFreestarAds } from '@/lib/ad-network';

const getShirtUrl = (clubId: number) =>
  clubId ? `https://livefpl.us/figures/new_logos2/${clubId}.png` : '';


function MainContent() {
  const { t } = useLanguage();
  const { id: urlId } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get('id')?.trim() ?? '';
  const data = useFPLData();
  const { managerId, loadManager, restoreStoredManager, needsOnboarding, isLoading, error, isUpdating, awaitingGw1Id, storedManagerIdHint, rawDCT, flaskDCT, staticData } = useFPLContext();
  const [changeIdOpen, setChangeIdOpen] = useState(false);
  const [changeIdFocus, setChangeIdFocus] = useState<'id' | 'name'>('id');
  const [loadTimedOut, setLoadTimedOut] = useState(false);

  // If loading stalls >30s, stop waiting and offer Change ID (do not clear stored ID)
  useEffect(() => {
    if (data || error || !isLoading) {
      setLoadTimedOut(false);
      return;
    }
    const id = window.setTimeout(() => setLoadTimedOut(true), 30_000);
    return () => window.clearTimeout(id);
  }, [data, error, isLoading]);

  // Load FPL ID from ?id= (preferred), /:id path, or restore from storage
  useEffect(() => {
    const fromQuery =
      queryId && /^\d+$/.test(queryId) ? parseInt(queryId, 10) : NaN;
    const fromPath =
      urlId && /^\d+$/.test(urlId) ? parseInt(urlId, 10) : NaN;
    const id =
      Number.isFinite(fromQuery) && fromQuery > 0
        ? fromQuery
        : Number.isFinite(fromPath) && fromPath > 0
          ? fromPath
          : null;

    if (id != null) {
      // URL id: don't overwrite stored ID; ignore rejection (EnterIdScreen on failure)
      void loadManager(id, { persist: false }).catch(() => {});
    } else {
      void restoreStoredManager(); // No id in URL: load from storage / onboarding
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only run when URL search or path changes
  }, [urlId, queryId]);

  // In-app ID entry: persist to localStorage, keep URL as is (no navigate)
  const handleLoadManager = useCallback(async (id: number) => {
    await loadManager(id, { persist: true });
  }, [loadManager]);

  // Get DCT values from real data only
  const dctName = flaskDCT?.name || data?.teamName || '';
  const dctGameweek = flaskDCT?.curgw || data?.gameweek || 1;

  const { setGameweek: setMagnifyGameweek } = usePlayerMagnify();
  useEffect(() => {
    setMagnifyGameweek(dctGameweek);
  }, [dctGameweek, setMagnifyGameweek]);
  
  // Leagues from dct["options"] - format: [[id, name], ...]
  const leagues = useMemo(() => {
    if (!flaskDCT?.options) return [];
    return flaskDCT.options.map(([id, name]) => ({ id, name }));
  }, [flaskDCT?.options]);

  // Manager name with local override support
  const { displayName, setCustomName, originalName } = useManagerName(managerId, dctName);

  // Show onboarding if no manager ID or GW1 re-entry
  if (needsOnboarding || awaitingGw1Id) {
    const banner = awaitingGw1Id
      ? t('onboarding.gw1Confirm')
      : null;
    return (
      <EnterIdScreen
        onSubmit={handleLoadManager}
        initialId={storedManagerIdHint}
        banner={banner}
      />
    );
  }

  // Post-deadline rebuild: version.updating=1 or incomplete DCT {}
  if (isUpdating && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background pt-[5.25rem] md:pt-20">
        <div className="text-center space-y-4 px-4 max-w-md">
          <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
          <h2 className="text-xl font-bold text-foreground">{t('misc.updating')}</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">{t('misc.updatingSub')}</p>
          {managerId && (
            <button
              onClick={() => loadManager(managerId)}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 font-medium transition-colors"
            >
              {t('misc.tryAgain')}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Show error state (before loading trap)
  if (error && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background pt-[5.25rem] md:pt-20 pb-8 px-4">
        <div className="text-center space-y-6 max-w-md">
          <div className="text-4xl">😢</div>
          <h2 className="text-xl font-bold text-foreground">{t('misc.failedToLoad')}</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">{error}</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            {managerId && (
              <button
                onClick={() => void loadManager(managerId).catch(() => {})}
                className="px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 font-medium transition-colors"
              >
                {t('misc.tryAgain')}
              </button>
            )}
            <button
              onClick={() => { setChangeIdFocus('id'); setChangeIdOpen(true); }}
              className="px-6 py-3 border border-border rounded-lg hover:bg-muted font-medium transition-colors"
            >
              {t('action.changeId')}
            </button>
          </div>
          <ChangeIdModal
            open={changeIdOpen}
            onOpenChange={setChangeIdOpen}
            onSubmit={handleLoadManager}
            currentId={managerId ?? storedManagerIdHint}
            initialFocus="id"
          />
        </div>
      </div>
    );
  }

  // Show loading state while fetching — after 30s offer Change ID
  if (!data && (isLoading || managerId)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background pt-[5.25rem] md:pt-20">
        <div className="text-center space-y-4 px-4 max-w-md">
          {!loadTimedOut && <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />}
          <p className="text-muted-foreground text-sm">
            {loadTimedOut ? t('misc.loadTimedOut') : t('misc.loading')}
          </p>
          {!loadTimedOut && (
            <p className="text-muted-foreground/70 text-xs">{t('misc.mayTakeMoment')}</p>
          )}
          {loadTimedOut && (
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              {managerId && (
                <button
                  onClick={() => {
                    setLoadTimedOut(false);
                    void loadManager(managerId).catch(() => {});
                  }}
                  className="px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 font-medium transition-colors"
                >
                  {t('misc.tryAgain')}
                </button>
              )}
              <button
                onClick={() => { setChangeIdFocus('id'); setChangeIdOpen(true); }}
                className="px-6 py-3 border border-border rounded-lg hover:bg-muted font-medium transition-colors"
              >
                {t('action.changeId')}
              </button>
            </div>
          )}
          <ChangeIdModal
            open={changeIdOpen}
            onOpenChange={setChangeIdOpen}
            onSubmit={handleLoadManager}
            currentId={managerId ?? storedManagerIdHint}
            initialFocus="id"
          />
        </div>
      </div>
    );
  }

  // No data available
  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background pt-[5.25rem] md:pt-20">
        <div className="text-center space-y-4 px-4">
          <p className="text-muted-foreground text-sm">{t('misc.noDataEnterId')}</p>
        </div>
      </div>
    );
  }

  // Destructure for cleaner access (all from real API data)
  const {
    greenArrowStatus,
    captainStatus,
    playStatus,
    players,
    differentials,
    threats,
    matches,
    events,
    games,
    rankDetails,
    teamEventsPitch,
    teamComparison,
    rankGainsPitch,
    threatsTeam,
    teamRatings,
    yourTransfers,
    popularTransfers,
    mainThreats,
    liveTotals,
    plTeamEffect,
    clonesInfo,
    unifiedThreats,
    calcPoints,
    calcPointsPreGame,
  } = data;

  const gameweekInfo = {
    number: dctGameweek,
    points: rankDetails.points,
    transferCost: rankDetails.transferCost,
    rank: rankDetails.rankPostSubs,
    previousRank: rankDetails.oldRank,
  };
  
  return (
    <main className={cn('flex-1 bg-background pt-[5.25rem] md:pt-20', isFreestarAds() ? 'pb-24' : 'pb-12')}>
      {/* Sticky Navigation Tabs */}
      <StickyTabs />
      
      <div className="container max-w-6xl py-6 space-y-6 md:space-y-8 px-4 sm:px-6">

        {/* Rank Head - Always at top */}
        <RankHead 
          teamName={displayName} 
          gameweek={dctGameweek}
          leagues={leagues}
          managerId={managerId}
          onChangeId={() => { setChangeIdFocus('id'); setChangeIdOpen(true); }}
        />
        <RankLeaderboardAd />

        {/* Change ID Modal */}
        <ChangeIdModal
          open={changeIdOpen}
          onOpenChange={setChangeIdOpen}
          onSubmit={handleLoadManager}
          onNameChange={setCustomName}
          currentId={managerId}
          currentName={displayName}
          originalName={originalName}
          initialFocus={changeIdFocus}
        />

        {/* ===== CHAPTER 1: THE BOTTOM LINE ===== */}
        <div id="my-team" className="scroll-mt-28">
          <StoryDivider 
            number={1} 
            title={t('chapter.bottomLine')} 
            subtitle={t('chapter.bottomLineSub')}
          />
          
          <div className="space-y-4">
            {/* Green Arrow Status */}
            <section className="animate-fade-in" style={{ animationDelay: '100ms' }}>
              <GreenArrowStatus 
                {...greenArrowStatus} 
                transferCost={rankDetails.transferCost}
                rankPreSubs={rankDetails.rankPreSubs}
                gameweek={dctGameweek}
              />
            </section>

            {/* Captain & Status Summary */}
            <section className="space-y-2 animate-fade-in" style={{ animationDelay: '150ms' }}>
              {(() => {
                const safeCap = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
                const capOverall = safeCap(captainStatus.vsOverall);
                const maxCap = Math.max(safeCap(captainStatus.points), safeCap(captainStatus.vsTop10k), safeCap(captainStatus.vsElite), capOverall);
                const inPlayAllZero = playStatus.inPlay === 0 && playStatus.inPlayTop10k === 0 && (playStatus.inPlayElite == null || playStatus.inPlayElite === 0) && (playStatus.inPlayOverall == null || playStatus.inPlayOverall === 0);
                const toPlayAllZero = playStatus.toPlay === 0 && playStatus.toPlayTop10k === 0 && (playStatus.toPlayElite == null || playStatus.toPlayElite === 0) && (playStatus.toPlayOverall == null || playStatus.toPlayOverall === 0);
                // Top 2 "to play" players by differential importance (myMul - EO), like captain box shirts
                const benchIds = new Set((players.bench || []).map((p) => p.id));
                const xiList = [
                  ...(players.goalkeepers?.length ? players.goalkeepers : [players.goalkeeper]),
                  ...(players.defenders || []),
                  ...(players.midfielders || []),
                  ...(players.forwards || []),
                ];
                const allSquad = [...xiList, ...(players.bench || [])];
                const importanceForPlayer = (p: (typeof allSquad)[number]) => {
                  const myMul = p.isCaptain ? (data.activeChip === '3xc' ? 3 : 2) : benchIds.has(p.id) ? 0 : 1;
                  const eo = ((p.ownership?.top10k ?? 0) / 100);
                  return myMul - eo;
                };
                const toPlayWithImportance = allSquad
                  .filter((p) => p.status === 'to-play')
                  .map((p) => ({ player: p, importance: importanceForPlayer(p) }))
                  .sort((a, b) => b.importance - a.importance)
                  .slice(0, 3);
                const inPlayWithImportance = allSquad
                  .filter((p) => p.status === 'playing')
                  .map((p) => ({ player: p, importance: importanceForPlayer(p) }))
                  .sort((a, b) => b.importance - a.importance)
                  .slice(0, 3);
                const ComparisonBars = ({ values, labels, formatValue = (n: number) => String(n) }: { values: number[]; labels: string[]; formatValue?: (n: number) => string }) => {
                  const nums = values.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0));
                  const max = Math.max(...nums, 0);
                  if (!(max > 0)) return null;
                  const barColors = ['bg-primary', 'bg-slate-500 dark:bg-slate-400', 'bg-amber-600/80 dark:bg-amber-500/70', 'bg-violet-500/80 dark:bg-violet-400/70'];
                  return (
                    <div className="flex flex-col gap-1 mt-1.5" title={labels.map((l, i) => `${l}: ${nums[i]}`).join(' · ')}>
                      {nums.map((v, i) => (
                        <div key={i} className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] text-muted-foreground shrink-0 w-10 truncate">{labels[i]}</span>
                          <div className="flex-1 min-w-0 h-1.5 bg-muted rounded-full overflow-hidden">
                            <div className={cn('h-full rounded-full transition-all', barColors[i])} style={{ width: `${(v / max) * 100}%` }} />
                          </div>
                          <span className="flex-shrink-0 w-8 h-6 flex items-center justify-center rounded-md bg-muted border border-border text-[10px] font-medium tabular-nums text-foreground">
                            {formatValue(v)}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                };
                return (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
                <div className="stat-card">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider">{t('stats.captain')}</span>
                  <div className="mt-1.5 flex flex-col items-center gap-1">
                    {captainStatus.clubId != null && captainStatus.clubId > 0 && (
                      <img
                        src={getShirtUrl(captainStatus.clubId)}
                        alt=""
                        className="h-10 w-10 sm:h-12 sm:w-12 object-contain drop-shadow-sm"
                      />
                    )}
                    <p className="text-xs font-medium text-foreground truncate w-full text-center" title={captainStatus.name}>{captainStatus.name}</p>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold tabular-nums',
                        statusColors[captainStatus.status as keyof typeof statusColors] ?? statusColors.played
                      )}
                    >
                      {captainStatus.points} {t('stats.pointsLabel')}
                    </span>
                    <span className="text-[10px] text-muted-foreground" title={t(`status.${captainStatus.status === 'to-play' ? 'toPlay' : captainStatus.status === 'not-playing' ? 'notPlaying' : captainStatus.status}`)}>
                      {t(`status.${captainStatus.status === 'to-play' ? 'toPlay' : captainStatus.status === 'not-playing' ? 'notPlaying' : captainStatus.status}`)}
                    </span>
                  </div>
                  {maxCap > 0 && (
                    <ComparisonBars
                      values={[safeCap(captainStatus.points), safeCap(captainStatus.vsTop10k), safeCap(captainStatus.vsElite), safeCap(captainStatus.vsOverall)]}
                      labels={[t('games.you'), t('stats.top10k'), t('misc.elite'), t('misc.overall')]}
                      formatValue={(n) => (Number.isFinite(n) ? (Number.isInteger(n) ? String(n) : n.toFixed(1)) : '0')}
                    />
                  )}
                </div>
                <div className="stat-card">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider">⏰ {t('section.toPlay')}</span>
                  {toPlayWithImportance.length > 0 && (
                    <div className="mt-1.5 flex flex-col gap-1.5">
                      <div className="flex items-stretch gap-2">
                        {toPlayWithImportance.map(({ player }) => (
                          <div key={player.id} className="flex-1 min-w-0 flex flex-col items-center gap-0.5">
                            {player.clubId != null && player.clubId > 0 && (
                              <img
                                src={getShirtUrl(player.clubId)}
                                alt=""
                                className="h-10 w-10 sm:h-12 sm:w-12 object-contain drop-shadow-sm"
                              />
                            )}
                            <p className="text-xs font-medium text-foreground truncate w-full text-center" title={player.name}>{player.name}</p>
                            {player.impact?.relativeEO != null && (
                              <span className={cn(
                                'text-[10px] font-medium tabular-nums',
                                player.impact.relativeEO >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                              )}>
                                {player.impact.relativeEO >= 0 ? '+' : ''}{player.impact.relativeEO.toFixed(0)}%
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <p className="mt-1 text-lg font-bold tabular-nums">{playStatus.toPlay} {t('misc.players')}</p>
                  {!toPlayAllZero && (
                    <ComparisonBars
                      values={[playStatus.toPlay, playStatus.toPlayTop10k, playStatus.toPlayElite ?? 0, playStatus.toPlayOverall ?? 0]}
                      labels={[t('games.you'), t('stats.top10k'), t('misc.elite'), t('misc.overall')]}
                    />
                  )}
                </div>
                <div className="stat-card">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider">⚽ {t('section.inPlay')}</span>
                  {inPlayWithImportance.length > 0 && (
                    <div className="mt-1.5 flex flex-col gap-1.5">
                      <div className="flex items-stretch gap-2">
                        {inPlayWithImportance.map(({ player }) => (
                          <div key={player.id} className="flex-1 min-w-0 flex flex-col items-center gap-0.5">
                            {player.clubId != null && player.clubId > 0 && (
                              <img
                                src={getShirtUrl(player.clubId)}
                                alt=""
                                className="h-10 w-10 sm:h-12 sm:w-12 object-contain drop-shadow-sm"
                              />
                            )}
                            <p className="text-xs font-medium text-foreground truncate w-full text-center" title={player.name}>{player.name}</p>
                            {player.impact?.relativeEO != null && (
                              <span className={cn(
                                'text-[10px] font-medium tabular-nums',
                                player.impact.relativeEO >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                              )}>
                                {player.impact.relativeEO >= 0 ? '+' : ''}{player.impact.relativeEO.toFixed(0)}%
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <p className="mt-1 text-lg font-bold tabular-nums">{playStatus.inPlay} {t('misc.players')}</p>
                  {!inPlayAllZero && (
                    <ComparisonBars
                      values={[playStatus.inPlay, playStatus.inPlayTop10k, playStatus.inPlayElite ?? 0, playStatus.inPlayOverall ?? 0]}
                      labels={[t('games.you'), t('stats.top10k'), t('misc.elite'), t('misc.overall')]}
                    />
                  )}
                </div>
                <div className="stat-card">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider">🎯 {t('misc.templateRating')}</span>
                  <p className="mt-1 text-lg font-bold tabular-nums">{playStatus.templateMatch}%</p>
                  <p className="text-xs text-muted-foreground">{t('misc.matchWithTop10k')} · {playStatus.templateRating}</p>
                </div>
              </div>
                );
              })()}
              {matches.some(m => m.status === 'live') && (
                <div className="space-y-1.5">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{t('section.liveBattleHintTitle')}</h3>
                    <p className="text-xs text-muted-foreground">{t('section.liveBattleHintSub')}</p>
                  </div>
                  <LiveBattleHint events={events} matches={matches} players={players} games={games} threatsTeam={threatsTeam} unifiedThreats={unifiedThreats} calcPoints={calcPoints} calcPointsPreGame={calcPointsPreGame} dctCalcPoints={flaskDCT?.calcplayerptsd} />
                </div>
              )}
            </section>
          </div>
        </div>

        {/* ===== CHAPTER 2: WHY THIS HAPPENED ===== */}
        <StoryDivider 
          number={2} 
          title={t('chapter.whyThisHappened')} 
          subtitle={t('chapter.whyThisHappenedSub')}
        />
        
        <div className="space-y-6">
          {/* Differentials & Threats - Side by side */}
          <section className="grid md:grid-cols-2 gap-4 md:gap-6 animate-fade-in" style={{ animationDelay: '125ms' }}>
            {data.ownershipReady === false ? (
              <div className="md:col-span-2 rounded-xl border border-border bg-card p-6 text-center space-y-2">
                <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                <p className="text-sm text-muted-foreground">{t('misc.ownershipUpdating')}</p>
              </div>
            ) : (
              <>
            <div className="space-y-2">
              <DifferentialsGrid 
                title={t('section.differentials')}
                icon="🎲"
                players={differentials}
                type="differential"
                explanation={t('diff.explanation')}
                teamPlayers={teamEventsPitch}
              />
              <button 
                onClick={() => {
                  const el = document.getElementById('gains');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                {t('diff.seeAllGains')}
              </button>
            </div>
            <div className="space-y-2">
              <DifferentialsGrid 
                title={t('section.threats')}
                icon="⚠️"
                threats={unifiedThreats}
                type="threat"
                explanation="Players you don't own (or own less of) that hurt your rank when they score!"
              />
              <button 
                onClick={() => {
                  const el = document.getElementById('threats-table');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                ⚠️ See all threats →
              </button>
            </div>
              </>
            )}
          </section>

          {/* Top 5 events affecting rank */}
          {events.length > 0 && (() => {
            const getGameName = (ev: typeof events[0]) => {
              const g = games.find((x: { id: string }) => x.id === ev.gameId);
              if (g?.name) return g.name;
              const parts = ev.subtitle?.split(' · ') || [];
              const vsPart = parts.find((p: string) => p.includes(' vs '));
              if (vsPart?.trim()) return vsPart.trim();
              const hyphenPart = parts.find((p: string) => {
                const seg = p.trim();
                if (!seg.includes('-')) return false;
                const [a, b] = seg.split('-').map((s: string) => s.trim());
                return a && b && /[a-zA-Z]/.test(a) && /[a-zA-Z]/.test(b);
              });
              return hyphenPart?.trim() || (ev.gameId ? `Game ${ev.gameId}` : '');
            };
            return (
              <section className="animate-fade-in font-sans" style={{ animationDelay: '150ms' }}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{t('events.topEventsAffecting')}</p>
                  <a
                    href="#events-feed"
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById('events-feed')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="text-xs text-primary hover:underline font-medium"
                  >
                    {t('events.seeAllLive')}
                  </a>
                </div>
                <div className="flex flex-col gap-1.5">
                  {[...events]
                    .filter((ev) => !isAmbiguousEventTitle(ev.title))
                    .sort((a, b) => Math.abs(b.rankImpact) - Math.abs(a.rankImpact))
                    .slice(0, 5)
                    .map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border/50 text-sm font-sans"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {ev.title.includes(' CS added') && '🛡️'}
                            {!ev.title.includes(' CS added') && ev.type === 'goal' && '⚽'}
                            {!ev.title.includes(' CS added') && (ev.type === 'defcon' || /^[🧱▣]/.test((ev.title ?? '').trim()) || (ev.title ?? '').toLowerCase().includes('defcon')) && (
                              <Icon path={mdiWall} size={14/24} className="inline-block align-middle shrink-0" style={{ width: 14, height: 14 }} />
                            )}
                            {!ev.title.includes(' CS added') && ev.type === 'assist' && !(ev.title ?? '').toLowerCase().includes('defcon') && !/^[🧱▣]/.test((ev.title ?? '').trim()) && '🅰️'}
                            {!ev.title.includes(' CS added') && ev.type === 'save' && '🧤'}
                            {!ev.title.includes(' CS added') && ev.type === 'bonus' && '⭐'}
                            {!ev.title.includes(' CS added') && !['goal', 'assist', 'save', 'bonus', 'defcon'].includes(ev.type) && !(ev.title ?? '').toLowerCase().includes('defcon') && !/^[🧱▣]/.test((ev.title ?? '').trim()) && '•'}
                            {' '}
                            {(ev.type === 'defcon' || (ev.title ?? '').toLowerCase().includes('defcon') || /^[🧱▣]/.test((ev.title ?? '').trim())) ? ev.title.replace(/^🧱\s*/, '').replace(/^▣\s*/, '').trim() : ev.title}
                          </span>
                          {getGameName(ev) && (
                            <span className="block text-xs text-muted-foreground truncate mt-0.5">{getGameName(ev)}</span>
                          )}
                        </div>
                        <span
                          className={ev.rankImpact > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums flex-shrink-0' : ev.rankImpact < 0 ? 'text-red-600 dark:text-red-400 font-semibold tabular-nums flex-shrink-0' : 'text-muted-foreground tabular-nums flex-shrink-0'}
                        >
                          {ev.rankImpact > 0 ? '+' : ''}{ev.rankImpact.toLocaleString()}
                          {ev.rankImpact !== 0 && (
                            <img
                              src={`https://livefpl.us/figures/${ev.rankImpact > 0 ? 'up' : 'down'}.png`}
                              alt=""
                              className="inline h-2.5 w-2.5 ml-0.5"
                            />
                          )}
                        </span>
                      </div>
                    ))}
                </div>
              </section>
            );
          })()}
        </div>

        <RankInlineAd playwireSlot={1} />

        {/* ===== CHAPTER 3: YOUR SQUAD ===== */}
        <div id="squad" className="scroll-mt-28">
        <StoryDivider
          number={3}
          title={t('chapter.yourSquad')}
          subtitle={t('chapter.yourSquadSub')}
        />

        <div className="space-y-6">
          {/* Legend full-width on desktop; pitch + rank side by side */}
          <section className="animate-fade-in" style={{ animationDelay: '200ms' }}>
            <div className="mb-4 lg:mb-6">
              <PitchLegend />
            </div>
            <div className="grid lg:grid-cols-2 gap-4 md:gap-6 lg:gap-6 items-start">
              <PitchView 
              {...players}
               grossPoints={rankDetails.points}
               transferCost={rankDetails.transferCost}
               onEditName={() => { setChangeIdFocus('name'); setChangeIdOpen(true); }}
               rankPostSubs={rankDetails.rankPostSubs}
               rankPreSubs={rankDetails.rankPreSubs}
               oldRank={rankDetails.oldRank}
               activeChip={data.activeChip}
               gameweekInfo={{ number: dctGameweek }}
               managerName={displayName}
               averages={{ top10k: rankDetails.top10kAvg, elite: rankDetails.eliteAvg, overall: rankDetails.overallAvg, safety: rankDetails.safety }}
            />
              <RankDetails {...rankDetails} />
            </div>
          </section>
        </div>
        </div>

        {/* Captains & Chips by Rank Tier - below squad, above app banner */}
        <section id="chips" className="scroll-mt-28 animate-fade-in" style={{ animationDelay: '250ms' }}>
          <LocalsChipsCaptains
            gw={dctGameweek}
            userRank={rankDetails.rankPostSubs > 0 ? rankDetails.rankPostSubs : undefined}
            players={staticData?.players ?? {}}
            teams={staticData?.teams ?? {}}
            teamPlayers={teamEventsPitch}
            unifiedThreats={unifiedThreats}
          />
        </section>

        <RankInlineAd playwireSlot={2} />

        {/* ===== CHAPTER 4: LIVE ACTION ===== */}
        <div id="live-action" className="scroll-mt-28">
          <StoryDivider 
            number={4} 
            title={t('chapter.liveAction')} 
            subtitle={t('chapter.liveActionSub')}
          />
          
          <div className="space-y-6">
            {/* Live Battle - Gains vs Losses from players in live matches */}
            {matches.some(m => m.status === 'live') && (
              <section className="animate-fade-in" style={{ animationDelay: '290ms' }}>
                <LiveBattle events={events} matches={matches} players={players} games={games} threatsTeam={threatsTeam} unifiedThreats={unifiedThreats} calcPoints={calcPoints} calcPointsPreGame={calcPointsPreGame} dctCalcPoints={flaskDCT?.calcplayerptsd} />
              </section>
            )}

            {/* Games + Events Feed */}
            <section className="grid lg:grid-cols-2 gap-4 md:gap-6 animate-fade-in" style={{ animationDelay: '300ms' }}>
              <GamesSection
                variant="rank"
                matches={matches}
                calcPoints={calcPoints}
                dctCalcPoints={flaskDCT?.calcplayerptsd}
                top10k={staticData?.top10k}
                local={staticData?.local}
                elite={staticData?.elite}
                types={staticData?.types}
                teams={staticData?.teams}
                players={staticData?.players}
                flaskDCT={flaskDCT}
                scaledOnePt={rankDetails.scaledOnePt}
              />
              <div id="events-feed" className="scroll-mt-28 min-w-0">
                <EventsFeed events={events} games={games} />
              </div>
            </section>

            {/* Rank vs Time Chart - below feed */}
            {rankDetails.oldRank > 0 && (
              <section className="animate-fade-in" style={{ animationDelay: '280ms' }}>
                <div className="bg-card rounded-xl border border-border overflow-hidden">
                  <div className="px-4 py-3 bg-muted/50 border-b border-border">
                    <h3 className="font-display font-bold text-sm md:text-base">{t('chart.rankVsTime')}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t('chart.trajectoryDesc')}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t('chart.dashedLineMeaning')}
                    </p>
                  </div>
                  <div className="py-4 px-0 w-full min-w-0">
                    <RankChart
                      events={events}
                      games={games}
                      oldRank={rankDetails.oldRank}
                      rankPostSubs={rankDetails.rankPostSubs}
                      transferCost={rankDetails.transferCost}
                      onePt={rankDetails.scaledOnePt}
                    />
                  </div>
                </div>
              </section>
            )}

            {/* Real and scenario Events - What-If + Events in Your Team */}
            <div id="whatif" className="scroll-mt-28">
              <StoryDivider 
                title={t('chapter.realAndScenarioEvents')} 
                subtitle={t('chapter.realAndScenarioEventsSub')}
              />
              <div className="space-y-6">
                <section className="animate-fade-in" style={{ animationDelay: '310ms' }}>
                  <WhatIfSimulator />
                </section>
                <section className="animate-fade-in" style={{ animationDelay: '330ms' }}>
                  <TeamEventsPitch 
                    {...teamEventsPitch} 
                    gameweekInfo={{ number: dctGameweek, points: rankDetails.points, rank: rankDetails.rankPostSubs, previousRank: rankDetails.oldRank, transferCost: rankDetails.transferCost }} 
                  />
                </section>
              </div>
            </div>
          </div>
        </div>

        <RankInlineAd playwireSlot={3} />

        {/* ===== CHAPTER 5: THE GAINS ===== */}
        <div id="gains" className="scroll-mt-28">
          <StoryDivider 
            number={5} 
            title={t('chapter.playerContributions')} 
            subtitle={t('chapter.playerContributionsSub')}
          />
          
          <div className="space-y-6">
            {/* Rank Gains Pitch + List - side by side on desktop */}
            <section className="grid lg:grid-cols-2 gap-4 md:gap-6 animate-fade-in" style={{ animationDelay: '400ms' }}>
              <RankGainsPitch 
                {...rankGainsPitch} 
                gameweekInfo={{ number: dctGameweek, points: rankDetails.points, rank: rankDetails.rankPostSubs, previousRank: rankDetails.oldRank }} 
              />
              <div className="min-w-0">
                <RankGains 
                  players={[
                    ...(rankGainsPitch.goalkeepers?.length ? rankGainsPitch.goalkeepers.filter(p => p.name) : (rankGainsPitch.goalkeeper?.name ? [rankGainsPitch.goalkeeper] : [])),
                    ...rankGainsPitch.defenders.filter(p => p.name),
                    ...rankGainsPitch.midfielders.filter(p => p.name),
                    ...rankGainsPitch.forwards.filter(p => p.name),
                  ]} 
                />
              </div>
            </section>
          </div>
        </div>

        <RankInlineAd playwireSlot={4} />

        {/* ===== CHAPTER 6: THE THREATS ===== */}
        <div id="differentials" className="scroll-mt-28">
          <StoryDivider 
            number={6} 
            title={t('chapter.threats')} 
            subtitle={t('chapter.threatsSub')}
          />
          
          <div className="space-y-6">
            {/* Team of Threats + Main Threats Table - Side by side on desktop */}
            <section className="grid lg:grid-cols-2 gap-4 md:gap-6 animate-fade-in min-w-0" style={{ animationDelay: '550ms' }}>
              {data.ownershipReady === false ? (
                <div className="lg:col-span-2 rounded-xl border border-border bg-card p-6 text-center space-y-2">
                  <Loader2 className="h-6 w-6 animate-spin text-primary mx-auto" />
                  <p className="text-sm text-muted-foreground">{t('misc.ownershipUpdating')}</p>
                </div>
              ) : (
                <>
              <div className="min-w-0">
                <ThreatsTeamPitch threats={unifiedThreats} />
              </div>
              <div id="threats-table" className="scroll-mt-28 min-w-0">
                <MainThreats threats={unifiedThreats} />
              </div>
                </>
              )}
            </section>
          </div>
        </div>

        {/* ===== CHAPTER 7: TRANSFERS ===== */}
        <div id="transfers" className="scroll-mt-28">
          <StoryDivider 
            number={7} 
            title={t('chapter.transferDecisions')} 
            subtitle={t('chapter.transferDecisionsSub')}
          />
          
          <div className="space-y-6">
            {/* Your Transfers + Popular Transfers */}
            <section className="grid lg:grid-cols-2 gap-4 md:gap-6 animate-fade-in" style={{ animationDelay: '750ms' }}>
              <YourTransfers {...yourTransfers} />
              <PopularTransfers transfers={popularTransfers} />
            </section>
          </div>
        </div>

        {/* ===== CHAPTER 8: COMPARISONS ===== */}
        <div id="comparisons" className="scroll-mt-28">
          <StoryDivider 
            number={8} 
            title={t('nav.comparisons')} 
            subtitle={t('chapter.comparisonsSub')}
          />
          
          <div className="space-y-6">
            {/* Your Team vs Top 10k, Overall and Legendary - first */}
            <section className="animate-fade-in" style={{ animationDelay: '850ms' }}>
              <TeamComparison data={teamComparison} />
            </section>

            {/* Live Totals Needed for Ranks - second */}
            <section className="animate-fade-in" style={{ animationDelay: '875ms' }}>
              <LiveTotals totals={liveTotals} yourPoints={rankDetails.totalPoints} />
            </section>

            {/* Team Ratings - how your squad rates vs benchmarks */}
            <section className="animate-fade-in" style={{ animationDelay: '900ms' }}>
              <TeamRatings {...teamRatings} />
            </section>

            {/* Clones - who shares your team */}
            <section className="animate-fade-in" style={{ animationDelay: '925ms' }}>
              <ClonesInfo {...clonesInfo} />
            </section>

            {/* PL Team Effect on Your Rank vs Top 10k */}
            <section className="animate-fade-in" style={{ animationDelay: '950ms' }}>
              <PLTeamEffect teams={plTeamEffect} />
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

/** Renders Footer only when we have data (not while loading), so the footer doesn’t show during the loading spinner. */
function ContentWithFooter() {
  const { data, isLoading, managerId } = useFPLContext();
  const showFooter = !!data || !managerId || !isLoading;
  return (
    <>
      <MainContent />
      {showFooter && <Footer />}
    </>
  );
}

const Index = () => {
  return (
    <ThemeProvider>
      <FPLDataProvider>
        <EOPreferenceProvider>
          <RankToggleProvider>
            <div className="min-h-screen flex flex-col">
              <Header />
              <ContentWithFooter />
            </div>
          </RankToggleProvider>
        </EOPreferenceProvider>
      </FPLDataProvider>
    </ThemeProvider>
  );
};

export default Index;
