import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { fetchVersion } from '@/services/dct-cache';

/**
 * During preseason (version.json preseason === 1), send rank / prices / games
 * visitors to the planner. Bypass with ?load=1.
 */
export function PreseasonGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const forceLoad = searchParams.get('load') === '1';
  const [preseason, setPreseason] = useState<boolean | null>(forceLoad ? false : null);

  useEffect(() => {
    if (forceLoad) {
      setPreseason(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const v = await fetchVersion();
        if (!cancelled) setPreseason(Number(v.preseason) === 1);
      } catch {
        // If version check fails, do not block access
        if (!cancelled) setPreseason(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [forceLoad, location.pathname]);

  if (forceLoad) return <>{children}</>;

  if (preseason === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (preseason) {
    return <Navigate to="/planner" replace />;
  }

  return <>{children}</>;
}
