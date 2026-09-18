export type AdNetwork = 'playwire' | 'freestar';

declare global {
  interface Window {
    __LIVEFPL_ADS__?: AdNetwork;
    __LIVEFPL_EMAIL__?: string;
    freestar?: {
      queue: Array<() => void>;
      config: {
        enabled_slots: Array<{ placementName: string; slotId: string }>;
      };
      newAdSlots: (slots: Array<{ placementName: string; slotId: string }>) => void;
      deleteAdSlots: (slotId?: string | string[]) => void;
      trackPageview?: () => void;
      initCallbackCalled?: boolean;
      identity?: {
        setIdentity: (identity: { email?: string; hashes?: { sha1?: string; sha256?: string; md5?: string } }) => void;
      };
    };
  }
}

function pathLooksLikeFreestar(pathname: string): boolean {
  return (
    pathname === '/rank_fs' ||
    pathname === '/rank_fs.html' ||
    pathname.startsWith('/rank_fs/')
  );
}

/** Staging-only Freestar rank page. Production rank keeps Playwire. */
export function isFreestarAds(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__LIVEFPL_ADS__ === 'freestar') return true;
  return pathLooksLikeFreestar(window.location.pathname);
}

export function getAdNetwork(): AdNetwork {
  return isFreestarAds() ? 'freestar' : 'playwire';
}
