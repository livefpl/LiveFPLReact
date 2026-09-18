import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Moon,
  Sun,
  Menu,
  ChevronDown,
  TrendingUp,
  Trophy,
  DollarSign,
  Calendar,
  BarChart2,
  Smartphone,
  Check,
} from 'lucide-react';

function SoccerBallIcon({ className }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      <path d="M2 12h20" />
    </svg>
  );
}
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useFPLContext } from '@/contexts/FPLDataContext';
import { useIsPremium } from '@/hooks/useIsPremium';
import { liveLeaguesHubUrl, resolveManagerIdForLinks } from '@/lib/league-urls';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

const BASE = 'https://www.livefpl.net';

export function Header() {
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileAppOpen, setMobileAppOpen] = useState(false);
  const { pathname } = useLocation();
  const { resolvedTheme, setTheme } = useTheme();
  const { t, language, setLanguage, languages } = useLanguage();
  const { managerId } = useFPLContext();
  const isPremium = useIsPremium();
  const leaguesUrl = liveLeaguesHubUrl(resolveManagerIdForLinks(managerId));

  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');

  const isPlanner = pathname.startsWith('/plan') || pathname.startsWith('/planner');
  const isRank = pathname === '/' || (/^\/[^/]+$/.test(pathname) && !pathname.startsWith('/prices') && !pathname.startsWith('/games') && !isPlanner);
  const isPrices = pathname.startsWith('/prices');
  const isGames = pathname.startsWith('/games');

  const navLinkClass =
    'flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg transition-colors whitespace-nowrap';
  const navLinkActiveClass = 'text-foreground font-semibold bg-accent';
  /** Softer selected state for mobile tab bar (less green) */
  const navLinkMobileActiveClass = 'text-primary font-semibold bg-primary/15 rounded-md';

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-background border-b border-border pt-[env(safe-area-inset-top)]">
      {/* Top bar: full-width row, always visible on mobile and desktop */}
      <div className="site-top-bar flex items-center justify-between h-11 md:h-16 gap-1.5 sm:gap-2 px-2.5 sm:px-4 w-full max-w-6xl mx-auto min-w-0">
        {/* Logo - always visible */}
        <a href={`${BASE}/`} className="flex items-center gap-2 shrink-0 min-w-0" aria-label="LiveFPL home">
            <div className="bg-[hsl(222,47%,11%)] rounded-md px-1.5 py-0.5 md:px-2 md:py-1">
              <img
                src="https://livefpl.us/figures/livefpllogo.png"
                alt="LiveFPL"
                className="h-4 md:h-6 w-auto"
              />
            </div>
          </a>

          {/* Desktop Navigation - hidden on mobile */}
          <nav className="hidden md:flex items-center gap-0.5 flex-1 min-w-0">
            <a href={`${BASE}/rank`} className={cn(navLinkClass, isRank && navLinkActiveClass)} aria-current={isRank ? 'page' : undefined}>
              <TrendingUp className="h-4 w-4" />
              <span>{t('nav.rank')}</span>
            </a>

            <a href="/planner" className={cn(navLinkClass, isPlanner && navLinkActiveClass)} aria-current={isPlanner ? 'page' : undefined}>
              <Calendar className="h-4 w-4" />
              <span>{t('nav.planner')}</span>
            </a>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={cn(navLinkClass, 'cursor-pointer border-0 bg-transparent')}>
                  <Trophy className="h-4 w-4" />
                  <span>{t('nav.leagues')}</span>
                  <ChevronDown className="h-3.5 w-3 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuItem asChild>
                  <a href={leaguesUrl}>{t('nav.liveLeagues')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/league_stats`}>{t('nav.leagueStats')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/league_ownership`}>{t('nav.leagueCombos')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/favorites`}>{t('nav.favorites')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/elite`}>{t('nav.elite')}</a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <a href={`${BASE}/prices`} className={cn(navLinkClass, isPrices && navLinkActiveClass)} aria-current={isPrices ? 'page' : undefined}>
              <DollarSign className="h-4 w-4" />
              <span>{t('nav.prices')}</span>
            </a>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={cn(navLinkClass, 'cursor-pointer border-0 bg-transparent')}>
                  <Smartphone className="h-4 w-4" />
                  <span>{t('nav.mobileApp')}</span>
                  <ChevronDown className="h-3.5 w-3 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 p-3">
                <p className="text-xs text-muted-foreground mb-2">{t('banner.appDesc')}</p>
                <ul className="text-[11px] text-foreground/90 space-y-1 mb-3">
                  <li>• {t('banner.appFeaturePrice')}</li>
                  <li>• {t('banner.appFeatureRank')}</li>
                  <li>• {t('banner.appFeatureLeagues')}</li>
                  <li>• {t('banner.appFeaturePlan')}</li>
                </ul>
                <div className="flex flex-col gap-1.5">
                  <DropdownMenuItem asChild>
                    <a href="https://apps.apple.com/us/app/livefpl/id6753036580" target="_blank" rel="noopener noreferrer" className="flex items-center justify-center">
                      <img src="https://developer.apple.com/app-store/marketing/guidelines/images/badge-example-preferred_2x.png" alt="App Store" className="h-9 w-auto" />
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href="https://play.google.com/store/apps/details?id=com.pocketgamerguides.livefpl&pli=1" target="_blank" rel="noopener noreferrer" className="flex items-center justify-center">
                      <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Google Play" className="h-9 w-auto" />
                    </a>
                  </DropdownMenuItem>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            <a href={`${BASE}/games`} className={cn(navLinkClass, 'hidden lg:flex', isGames && navLinkActiveClass)} aria-current={isGames ? 'page' : undefined}>
              <SoccerBallIcon className="h-4 w-4" />
              <span>{t('nav.games')}</span>
            </a>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={cn(navLinkClass, 'hidden lg:flex cursor-pointer border-0 bg-transparent')}>
                  <BarChart2 className="h-4 w-4" />
                  <span>{t('nav.stats')}</span>
                  <ChevronDown className="h-3.5 w-3 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52">
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/EO`}>{t('nav.eo')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/rank_tiers`}>{t('nav.rankTierInfo')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/combos`}>{t('nav.combos')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/chips`}>{t('nav.chips')}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={`${BASE}/dgw`}>{t('nav.dgw')}</a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          {/* Right side: remove ads / premium, language, dark mode - always visible on mobile and desktop */}
          <div className="flex items-center flex-nowrap gap-1 sm:gap-2 shrink-0 min-w-0 overflow-visible">
            {isPremium ? (
              <span className="flex items-center gap-1 px-1.5 py-1 md:px-2 md:py-1.5 rounded-md text-[10px] sm:text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 whitespace-nowrap">
                <Check className="h-3 w-3 shrink-0" />
                <span>{t('banner.premium')}</span>
              </span>
            ) : (
              <a
                href="https://www.livefpl.net/remove_ads"
                target="_blank"
                rel="noopener noreferrer"
                title={t('banner.supportLivefpl')}
                className="flex items-center gap-1 px-1.5 py-1 md:px-2 md:py-1.5 rounded-md text-[10px] sm:text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors whitespace-nowrap min-w-0"
              >
                <span className="shrink-0" aria-hidden>❤️</span>
                <span className="truncate">{t('banner.supportLivefpl')}</span>
              </a>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-1 sm:gap-1.5 text-sm shrink-0 h-8 md:h-9 px-1.5 md:px-2 min-w-0" aria-label="Select language">
                  <span>{languages.find((l) => l.code === language)?.flag}</span>
                  <ChevronDown className="h-3 w-3 opacity-50 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {languages.map((lang) => (
                  <DropdownMenuItem
                    key={lang.code}
                    onClick={() => setLanguage(lang.code)}
                    className={cn(language === lang.code && 'bg-accent')}
                  >
                    <span className="mr-2">{lang.flag}</span>
                    {lang.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 md:h-9 md:w-9 shrink-0"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {resolvedTheme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>

            {/* Mobile only: hamburger opens the same More sheet as the bottom tab */}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 md:hidden"
              onClick={() => setMoreOpen(true)}
              aria-label={t('nav.more')}
            >
              <Menu className="h-4 w-4" />
            </Button>
          </div>
      </div>

      {/* Mobile: tab bar (Rank / Planner / Leagues / Prices / Mobile App) — Games in More */}
      <nav
        className="site-mobile-tabs md:hidden flex items-center justify-around border-t border-border bg-background px-0.5 min-h-[2.5rem]"
        aria-label={t('nav.mainNavigation')}
      >
        <a href={`${BASE}/rank`} className={cn(navLinkClass, 'flex flex-col items-center justify-center gap-0 min-w-0 flex-1 py-1.5', isRank && navLinkMobileActiveClass)} aria-current={isRank ? 'page' : undefined}>
          <TrendingUp className="h-4 w-4 shrink-0" />
          <span className="text-[10px] truncate w-full text-center leading-tight">{t('nav.rank')}</span>
        </a>
        <a href="/planner" className={cn(navLinkClass, 'flex flex-col items-center justify-center gap-0 min-w-0 flex-1 py-1.5', isPlanner && navLinkMobileActiveClass)} aria-current={isPlanner ? 'page' : undefined}>
          <Calendar className="h-4 w-4 shrink-0" />
          <span className="text-[10px] truncate w-full text-center leading-tight">{t('nav.planner')}</span>
        </a>
        <a href={leaguesUrl} className={cn(navLinkClass, 'flex flex-col items-center justify-center gap-0 min-w-0 flex-1 py-1.5')}>
          <Trophy className="h-4 w-4 shrink-0" />
          <span className="text-[10px] truncate w-full text-center leading-tight">{t('nav.leagues')}</span>
        </a>
        <a href={`${BASE}/prices`} className={cn(navLinkClass, 'flex flex-col items-center justify-center gap-0 min-w-0 flex-1 py-1.5', isPrices && navLinkMobileActiveClass)} aria-current={isPrices ? 'page' : undefined}>
          <DollarSign className="h-4 w-4 shrink-0" />
          <span className="text-[10px] truncate w-full text-center leading-tight">{t('nav.pricesShort')}</span>
        </a>
        <button
          type="button"
          onClick={() => setMobileAppOpen(true)}
          className={cn(navLinkClass, 'flex flex-col items-center justify-center gap-0 min-w-0 flex-1 py-1.5 cursor-pointer border-0 bg-transparent')}
          aria-label={t('nav.mobileApp')}
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span className="text-[10px] truncate w-full text-center leading-tight">{t('nav.mobileApp')}</span>
        </button>
        {/* Mobile App sheet: same content as desktop Mobile App dropdown */}
        <Sheet open={mobileAppOpen} onOpenChange={setMobileAppOpen}>
          <SheetContent side="bottom" className="rounded-t-2xl pt-6 pb-8">
            <SheetHeader>
              <SheetTitle className="text-left">{t('nav.mobileApp')}</SheetTitle>
            </SheetHeader>
            <div className="p-4 space-y-4">
              <p className="text-xs text-muted-foreground">{t('banner.appDesc')}</p>
              <ul className="text-sm text-foreground/90 space-y-1.5">
                <li>• {t('banner.appFeaturePrice')}</li>
                <li>• {t('banner.appFeatureRank')}</li>
                <li>• {t('banner.appFeatureLeagues')}</li>
                <li>• {t('banner.appFeaturePlan')}</li>
              </ul>
              <div className="flex flex-col gap-2 pt-2">
                <a href="https://apps.apple.com/us/app/livefpl/id6753036580" target="_blank" rel="noopener noreferrer" onClick={() => setMobileAppOpen(false)} className="flex justify-center">
                  <img src="https://developer.apple.com/app-store/marketing/guidelines/images/badge-example-preferred_2x.png" alt="App Store" className="h-9 w-auto" />
                </a>
                <a href="https://play.google.com/store/apps/details?id=com.pocketgamerguides.livefpl&pli=1" target="_blank" rel="noopener noreferrer" onClick={() => setMobileAppOpen(false)} className="flex justify-center">
                  <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Google Play" className="h-9 w-auto" />
                </a>
              </div>
            </div>
          </SheetContent>
        </Sheet>
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent side="top" className="rounded-b-2xl pt-6 pb-8 max-h-[85vh] overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="text-left">{t('nav.more')}</SheetTitle>
            </SheetHeader>
            <div className="grid gap-1 py-4">
              <a href={`${BASE}/games`} className={cn('flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg', isGames && 'text-foreground font-semibold bg-accent/50')} onClick={() => setMoreOpen(false)}>
                <SoccerBallIcon className="h-4 w-4" />
                {t('nav.games')}
              </a>
              <a href={`${BASE}/EO`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.eo')}</a>
              <a href={`${BASE}/rank_tiers`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.rankTierInfo')}</a>
              <a href={`${BASE}/combos`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.combos')}</a>
              <a href={`${BASE}/chips`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.chips')}</a>
              <a href={`${BASE}/dgw`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.dgw')}</a>
              <a href={`${BASE}/league_stats`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.leagueStats')}</a>
              <a href={`${BASE}/league_ownership`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.leagueCombos')}</a>
              <a href={`${BASE}/favorites`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.favorites')}</a>
              <a href={`${BASE}/elite`} className="flex items-center gap-2 p-3 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 rounded-lg" onClick={() => setMoreOpen(false)}>{t('nav.elite')}</a>
            </div>
            <div className="border-t border-border pt-4 space-y-3">
              <p className="text-xs text-muted-foreground">{t('banner.appDesc')}</p>
              <div className="flex gap-2">
                <a href="https://apps.apple.com/us/app/livefpl/id6753036580" target="_blank" rel="noopener noreferrer" onClick={() => setMoreOpen(false)}>
                  <img src="https://developer.apple.com/app-store/marketing/guidelines/images/badge-example-preferred_2x.png" alt="App Store" className="h-9 w-auto" />
                </a>
                <a href="https://play.google.com/store/apps/details?id=com.pocketgamerguides.livefpl&pli=1" target="_blank" rel="noopener noreferrer" onClick={() => setMoreOpen(false)}>
                  <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" alt="Google Play" className="h-9 w-auto" />
                </a>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </header>
  );
}
