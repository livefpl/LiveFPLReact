import { useState, useEffect } from 'react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { FPLDataProvider, useFPLData, useFPLContext } from '@/contexts/FPLDataContext';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { GamesSection } from '@/components/games/GamesSection';
import { EnterIdScreen } from '@/components/onboarding/EnterIdScreen';
import { useLanguage } from '@/contexts/LanguageContext';
import { Loader2 } from 'lucide-react';

const LOGO_BASE = 'https://livefpl.us/figures/new_logos2';

function GamesContent() {
  const { t } = useLanguage();
  const data = useFPLData();
  const { needsOnboarding, isLoading, error, loadManager, managerId, restoreStoredManager, flaskDCT, staticData } = useFPLContext();

  useEffect(() => {
    restoreStoredManager();
  }, [restoreStoredManager]);

  const handleLoadManager = async (id: number) => {
    await loadManager(id, { persist: true });
  };

  if (needsOnboarding) {
    return <EnterIdScreen onSubmit={handleLoadManager} />;
  }

  if (!data && (isLoading || managerId)) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 pt-24 md:pt-16 pb-12 flex items-center justify-center">
          <div className="text-center space-y-4 px-4">
            <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
            <p className="text-muted-foreground text-sm">{t('misc.loading')}</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 pt-24 md:pt-16 pb-12 flex items-center justify-center px-4">
          <div className="text-center space-y-6 max-w-md">
            <p className="text-destructive">{error}</p>
            {managerId && (
              <button
                type="button"
                onClick={() => loadManager(managerId)}
                className="px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 font-medium"
              >
                {t('misc.tryAgain')}
              </button>
            )}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!data?.matches?.length) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 pt-24 md:pt-16 pb-12">
          <div className="container max-w-6xl px-4 py-8">
            <h1 className="text-2xl font-display font-bold mb-4">{t('nav.games')}</h1>
            <p className="text-muted-foreground">{t('misc.noDataEnterId')}</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const gameweek = data.gameweek ?? flaskDCT?.curgw ?? 1;

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 pt-24 md:pt-16 pb-12">
        <div className="container max-w-6xl px-4 sm:px-6">
          <div className="py-6">
            <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">
              {t('nav.games')} – Gameweek {gameweek}
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              {t('section.gamesBonusDefcon')}
            </p>
          </div>
          <GamesSection
            matches={data.matches}
            calcPoints={data.calcPoints}
            dctCalcPoints={flaskDCT?.calcplayerptsd}
            top10k={staticData?.top10k ?? undefined}
            local={staticData?.local ?? undefined}
            elite={staticData?.elite ?? undefined}
            types={staticData?.types}
            teams={staticData?.teams}
            players={staticData?.players}
            flaskDCT={flaskDCT ?? undefined}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default function Games() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <FPLDataProvider>
          <GamesContent />
        </FPLDataProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
