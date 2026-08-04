import { HelpCircle } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Compact trigger button; omit if you only control open from outside. */
  showTrigger?: boolean;
  triggerClassName?: string;
}

export function EoHelpDialog({ open, onOpenChange, showTrigger = true, triggerClassName }: Props) {
  const { t } = useLanguage();

  return (
    <>
      {showTrigger && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn('h-8 gap-1.5 text-xs', triggerClassName)}
          onClick={() => onOpenChange(true)}
        >
          <HelpCircle className="h-3.5 w-3.5 shrink-0" />
          {t('planner.whatIsEo')}
        </Button>
      )}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('planner.whatIsEo')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-muted-foreground leading-snug">
            <p>
              <span className="font-semibold text-foreground">{t('planner.eoTitle')}:</span>{' '}
              {t('planner.eoExplain')}
            </p>
            <p>
              <span className="font-semibold text-foreground">{t('planner.xEoTitle')}:</span>{' '}
              {t('planner.xEoExplain')}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
