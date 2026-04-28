import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLanguage } from '@/contexts/LanguageContext';

interface Tab {
  id: string;
  labelKey: string;
  icon: string;
}

const tabs: Tab[] = [
  { id: 'my-team', labelKey: 'tabs.summary', icon: '📊' },
  { id: 'squad', labelKey: 'tabs.squad', icon: '⚽' },
  { id: 'chips', labelKey: 'tabs.captains', icon: '🃏' },
  { id: 'live-action', labelKey: 'tabs.live', icon: '🔴' },
  { id: 'whatif', labelKey: 'tabs.whatif', icon: '🎲' },
  { id: 'gains', labelKey: 'tabs.gains', icon: '📈' },
  { id: 'differentials', labelKey: 'tabs.threats', icon: '⚠️' },
  { id: 'transfers', labelKey: 'tabs.transfers', icon: '🔄' },
  { id: 'comparisons', labelKey: 'tabs.comparisons', icon: '📋' },
];

export function StickyTabs() {
  const [activeTab, setActiveTab] = useState<string>('my-team');
  const isMobile = useIsMobile();
  const { t } = useLanguage();

  useEffect(() => {
    const handleScroll = () => {
      const sections = tabs.map(tab => ({
        id: tab.id,
        element: document.getElementById(tab.id),
      }));

      const scrollPosition = window.scrollY + 120; // Account for header + tabs

      for (let i = sections.length - 1; i >= 0; i--) {
        const section = sections[i];
        if (section.element && section.element.offsetTop <= scrollPosition) {
          setActiveTab(section.id);
          break;
        }
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      const offset = 100; // Account for header + tabs
      const elementPosition = element.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: elementPosition - offset,
        behavior: 'smooth',
      });
      setActiveTab(id);
    }
  };

  return (
    <div className="sticky top-[5.25rem] md:top-16 z-40 bg-background/95 backdrop-blur-sm border-b border-border">
      <div className="container max-w-6xl">
        <nav className="flex gap-1 overflow-x-auto scrollbar-hide py-1.5 md:py-2" aria-label="Page sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => scrollToSection(tab.id)}
              aria-current={activeTab === tab.id ? 'true' : undefined}
              className={cn(
                "flex items-center gap-1 md:gap-1.5 px-2 py-1 md:px-3 md:py-1.5 rounded-full text-[11px] md:text-sm font-medium whitespace-nowrap transition-all shrink-0",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <span className="hidden md:inline text-sm">{tab.icon}</span>
              <span>{t(tab.labelKey)}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
