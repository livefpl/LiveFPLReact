import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ExternalLink, HelpCircle } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useLanguage } from '@/contexts/LanguageContext';

// Fallbacks so the screen always shows something even if i18n fails or keys are missing
const FALLBACK: Record<string, string> = {
  'onboarding.title': 'Where live rank started. Reborn. Multilingual & dark mode.',
  'onboarding.byRagabolly': 'By Ragabolly',
  'onboarding.description1a': "The same Live Rank experience you've trusted since 2018, now ",
  'onboarding.description1b': 'cleaner, faster, and packed with more features.',
  'onboarding.description2': 'Enter your FPL ID to track your live rank, live bonus, DEFCON, leagues, safety score, differentials, threats, statistics, price changes and more in real time.',
  'onboarding.fplId': 'FPL ID',
  'onboarding.placeholder': 'e.g. 1234',
  'onboarding.viewMyLiveRank': 'View My Live Rank',
  'onboarding.loadingData': 'Loading your data...',
  'onboarding.helpFindId': 'How do I find my FPL ID?',
  'onboarding.step1': 'Go to the official FPL website and log in',
  'onboarding.step2': 'Click on "Points" or "Gameweek history"',
  'onboarding.step3': "Look at the URL in your browser's address bar",
  'onboarding.entryHint': 'The number after ',
  'onboarding.entryHintSuffix': ' is your FPL ID',
  'onboarding.openFpl': 'Open FPL Website',
  'onboarding.errorInvalid': 'Please enter a valid FPL ID (numbers only)',
  'onboarding.errorLoadFailed': 'Failed to load manager data. Please check the ID and try again.',
};

function useT() {
  try {
    const { t } = useLanguage();
    return (key: string) => t(key) || FALLBACK[key] || key;
  } catch {
    return (key: string) => FALLBACK[key] || key;
  }
}

interface EnterIdScreenProps {
  onSubmit: (managerId: number) => Promise<void>;
  /** Prefill (e.g. previous season ID after GW1 rollover) */
  initialId?: number | null;
  /** Optional note under the title (e.g. new season / confirm ID) */
  banner?: string | null;
}

export function EnterIdScreen({ onSubmit, initialId, banner }: EnterIdScreenProps) {
  const t = useT();
  const [inputValue, setInputValue] = useState(() =>
    initialId != null && initialId > 0 ? String(initialId) : ''
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (initialId != null && initialId > 0) {
      setInputValue(String(initialId));
    }
  }, [initialId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    const id = parseInt(inputValue.trim(), 10);
    if (isNaN(id) || id <= 0) {
      setError(t('onboarding.errorInvalid'));
      return;
    }

    setIsLoading(true);
    try {
      await onSubmit(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('onboarding.errorLoadFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-start md:items-center justify-center bg-gradient-to-br from-primary/10 via-background to-secondary/10 p-4 pt-24 md:pt-20">
      <Card className="w-full max-w-md shadow-xl border-primary/20 bg-card text-card-foreground">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto mb-2 bg-[hsl(222,47%,11%)] rounded-lg p-3">
            <img 
              src="https://livefpl.us/figures/livefpllogo.png" 
              alt="LiveFPL" 
              className="h-12 mx-auto"
            />
          </div>
          <p className="text-xs text-muted-foreground -mt-1 mb-1">{t('onboarding.byRagabolly')}</p>
          <CardTitle className="text-2xl font-bold">{t('onboarding.title')}</CardTitle>
          {banner ? (
            <p className="text-sm text-primary font-medium">{banner}</p>
          ) : null}
          <CardDescription className="text-base leading-relaxed space-y-2">
            <span className="block">{t('onboarding.description1a')}<strong>{t('onboarding.description1b')}</strong></span>
            <span className="block text-sm text-muted-foreground">{t('onboarding.description2')}</span>
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fpl-id" className="text-sm font-medium">
                {t('onboarding.fplId')}
              </Label>
              <Input
                id="fpl-id"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={t('onboarding.placeholder')}
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  setError(null);
                }}
                disabled={isLoading}
                className="h-12 text-lg text-center font-mono"
                autoFocus
              />
              {error && (
                <p className="text-sm text-destructive text-center">{error}</p>
              )}
            </div>
            
            <Button 
              type="submit" 
              disabled={isLoading || !inputValue.trim()}
              className="w-full h-12 text-base font-semibold"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin mr-2" />
                  {t('onboarding.loadingData')}
                </>
              ) : (
                t('onboarding.viewMyLiveRank')
              )}
            </Button>
          </form>

          {/* Help Section */}
          <Collapsible open={helpOpen} onOpenChange={setHelpOpen}>
            <CollapsibleTrigger asChild>
              <Button 
                variant="ghost" 
                className="w-full justify-center gap-2 text-muted-foreground hover:text-foreground"
              >
                <HelpCircle className="h-4 w-4" />
                {t('onboarding.helpFindId')}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pt-4">
              <div className="bg-muted/50 rounded-lg p-4 space-y-3 text-sm">
                <div className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold">1</span>
                  <p>{t('onboarding.step1')}</p>
                </div>
                <div className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold">2</span>
                  <p>{t('onboarding.step2')}</p>
                </div>
                <div className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold">3</span>
                  <p>{t('onboarding.step3')}</p>
                </div>

                <div className="mt-3 flex justify-center">
                  <img
                    src="https://livefpl.us/figures/fpl_id.png"
                    alt="Where to find your FPL ID in the URL"
                    className="max-w-full h-auto rounded border border-border"
                  />
                </div>
                
                <div className="mt-4 p-3 bg-background rounded border border-border font-mono text-xs break-all">
                  <span className="text-muted-foreground">fantasy.premierleague.com/entry/</span>
                  <span className="text-primary font-bold">114740</span>
                  <span className="text-muted-foreground">/event/20</span>
                </div>
                
                <p className="text-muted-foreground text-center">
                  {t('onboarding.entryHint')}<code className="px-1 bg-muted rounded">/entry/</code>{t('onboarding.entryHintSuffix')}
                </p>
              </div>
              
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full" 
                asChild
              >
                <a 
                  href="https://fantasy.premierleague.com/my-team" 
                  target="_blank" 
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  {t('onboarding.openFpl')}
                </a>
              </Button>
            </CollapsibleContent>
          </Collapsible>
        </CardContent>
      </Card>
    </div>
  );
}
