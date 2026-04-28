import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useIsPremium } from '@/hooks/useIsPremium';

declare global {
  interface Window {
    ramp?: {
      que: Array<() => void>;
      passiveMode?: boolean;
      spaNewPage?: (path: string) => void;
      addTag?: (id: string) => void;
    };
  }
}

interface RampProps {
  PUB_ID: string;
  WEBSITE_ID: string;
}

/**
 * Playwire RAMP component for SPA ad integration.
 * Loads the RAMP script and tracks SPA navigation via spaNewPage.
 * @see https://support.playwire.com/docs/implement-the-react-component-simple-implementation
 */
export function Ramp({ PUB_ID, WEBSITE_ID }: RampProps) {
  const isPremium = useIsPremium();
  const [rampComponentLoaded, setRampComponentLoaded] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (isPremium) {
      return;
    }
    if (!PUB_ID || !WEBSITE_ID) {
      return;
    }

    if (!rampComponentLoaded) {
      setRampComponentLoaded(true);
      window.ramp = window.ramp || {};
      window.ramp.que = window.ramp.que || [];
      window.ramp.passiveMode = true;

      const configScript = document.createElement('script');
      configScript.src = `https://cdn.intergient.com/${PUB_ID}/${WEBSITE_ID}/ramp.js`;
      document.body.appendChild(configScript);

      configScript.onload = () => {
        window.ramp?.que?.push(() => {
          window.ramp?.spaNewPage?.(location.pathname);
        });
      };
    } else {
      // Script already loaded - notify RAMP of SPA navigation
      window.ramp?.que?.push(() => {
        window.ramp?.spaNewPage?.(location.pathname);
      });
    }

    return () => {
      window.ramp?.que?.push(() => {
        window.ramp?.spaNewPage?.(location.pathname);
      });
    };
  }, [isPremium, location.pathname, PUB_ID, WEBSITE_ID, rampComponentLoaded]);

  return null;
}
