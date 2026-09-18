const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmail(value: unknown): value is string {
  return typeof value === 'string' && EMAIL_RE.test(value.trim());
}

function cookieValue(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`));
  if (!match) return null;
  try {
    return decodeURIComponent(match.slice(name.length + 1));
  } catch {
    return match.slice(name.length + 1);
  }
}

function readStore(store: Storage | undefined, keys: string[]): string | null {
  if (!store) return null;
  for (const key of keys) {
    try {
      const raw = store.getItem(key);
      if (isEmail(raw)) return raw.trim();
      if (raw && (raw.startsWith('{') || raw.startsWith('['))) {
        const parsed = JSON.parse(raw) as unknown;
        const nested = findEmailInUnknown(parsed);
        if (nested) return nested;
      }
    } catch {
      // ignore unreadable keys
    }
  }
  return null;
}

function findEmailInUnknown(value: unknown): string | null {
  if (isEmail(value)) return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findEmailInUnknown(item);
      if (found) return found;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (/email/i.test(key) && isEmail(nested)) return String(nested).trim();
      const found = findEmailInUnknown(nested);
      if (found) return found;
    }
  }
  return null;
}

const EMAIL_KEYS = [
  'email',
  'user_email',
  'userEmail',
  'livefpl_email',
  'livefplEmail',
  'username',
];

/** Best-effort email for Freestar HEM. Rank itself has no signup form. */
export function findUserEmail(): string | null {
  if (typeof window === 'undefined') return null;
  const fromWindow = (window as Window & { __LIVEFPL_EMAIL__?: unknown }).__LIVEFPL_EMAIL__;
  if (isEmail(fromWindow)) return fromWindow.trim();

  const qaEmail = new URLSearchParams(window.location.search).get('fs_email');
  if (isEmail(qaEmail)) return qaEmail.trim();

  for (const key of EMAIL_KEYS) {
    const fromCookie = cookieValue(key);
    if (isEmail(fromCookie)) return fromCookie.trim();
  }

  const fromLocal = readStore(window.localStorage, EMAIL_KEYS);
  if (fromLocal) return fromLocal;
  const fromSession = readStore(window.sessionStorage, EMAIL_KEYS);
  if (fromSession) return fromSession;

  for (const row of document.cookie.split('; ')) {
    const eq = row.indexOf('=');
    if (eq < 0) continue;
    try {
      const value = decodeURIComponent(row.slice(eq + 1));
      if (isEmail(value)) return value.trim();
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Freestar hashed-email passthrough. Freestar hashes plaintext emails itself.
 * @see https://freestarhelp.zendesk.com/hc/en-us/articles/34498258990868-Hashed-Email-Passthrough
 */
export function enableFreestarHem(email: string | null = findUserEmail()): void {
  if (!email || !isEmail(email)) return;
  const normalized = email.trim().toLowerCase();
  window.freestar = window.freestar || ({} as NonNullable<Window['freestar']>);
  window.freestar.queue = window.freestar.queue || [];
  window.freestar.queue.push(() => {
    window.freestar?.identity?.setIdentity({ email: normalized });
  });
}
