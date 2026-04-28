import { Smartphone } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

export function AppBanner() {
  const { t } = useLanguage();
  return (
    <section className="bg-card rounded-2xl border border-border p-6 overflow-hidden relative">
      <div className="flex flex-col md:flex-row items-center gap-6">
        {/* Left: Icon/Badge */}
        <div className="flex-shrink-0 order-2 md:order-1">
          <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center shadow-lg">
            <Smartphone className="h-8 w-8 md:h-10 md:w-10 text-primary" />
          </div>
        </div>
        
        {/* Middle: Text */}
        <div className="flex-1 text-center md:text-left order-1 md:order-2">
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-wider mb-2">
            {t('banner.new')}
          </span>
          <h3 className="text-lg md:text-xl font-display font-bold">{t('banner.livefplApp')}</h3>
          <p className="text-muted-foreground text-sm mt-1">
            {t('banner.appDesc')}
          </p>
        </div>
        
        {/* Right: Store buttons */}
        <div className="flex flex-wrap justify-center gap-2 md:gap-3 order-3">
          <a 
            href="https://apps.apple.com/us/app/livefpl/id6753036580" 
            target="_blank" 
            rel="noopener noreferrer"
            className="transition-transform hover:scale-105"
          >
            <img 
              src="https://developer.apple.com/app-store/marketing/guidelines/images/badge-example-preferred_2x.png" 
              alt="Download on App Store"
              className="h-9 md:h-11 w-auto"
            />
          </a>
          <a 
            href="https://play.google.com/store/apps/details?id=com.pocketgamerguides.livefpl&pli=1" 
            target="_blank" 
            rel="noopener noreferrer"
            className="transition-transform hover:scale-105"
          >
            <img 
              src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" 
              alt="Get it on Google Play"
              className="h-9 md:h-11 w-auto"
            />
          </a>
        </div>
      </div>
    </section>
  );
}
