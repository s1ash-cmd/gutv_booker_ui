import { readSession } from "./authApi";

type CacheEntry<T> = {
  data: T;
  fetchedAt: number;
  freshUntil: number;
};

type PersistedCacheEntry<T> = {
  scope: string;
  data: T;
  fetchedAt: number;
};

type PeekOptions = {
  staleMaxAgeMs?: number;
  persist?: boolean;
};

const MAX_CACHE_ENTRIES = 200;
const DEFAULT_STALE_MS = 5 * 60 * 1000;
const STORAGE_PREFIX = "gutv-booker:qcache:";

let activeScope: string | null = null;
const entries = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function getSessionStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function clearPersisted(prefix?: string) {
  const storage = getSessionStorage();
  if (!storage) return;
  const fullPrefix = prefix ? `${STORAGE_PREFIX}${prefix}` : STORAGE_PREFIX;
  try {
    for (let index = storage.length - 1; index >= 0; index--) {
      const storageKey = storage.key(index);
      if (storageKey?.startsWith(fullPrefix)) {
        storage.removeItem(storageKey);
      }
    }
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}

function writePersisted<T>(
  key: string,
  scope: string,
  data: T,
  fetchedAt: number,
) {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    const payload: PersistedCacheEntry<T> = { scope, data, fetchedAt };
    storage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore quota or serialization errors; in-memory cache still works.
  }
}

function readPersisted<T>(
  key: string,
  scope: string,
  staleMaxAgeMs: number,
): CacheEntry<T> | null {
  const storage = getSessionStorage();
  if (!storage) return null;
  const storageKey = `${STORAGE_PREFIX}${key}`;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedCacheEntry<T>> | null;
    if (
      !parsed ||
      parsed.scope !== scope ||
      typeof parsed.fetchedAt !== "number" ||
      !("data" in parsed)
    ) {
      storage.removeItem(storageKey);
      return null;
    }
    if (Date.now() - parsed.fetchedAt > staleMaxAgeMs) {
      storage.removeItem(storageKey);
      return null;
    }
    // Cold-hydrated entries always trigger background revalidation so reloads stay fresh.
    return {
      data: parsed.data as T,
      fetchedAt: parsed.fetchedAt,
      freshUntil: 0,
    };
  } catch {
    try {
      storage.removeItem(storageKey);
    } catch {
      // Ignore cleanup failures.
    }
    return null;
  }
}

function getSessionScope(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const session = readSession();
    return session.signedIn
      ? `auth:${session.sessionId ?? "legacy"}`
      : `anon:${session.sessionId ?? "none"}`;
  } catch {
    return "anon:none";
  }
}

function pruneMismatchedPersisted(currentScope: string) {
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    for (let index = storage.length - 1; index >= 0; index--) {
      const storageKey = storage.key(index);
      if (!storageKey?.startsWith(STORAGE_PREFIX)) continue;
      const raw = storage.getItem(storageKey);
      if (!raw) {
        storage.removeItem(storageKey);
        continue;
      }
      try {
        const parsed = JSON.parse(raw) as { scope?: unknown } | null;
        if (!parsed || parsed.scope !== currentScope) {
          storage.removeItem(storageKey);
        }
      } catch {
        storage.removeItem(storageKey);
      }
    }
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}

function ensureCurrentScope(): string {
  const scope = getSessionScope();
  if (activeScope === null) {
    pruneMismatchedPersisted(scope);
  } else if (activeScope !== scope) {
    entries.clear();
    inflight.clear();
    clearPersisted();
  }
  activeScope = scope;
  return scope;
}

function evictOverflow() {
  while (entries.size > MAX_CACHE_ENTRIES) {
    const oldestKey = entries.keys().next().value;
    if (oldestKey === undefined) break;
    entries.delete(oldestKey);
  }
}

export const queryCache = {
  peek<T>(
    key: string,
    staleMaxAgeOrOptions?: number | PeekOptions,
  ): { data: T; fresh: boolean } | null {
    if (typeof window === "undefined") return null;
    const scope = ensureCurrentScope();
    const staleMaxAgeMs =
      typeof staleMaxAgeOrOptions === "number"
        ? staleMaxAgeOrOptions
        : (staleMaxAgeOrOptions?.staleMaxAgeMs ?? DEFAULT_STALE_MS);
    const persist =
      typeof staleMaxAgeOrOptions === "object" &&
      staleMaxAgeOrOptions?.persist === true;

    let entry = entries.get(key) as CacheEntry<T> | undefined;
    if (!entry && persist) {
      const hydrated = readPersisted<T>(key, scope, staleMaxAgeMs);
      if (hydrated) {
        entries.set(key, hydrated);
        evictOverflow();
        entry = hydrated;
      }
    }
    if (!entry) return null;
    const now = Date.now();
    if (now - entry.fetchedAt > staleMaxAgeMs) {
      entries.delete(key);
      if (persist) clearPersisted(key);
      return null;
    }
    return {
      data: entry.data,
      fresh: now <= entry.freshUntil,
    };
  },

  set<T>(key: string, data: T, ttlMs: number, options?: { persist?: boolean }) {
    if (typeof window === "undefined") return;
    const scope = ensureCurrentScope();
    const now = Date.now();
    entries.delete(key);
    entries.set(key, {
      data,
      fetchedAt: now,
      freshUntil: now + ttlMs,
    });
    evictOverflow();
    if (options?.persist) {
      writePersisted(key, scope, data, now);
    }
  },

  getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: { ttlMs: number; force?: boolean; persist?: boolean },
  ): Promise<T> {
    const scope = ensureCurrentScope();
    if (!options.force) {
      const existing = entries.get(key) as CacheEntry<T> | undefined;
      if (existing && Date.now() <= existing.freshUntil) {
        return Promise.resolve(existing.data);
      }
      const pending = inflight.get(key) as Promise<T> | undefined;
      if (pending) return pending;
    }

    const request = fetcher().then((data) => {
      if (getSessionScope() === scope) {
        const now = Date.now();
        entries.delete(key);
        entries.set(key, {
          data,
          fetchedAt: now,
          freshUntil: now + options.ttlMs,
        });
        evictOverflow();
        if (options.persist) {
          writePersisted(key, scope, data, now);
        }
      }
      return data;
    });

    inflight.set(key, request);
    const cleanup = () => {
      if (inflight.get(key) === request) {
        inflight.delete(key);
      }
    };
    request.then(cleanup, cleanup);
    return request;
  },

  invalidate(prefix?: string) {
    ensureCurrentScope();
    clearPersisted(prefix);
    if (!prefix) {
      entries.clear();
      inflight.clear();
      return;
    }
    for (const key of entries.keys()) {
      if (key.startsWith(prefix)) entries.delete(key);
    }
    for (const key of inflight.keys()) {
      if (key.startsWith(prefix)) inflight.delete(key);
    }
  },
};

export function invalidateEquipmentCaches() {
  queryCache.invalidate("equipment:");
  queryCache.invalidate("presets:");
  queryCache.invalidate("dashboard:");
}

export function invalidatePresetCaches() {
  queryCache.invalidate("presets:");
}

export function invalidateBookingCaches() {
  queryCache.invalidate("booking:");
  queryCache.invalidate("calendar:");
  queryCache.invalidate("dashboard:");
}

export function invalidateUserCaches() {
  queryCache.invalidate("users:");
  queryCache.invalidate("dashboard:");
}
