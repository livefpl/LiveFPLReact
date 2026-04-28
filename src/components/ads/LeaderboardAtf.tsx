import { useEffect, useRef, useState } from 'react';

const MOBI_TAG = 'pwMobiLbAtf';
const DESK_TAG = 'pwDeskLbAtf';
const CHECK_DELAY_MS = 2500;
const MIN_CONTENT_HEIGHT = 25;

function hasSlotContent(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.offsetHeight > MIN_CONTENT_HEIGHT) return true;
  if (el.querySelector('iframe')) return true;
  return false;
}

/**
 * [Mobile] Leaderboard ATF + [Desktop/Tablet] Leaderboard ATF.
 * Reserves space only if the ad loads; collapses to no space if it doesn't (no empty gap).
 * Parent should render: {!isPremium && <LeaderboardAtf />}
 */
export function LeaderboardAtf() {
  const mobiRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const [hasContent, setHasContent] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.ramp?.que) return;
    window.ramp.que.push(() => {
      window.ramp?.addTag?.(MOBI_TAG);
    });
    window.ramp.que.push(() => {
      window.ramp?.addTag?.(DESK_TAG);
    });
  }, []);

  useEffect(() => {
    const check = () => {
      if (hasSlotContent(mobiRef.current) || hasSlotContent(deskRef.current)) {
        setHasContent(true);
        return true;
      }
      return false;
    };

    const timeoutId = window.setTimeout(() => {
      check();
    }, CHECK_DELAY_MS);

    const observer = new MutationObserver(() => {
      if (check()) observer.disconnect();
    });

    const mobi = mobiRef.current;
    const desk = deskRef.current;
    if (mobi) observer.observe(mobi, { childList: true, subtree: true });
    if (desk) observer.observe(desk, { childList: true, subtree: true });

    return () => {
      clearTimeout(timeoutId);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className={
        hasContent
          ? 'my-3 min-h-[50px] md:min-h-[90px]'
          : 'my-0 min-h-0 max-h-0 overflow-hidden pointer-events-none'
      }
      aria-hidden={!hasContent}
    >
      {/* [Mobile] Mobile Leaderboard - Above the Fold (ATF) */}
      <div ref={mobiRef} className="md:hidden" data-pw-mobi="leaderboard_atf" id={MOBI_TAG} />
      {/* [Desktop/Tablet] Desktop Leaderboard - Above the Fold (ATF) */}
      <div ref={deskRef} className="hidden md:block" data-pw-desk="leaderboard_atf" id={DESK_TAG} />
    </div>
  );
}
