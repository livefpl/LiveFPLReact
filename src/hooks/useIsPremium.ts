import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useFPLContext } from '@/contexts/FPLDataContext';

const COOKIE_NAME = 'livefpl_premium';

/** FPL manager ID that should not see ads (e.g. site owner / test account) */
const NO_ADS_FPL_ID = '1231';

function getIsPremiumFromCookie(): boolean {
  if (typeof document === 'undefined') return false;
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${COOKIE_NAME}=`));
  return match?.split('=')[1] === '1';
}

/** Check ?redirect=1 from plan.livefpl.net login redirect (fallback when cookie isn't set yet) */
function getIsPremiumFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('redirect') === '1';
}

/** True when URL id or currently loaded manager is the no-ads ID */
function isNoAdsManager(urlId: string | undefined, loadedManagerId: number | null): boolean {
  if (urlId === NO_ADS_FPL_ID) return true;
  if (loadedManagerId != null && String(loadedManagerId) === NO_ADS_FPL_ID) return true;
  return false;
}

/**
 * Returns true if the user has premium (ads should be hidden).
 * Also true when viewing manager id 1231 (no ads for that ID), whether from URL or loaded manager.
 * Reads the livefpl_premium cookie set by plan.livefpl.net on login,
 * with ?redirect=1 URL param as fallback for the first load after redirect.
 */
export function useIsPremium(): boolean {
  const { id: urlId } = useParams<{ id?: string }>();
  const { managerId } = useFPLContext();
  const [isPremium, setIsPremium] = useState(() => {
    const fromCookie = getIsPremiumFromCookie();
    const fromUrl = getIsPremiumFromUrl();
    const noAdsId = isNoAdsManager(urlId, managerId);
    const result = fromCookie || fromUrl || noAdsId;
    return result;
  });

  useEffect(() => {
    const fromCookie = getIsPremiumFromCookie();
    const fromUrl = getIsPremiumFromUrl();
    const noAdsId = isNoAdsManager(urlId, managerId);
    const result = fromCookie || fromUrl || noAdsId;
    setIsPremium(result);
  }, [urlId, managerId]);

  return isPremium;
}
