import { useEffect } from 'react';

const TAG_ID = 'pwMobiLbAtf';

/**
 * [Mobile] Playwire Mobile Leaderboard - Above the Fold (ATF).
 * Rendered only on mobile (md:hidden); place above main content e.g. table.
 */
export function MobileLeaderboardAtf() {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.ramp?.que) return;
    window.ramp.que.push(() => {
      window.ramp?.addTag?.(TAG_ID);
    });
  }, []);

  return (
    <div className="md:hidden my-3 min-h-[50px]">
      <div data-pw-mobi="leaderboard_atf" id={TAG_ID} />
    </div>
  );
}
