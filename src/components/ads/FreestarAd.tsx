import { useEffect } from 'react';
import { useIsPremium } from '@/hooks/useIsPremium';
import { isFreestarAds } from '@/lib/ad-network';
import { cn } from '@/lib/utils';

interface FreestarAdProps {
  placementName: string;
  sizes: string;
  className?: string;
}

/**
 * SPA-safe Freestar placement. Uses newAdSlots/deleteAdSlots so ads still
 * request after React mounts (pubfig often inits with an empty slot list).
 */
export function FreestarAd({ placementName, sizes, className }: FreestarAdProps) {
  const isPremium = useIsPremium();
  const enabled = !isPremium && isFreestarAds();

  useEffect(() => {
    if (!enabled) return;

    const slot = { placementName, slotId: placementName };
    window.freestar = window.freestar || ({} as NonNullable<Window['freestar']>);
    window.freestar.queue = window.freestar.queue || [];
    window.freestar.queue.push(() => {
      window.freestar?.newAdSlots?.([slot]);
    });

    return () => {
      window.freestar?.queue?.push(() => {
        window.freestar?.deleteAdSlots?.(placementName);
      });
    };
  }, [enabled, placementName]);

  if (!enabled) return null;

  return (
    <div className={cn('my-6 flex justify-center min-h-[50px]', className)}>
      <div align="center" data-freestar-ad={sizes} id={placementName} />
    </div>
  );
}
