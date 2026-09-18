import { FreestarAd } from '@/components/ads/FreestarAd';
import { MedRectBtf } from '@/components/ads/MedRectBtf';
import { useIsPremium } from '@/hooks/useIsPremium';
import { isFreestarAds } from '@/lib/ad-network';

/** Freestar ATF leaderboard. Production rank has no equivalent Playwire unit. */
export function RankLeaderboardAd() {
  const isPremium = useIsPremium();
  if (isPremium || !isFreestarAds()) return null;
  return (
    <FreestarAd
      placementName="livefpl-net_leaderboard_atf"
      sizes="__320x100 __970x250"
    />
  );
}

/**
 * Production: Playwire med-rect slots 1–4.
 * Freestar: each placement once — slot 1 = med_rect_btf, slot 2 = in_content.
 */
export function RankInlineAd({ playwireSlot }: { playwireSlot: 1 | 2 | 3 | 4 }) {
  const isPremium = useIsPremium();
  if (isPremium) return null;

  if (isFreestarAds()) {
    if (playwireSlot === 1) {
      return (
        <FreestarAd
          placementName="livefpl-net_med_rect_btf"
          sizes="__300x600 __300x600"
        />
      );
    }
    if (playwireSlot === 2) {
      return (
        <FreestarAd
          placementName="livefpl-net_in_content"
          sizes="__336x280 __300x600"
        />
      );
    }
    return null;
  }

  return <MedRectBtf slot={playwireSlot} />;
}
