import type { LensFilter } from '../data/types';

/**
 * Safe localStorage wrapper (schema-versioned) implementing the §10 failure
 * modes: unavailable storage → in-memory fallback + one-time toast;
 * quota exceeded → evict oldest non-bookmarked progress, then degrade.
 */

export interface LessonProgress {
  lastStep?: number;
  completed?: boolean;
  completedAt?: string;
  bookmarked?: boolean;
}

export interface Progress {
  version: 1;
  lessons: Record<string, LessonProgress>;
  engineLens: LensFilter;
}

export const PROGRESS_KEY = 'dbinternals:v1:progress';
export const THEME_KEY = 'dbinternals:v1:theme';

export function defaultProgress(): Progress {
  return { version: 1, lessons: {}, engineLens: 'all' };
}

export function safeLocalStorage(): Storage | undefined {
  try {
    if (typeof window === 'undefined') return undefined;
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function storageAvailable(): boolean {
  const store = safeLocalStorage();
  if (!store) return false;
  try {
    const probe = '__dbi_probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

function isProgress(value: unknown): value is Progress {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.version === 1 && typeof v.lessons === 'object' && v.lessons !== null;
}

export function loadProgress(store: Storage | undefined): { progress: Progress; persistent: boolean } {
  if (!store) return { progress: defaultProgress(), persistent: false };
  try {
    const raw = store.getItem(PROGRESS_KEY);
    if (!raw) return { progress: defaultProgress(), persistent: true };
    const parsed: unknown = JSON.parse(raw);
    if (isProgress(parsed)) return { progress: parsed, persistent: true };
    return { progress: defaultProgress(), persistent: true };
  } catch {
    return { progress: defaultProgress(), persistent: false };
  }
}

export type SaveResult = 'ok' | 'unavailable' | 'quota';

function isQuotaError(err: unknown): boolean {
  if (typeof DOMException === 'function' && err instanceof DOMException) {
    return err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22;
  }
  return false;
}

export function saveProgress(store: Storage | undefined, progress: Progress): SaveResult {
  if (!store) return 'unavailable';
  try {
    store.setItem(PROGRESS_KEY, JSON.stringify(progress));
    return 'ok';
  } catch (err) {
    return isQuotaError(err) ? 'quota' : 'unavailable';
  }
}

/**
 * Quota failure mode (§10): drop the oldest non-bookmarked completed lesson.
 * Pure — returns null when nothing is evictable.
 */
export function evictOldest(progress: Progress): Progress | null {
  const entries = Object.entries(progress.lessons).filter(
    ([, p]) => !p.bookmarked && typeof p.completedAt === 'string',
  );
  if (entries.length === 0) return null;
  entries.sort((a, b) => (a[1].completedAt ?? '').localeCompare(b[1].completedAt ?? ''));
  const oldestId = entries[0]?.[0];
  if (oldestId === undefined) return null;
  const lessons = { ...progress.lessons };
  delete lessons[oldestId];
  return { ...progress, lessons };
}

export function loadTheme(store: Storage | undefined): 'light' | 'dark' | null {
  if (!store) return null;
  try {
    const v = store.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

export function saveTheme(store: Storage | undefined, theme: 'light' | 'dark'): void {
  if (!store) return;
  try {
    store.setItem(THEME_KEY, theme);
  } catch {
    /* storage unavailable — theme just won't persist */
  }
}
