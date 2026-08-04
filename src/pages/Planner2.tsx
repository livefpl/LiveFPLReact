import { useCallback, useEffect, useState } from 'react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { LanguageProvider, useLanguage } from '@/contexts/LanguageContext';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { EnterIdScreen } from '@/components/onboarding/EnterIdScreen';
import { useIsPremium } from '@/hooks/useIsPremium';
import { usePlanner } from '@/hooks/usePlanner';
import { PlannerBoard } from '@/components/planner/PlannerBoard';
import { getStoredManagerId, setStoredManagerId } from '@/services/prices-my-team';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

function PlannerContent() {
  const { t } = useLanguage();
  const isPremium = useIsPremium();
  const [managerId, setManagerId] = useState<number | null>(() => getStoredManagerId());
  const planner = usePlanner(managerId, isPremium);

  useEffect(() => {
    const stored = getStoredManagerId();
    if (stored && stored !== managerId) setManagerId(stored);
  }, [managerId]);

  const handleLoadManager = useCallback(async (id: number) => {
    setStoredManagerId(id);
    setManagerId(id);
  }, []);

  if (managerId == null) {
    return <EnterIdScreen onSubmit={handleLoadManager} />;
  }

  if (planner.loading && !planner.current) {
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

  if (planner.error && !planner.current) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 pt-24 md:pt-16 pb-12 flex items-center justify-center px-4">
          <div className="text-center space-y-6 max-w-md">
            <p className="text-destructive">{planner.error}</p>
            <Button onClick={() => planner.refresh()}>{t('misc.tryAgain')}</Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 pt-24 md:pt-16 pb-12">
        <div className="container max-w-4xl px-3 sm:px-6">
          <div className="py-4 sm:py-6">
            <h1 className="text-2xl md:text-3xl font-display font-bold text-foreground">
              {t('nav.planner')}
              {planner.gw != null ? ` – GW ${planner.gw}` : ''}
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Transfers, chips, captain &amp; bench — autosaved on this device.
              {managerId ? ` · ID ${managerId}` : ''}
              {planner.plans.find((x) => x.id === planner.activePlanId)
                ? ` · ${planner.plans.find((x) => x.id === planner.activePlanId)?.name}`
                : ''}
            </p>
          </div>
          {planner.loading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
              <Loader2 className="h-4 w-4 animate-spin" /> Updating…
            </div>
          )}
          <PlannerBoard planner={planner} managerId={managerId} />
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default function Planner2() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <PlannerContent />
      </LanguageProvider>
    </ThemeProvider>
  );
}
