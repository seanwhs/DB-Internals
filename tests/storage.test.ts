import { describe, expect, it } from 'vitest';
import {
  defaultProgress,
  evictOldest,
  loadProgress,
  saveProgress,
  type Progress,
} from '../src/lib/storage';

/**
 * §10 failure-mode taxonomy for persistence:
 *   unavailable storage → in-memory fallback;
 *   quota exceeded → evict oldest non-bookmarked progress, then degrade.
 */

class FakeStorage implements Storage {
  private map = new Map<string, string>();
  constructor(private failSet: 'never' | 'quota' | 'always' = 'never') {}
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.failSet === 'always') throw new DOMException('denied', 'SecurityError');
    if (this.failSet === 'quota') throw new DOMException('full', 'QuotaExceededError');
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
}

function progressWith(
  entries: Record<string, { completedAt?: string; bookmarked?: boolean; completed?: boolean; lastStep?: number }>,
): Progress {
  return {
    version: 1,
    engineLens: 'all',
    lessons: entries,
  };
}

describe('storage failure modes (§10)', () => {
  it('missing storage → default progress, non-persistent', () => {
    const res = loadProgress(undefined);
    expect(res.progress).toEqual(defaultProgress());
    expect(res.persistent).toBe(false);
    expect(saveProgress(undefined, defaultProgress())).toBe('unavailable');
  });

  it('corrupt JSON → default progress without throwing', () => {
    const store = new FakeStorage();
    store.setItem('dbinternals:v1:progress', '{not json');
    const res = loadProgress(store);
    expect(res.progress).toEqual(defaultProgress());
  });

  it('wrong schema version → default progress', () => {
    const store = new FakeStorage();
    store.setItem('dbinternals:v1:progress', JSON.stringify({ version: 99, lessons: {} }));
    expect(loadProgress(store).progress).toEqual(defaultProgress());
  });

  it('quota exceeded → saveProgress reports quota', () => {
    const store = new FakeStorage('quota');
    expect(saveProgress(store, defaultProgress())).toBe('quota');
  });

  it('blocked storage → saveProgress reports unavailable', () => {
    const store = new FakeStorage('always');
    expect(saveProgress(store, defaultProgress())).toBe('unavailable');
  });

  it('evictOldest drops the oldest non-bookmarked completed lesson', () => {
    const p = progressWith({
      'a-old': { completed: true, completedAt: '2026-01-01T00:00:00.000Z' },
      'b-new': { completed: true, completedAt: '2026-06-01T00:00:00.000Z' },
      'c-kept': { completed: true, completedAt: '2025-01-01T00:00:00.000Z', bookmarked: true },
      'd-wip': { lastStep: 2 },
    });
    const evicted = evictOldest(p);
    expect(evicted).not.toBeNull();
    expect(Object.keys(evicted?.lessons ?? {}).sort()).toEqual(['b-new', 'c-kept', 'd-wip']);
  });

  it('evictOldest returns null when nothing is evictable', () => {
    const p = progressWith({
      'only': { completed: true, completedAt: '2026-01-01T00:00:00.000Z', bookmarked: true },
      'wip': { lastStep: 1 },
    });
    expect(evictOldest(p)).toBeNull();
  });
});
