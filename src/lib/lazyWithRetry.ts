import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const RELOAD_STORAGE_PREFIX = 'vinclub:lazy-reload:';
const RELOAD_COOLDOWN_MS = 20_000;

function isChunkLoadFailure(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /Outdated Optimize Dep/i.test(msg) ||
    /ChunkLoadError/i.test(msg)
  );
}

function tryGuardedReloadOnce(moduleKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storageKey = `${RELOAD_STORAGE_PREFIX}${moduleKey}`;
    const lastReloadRaw = window.sessionStorage.getItem(storageKey);
    const lastReloadAt = lastReloadRaw ? Number(lastReloadRaw) : 0;
    const now = Date.now();
    if (Number.isFinite(lastReloadAt) && now - lastReloadAt < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(storageKey, String(now));
    if (typeof window.caches !== 'undefined') {
      void window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
        .catch(() => undefined)
        .finally(() => {
          window.location.reload();
        });
      return true;
    }
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  moduleKey: string,
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (firstError) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      try {
        return await importer();
      } catch (secondError) {
        if (isChunkLoadFailure(secondError) && tryGuardedReloadOnce(moduleKey)) {
          return new Promise<{ default: T }>(() => {});
        }
        throw secondError;
      }
    }
  });
}
