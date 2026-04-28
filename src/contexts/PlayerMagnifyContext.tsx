import { createContext, useContext, useState, type ReactNode } from 'react';
import { Camera, ZoomIn } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useLanguage } from '@/contexts/LanguageContext';
import { useIsMobile } from '@/hooks/use-mobile';

type PlayerMagnifyContextValue = {
  openMagnify: (content: ReactNode) => void;
  closeMagnify: () => void;
  gameweek: number | null;
  setGameweek: (gw: number | null) => void;
};

const PlayerMagnifyContext = createContext<PlayerMagnifyContextValue | null>(null);

export function PlayerMagnifyProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode | null>(null);
  const [gameweek, setGameweek] = useState<number | null>(null);
  const { t } = useLanguage();

  const openMagnify = (c: ReactNode) => setContent(c);
  const closeMagnify = () => setContent(null);

  return (
    <PlayerMagnifyContext.Provider value={{ openMagnify, closeMagnify, gameweek, setGameweek }}>
      {children}
      <Dialog open={!!content} onOpenChange={(open) => !open && closeMagnify()}>
        <DialogContent
          className="w-[580px] max-w-[95vw] p-0 flex flex-col items-center justify-center border-border shadow-xl overflow-hidden"
        >
          <div
            className="w-full aspect-[580/340] max-h-[340px] pt-2 sm:pt-6 px-6 pb-6 flex flex-col items-center overflow-hidden"
            style={{
              backgroundImage: 'url(https://livefpl.us/figures/Pitch.svg)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <p className="text-sm font-semibold text-center mb-10 shrink-0 !text-black dark:!text-black" style={{ color: 'black' }}>
              {t('misc.gameweek')} {gameweek ?? '—'}
            </p>
            <div className="flex-1 w-full flex flex-col items-center justify-center min-h-0">
              {content}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </PlayerMagnifyContext.Provider>
  );
}

export function usePlayerMagnify() {
  const ctx = useContext(PlayerMagnifyContext);
  if (!ctx) {
    return {
      openMagnify: () => {},
      closeMagnify: () => {},
      gameweek: null as number | null,
      setGameweek: (_: number | null) => {},
    };
  }
  return ctx;
}

/** Desktop only: wraps children and shows a magnify button on hover; click opens the global modal. Use for PitchView where the card has its own internal popover. */
export function MagnifyWrapper({
  renderModalContent,
  children,
}: {
  renderModalContent: () => ReactNode;
  children: ReactNode;
}) {
  const isMobile = useIsMobile();
  const { openMagnify } = usePlayerMagnify();
  const { t } = useLanguage();

  if (isMobile) return <>{children}</>;

  return (
    <div className="relative group inline-block">
      {children}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          openMagnify(renderModalContent());
        }}
        className="absolute top-0 right-0 z-20 p-1 rounded-full bg-background/90 dark:bg-background shadow opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted border border-border"
        aria-label={t('pitch.magnify')}
      >
        <ZoomIn className="h-3.5 w-3.5 text-foreground" />
      </button>
    </div>
  );
}

/** Desktop only: absolute-positioned magnify button. Use as sibling of PopoverTrigger so card click opens popover and button click opens magnify modal. */
export function MagnifyButton({ renderModalContent }: { renderModalContent: () => ReactNode }) {
  const isMobile = useIsMobile();
  const { openMagnify } = usePlayerMagnify();
  const { t } = useLanguage();
  if (isMobile) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openMagnify(renderModalContent());
      }}
      className="absolute top-0 right-0 z-20 p-1 rounded-full bg-background/90 dark:bg-background shadow opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted border border-border"
      aria-label={t('pitch.magnify')}
    >
      <ZoomIn className="h-3.5 w-3.5 text-foreground" />
    </button>
  );
}

/** Mobile only: screenshot icon for use inside popovers next to player name. Opens the same magnify modal. */
export function MagnifyPopoverButton({
  renderModalContent,
  className,
}: {
  renderModalContent: () => ReactNode;
  className?: string;
}) {
  const isMobile = useIsMobile();
  const { openMagnify } = usePlayerMagnify();
  const { t } = useLanguage();
  if (!isMobile) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openMagnify(renderModalContent());
      }}
      className={className ?? 'p-1 rounded-md hover:bg-muted border border-border shrink-0'}
      aria-label={t('pitch.magnify')}
    >
      <Camera className="h-4 w-4 text-foreground" />
    </button>
  );
}
