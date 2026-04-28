import { useState, useEffect, useCallback } from 'react';

const NAME_OVERRIDES_KEY = 'fpl_name_overrides';

interface NameOverrides {
  [managerId: string]: string;
}

function getStoredOverrides(): NameOverrides {
  if (typeof window === 'undefined') return {};
  try {
    const stored = localStorage.getItem(NAME_OVERRIDES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

function saveOverrides(overrides: NameOverrides): void {
  localStorage.setItem(NAME_OVERRIDES_KEY, JSON.stringify(overrides));
}

export function useManagerName(managerId: number | null, dctName: string) {
  const [overrideName, setOverrideName] = useState<string | null>(null);

  useEffect(() => {
    if (managerId === null) {
      setOverrideName(null);
      return;
    }
    const overrides = getStoredOverrides();
    setOverrideName(overrides[String(managerId)] ?? null);
  }, [managerId]);

  const displayName = overrideName ?? dctName;

  const setCustomName = useCallback((name: string | null) => {
    if (managerId === null) return;
    
    const overrides = getStoredOverrides();
    if (name === null || name.trim() === '' || name.trim() === dctName) {
      // Remove override if empty or matches original
      delete overrides[String(managerId)];
    } else {
      overrides[String(managerId)] = name.trim();
    }
    saveOverrides(overrides);
    setOverrideName(name?.trim() || null);
  }, [managerId, dctName]);

  const hasOverride = overrideName !== null && overrideName !== dctName;

  return { displayName, setCustomName, hasOverride, originalName: dctName };
}

export function getManagerNameOverride(managerId: number): string | null {
  const overrides = getStoredOverrides();
  return overrides[String(managerId)] ?? null;
}
