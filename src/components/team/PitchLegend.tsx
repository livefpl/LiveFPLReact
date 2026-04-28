import { useLanguage } from '@/contexts/LanguageContext';
import { useEOPreference } from '@/contexts/EOPreferenceContext';

export function PitchLegend() {
  const { t } = useLanguage();
  const { eoDisplay } = useEOPreference();

  return (
    <div className="w-full p-2 sm:p-3 bg-muted/50 rounded-lg sm:rounded-xl border border-border">
      <p className="text-[9px] sm:text-[10px] md:text-xs text-muted-foreground text-center mb-1.5 leading-tight">
        {t('legend.eoExplain')} {t('legend.emojiExplain')}
      </p>
      <p className="text-[9px] sm:text-[10px] text-primary font-medium text-center mb-1.5">
        👆 {t('legend.tapForDetails')}
      </p>
      <div className="flex flex-wrap gap-x-2 sm:gap-x-3 gap-y-1 justify-center text-[8px] sm:text-[9px]">
        <span title={t('legend.emojiDice')}>{t('legend.emojiDice')}</span>
        <span title={t('legend.emojiStar')}>{t('legend.emojiStar')}</span>
        <span title={t('legend.emojiThumbsDown')}>{t('legend.emojiThumbsDown')}</span>
        <span title={t('legend.emojiSleep')}>{t('legend.emojiSleep')}</span>
        <span title={t('legend.emojiSpy')}>{t('legend.emojiSpy')}</span>
        <span title={t('legend.emojiFire')}>{t('legend.emojiFire')}</span>
        <span title={t('legend.emojiAutosub')}>{t('legend.emojiAutosub')}</span>
      </div>
      {eoDisplay !== 'none' && eoDisplay !== 'top10k+near' && (
        <div className="flex flex-wrap gap-x-2 justify-center items-center text-[9px] mt-2">
          {eoDisplay === 'top10k' && (
            <span className="flex items-center gap-1">
              <span className="w-5 h-2 bg-white dark:bg-[#111827] rounded border border-border" />
              <span>{t('legend.top10k')}</span>
            </span>
          )}
          {eoDisplay === 'near' && (
            <span className="flex items-center gap-1">
              <span className="w-5 h-2 bg-[#90EE90] dark:bg-[#243B5A] rounded border border-border" />
              <span>{t('legend.nearYou')}</span>
            </span>
          )}
          {eoDisplay === 'elite' && (
            <span className="flex items-center gap-1">
              <span className="w-5 h-2 bg-amber-200 dark:bg-amber-700 rounded" />
              <span>{t('legend.elite')}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
