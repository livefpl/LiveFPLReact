import { createContext, useContext, ReactNode, useState, useCallback } from 'react';

export type EODisplayOption =
  | 'top10k+near'
  | 'top10k'
  | 'near'
  | 'elite'
  | 'none';

const STORAGE_KEY = 'livefpl_eo_display';

function getStoredPreference(): EODisplayOption {
  if (typeof window === 'undefined') return 'top10k+near';
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return 'top10k+near';
  const valid: EODisplayOption[] = ['top10k+near', 'top10k', 'near', 'elite', 'none'];
  return valid.includes(stored as EODisplayOption) ? (stored as EODisplayOption) : 'top10k+near';
}

function savePreference(value: EODisplayOption): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, value);
}

interface EOPreferenceContextValue {
  eoDisplay: EODisplayOption;
  setEODisplay: (value: EODisplayOption) => void;
}

const EOPreferenceContext = createContext<EOPreferenceContextValue | undefined>(undefined);

export function EOPreferenceProvider({ children }: { children: ReactNode }) {
  const [eoDisplay, setEODisplayState] = useState<EODisplayOption>(() => getStoredPreference());

  const setEODisplay = useCallback((value: EODisplayOption) => {
    setEODisplayState(value);
    savePreference(value);
  }, []);

  return (
    <EOPreferenceContext.Provider value={{ eoDisplay, setEODisplay }}>
      {children}
    </EOPreferenceContext.Provider>
  );
}

export function useEOPreference() {
  const ctx = useContext(EOPreferenceContext);
  if (!ctx) {
    return {
      eoDisplay: 'top10k+near' as EODisplayOption,
      setEODisplay: () => {},
    };
  }
  return ctx;
}
