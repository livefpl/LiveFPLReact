import { useLanguage } from '@/contexts/LanguageContext';
import { useFPLContext } from '@/contexts/FPLDataContext';
import { liveLeaguesHubUrl, resolveManagerIdForLinks } from '@/lib/league-urls';
import { isFreestarAds } from '@/lib/ad-network';

const BASE = 'https://www.livefpl.net';

export function Footer() {
  const { t } = useLanguage();
  const { managerId } = useFPLContext();
  const leaguesUrl = liveLeaguesHubUrl(resolveManagerIdForLinks(managerId));
  return (
    <footer className="bg-slate-900 text-slate-100 mt-auto">
      <div className="max-w-[112rem] mx-auto px-6 sm:px-8 pt-12 pb-6">
        {/* Header: Logo + optional Sign up */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <a href={`${BASE}/`} className="shrink-0">
            <img
              src="https://livefpl.us/figures/livefpllogo.png"
              alt="LiveFPL"
              className="h-8 w-auto"
            />
          </a>
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4">
            <p className="text-sm text-slate-300 max-w-xs">{t('footer.getStartedText')}</p>
            <a
              href={`${BASE}/signup`}
              className="inline-flex items-center justify-center h-12 px-6 bg-green-600 hover:bg-green-500 text-white font-medium shrink-0 transition-colors"
            >
              {t('footer.signUp')}
            </a>
          </div>
        </div>

        {/* Link columns */}
        <div className="mt-12 flex flex-wrap justify-between gap-x-8 gap-y-12">
          <div className="flex flex-col min-w-[140px]">
            <h4 className="text-base font-bold mb-4">{t('footer.liveTools')}</h4>
            <a href={`${BASE}/rank`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Live Rank</a>
            <a href={leaguesUrl} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Live Leagues</a>
            <a href={`${BASE}/games`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Live Games & Bonus</a>
            <a href={`${BASE}/whatif`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">What if? Rank for all Scenarios</a>
            <a href={`${BASE}/autosubs`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Live Auto-Subs</a>
          </div>

          <div className="flex flex-col min-w-[140px]">
            <h4 className="text-base font-bold mb-4">{t('footer.priceChanges')}</h4>
            <a href="/prices" className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Predictor</a>
            <a href={`${BASE}/price_changes`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Actual Changes</a>
          </div>

          <div className="flex flex-col min-w-[180px]">
            <h4 className="text-base font-bold mb-4">{t('footer.rankTierStats')}</h4>
            <a href={`${BASE}/EO`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Effective Ownerships</a>
            <a href={`${BASE}/chips`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Chip Usage and Templates</a>
            <a href={`${BASE}/top10k`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Top10k Captains, Chips & EOs</a>
            <a href={`${BASE}/top10k_ownership`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Ownership Combinations in Top10k</a>
            <a href={`${BASE}/dgw`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Number of DGW/BGW Players in Ranks</a>
            <a href={`${BASE}/Overall`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Overall Captains, Chips & EOs</a>
            <a href={`${BASE}/Overall_ownership`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Ownership Combinations Overall</a>
            <a href={`${BASE}/local`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Managers Around You</a>
            <a href={`${BASE}/rank_tiers`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Compare Different Rank Tiers</a>
          </div>

          <div className="flex flex-col min-w-[140px]">
            <h4 className="text-base font-bold mb-4">{t('footer.planningTools')}</h4>
            <a href="/planner" className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Transfer Planner</a>
            <a href={`${BASE}/ticker`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Season Ticker</a>
          </div>

          <div className="flex flex-col min-w-[140px]">
            <h4 className="text-base font-bold mb-4">{t('footer.privacyPolicy')}</h4>
            <a href={`${BASE}/privacy.pdf`} className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Privacy Policy</a>
            {isFreestarAds() && (
              <button id="pmLink" type="button" className="text-left text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">
                {t('footer.privacyManager')}
              </button>
            )}
          </div>

          <div className="flex flex-col min-w-[100px]">
            <h4 className="text-base font-bold mb-4">{t('footer.socials')}</h4>
            <a href="https://twitter.com/LiveFPLnet" target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">Twitter</a>
            <a href="mailto:livefpl@gmail.com" className="text-slate-400 hover:text-green-400 py-2 mt-1 transition-colors">{t('footer.contactUs')}</a>
          </div>
        </div>

        <div className="mt-12 text-center text-slate-500 text-sm">
          {t('footer.copyright')}
        </div>
      </div>
    </footer>
  );
}
