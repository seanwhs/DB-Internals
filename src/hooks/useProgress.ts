import { useSyncExternalStore } from 'react';
import type { LensFilter } from '../data/types';
import {
  defaultProgress,
  evictOldest,
  loadProgress,
  safeLocalStorage,
  saveProgress,
  type Progress,
} from '../lib/storage';
import { toast } from '../lib/toast';

/**
 * Progress store: versioned localStorage with in-memory degradation (§10)
 * and a one-time toast when persistence is unavailable. Consumers subscribe
 * via useSyncExternalStore.
 */

const PERSIST_TOAST = 'Progress won\u2019t persist in this browser.';

let state: Progress = defaultProgress();
let persistWarned = false;
const listeners = new Set<() => void>();

function warnOnce(): void {
  if (!persistWarned) {
    persistWarned = true;
    toast(PERSIST_TOAST);
  }
}

function init(): void {
  const res = loadProgress(safeLocalStorage());
  state = res.progress;
  if (!res.persistent) warnOnce();
}
init();

function persist(): void {
  const store = safeLocalStorage();
  let result = saveProgress(store, state);
  if (result === 'quota') {
    const evicted = evictOldest(state);
    if (evicted) {
      state = evicted;
      result = saveProgress(store, state);
    }
    if (result === 'quota') {
      warnOnce();
      return;
    }
  }
  if (result === 'unavailable') warnOnce();
}

function commit(next: Progress): void {
  state = next;
  persist();
  for (const l of listeners) l();
}

const store = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get(): Progress {
    return state;
  },
};

export function useProgress(): Progress {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** Snapshot read outside React render (e.g., computing an initial step). */
export function getProgressSnapshot(): Progress {
  return state;
}

export const progressActions = {
  setLastStep(lessonId: string, step: number): void {
    const cur = state.lessons[lessonId] ?? {};
    if (cur.lastStep === step) return;
    commit({ ...state, lessons: { ...state.lessons, [lessonId]: { ...cur, lastStep: step } } });
  },
  setCompleted(lessonId: string): void {
    const cur = state.lessons[lessonId] ?? {};
    if (cur.completed) return;
    // ISO timestamp per spec — deliberately NOT a scene builder (I7 applies to scenes).
    commit({
      ...state,
      lessons: { ...state.lessons, [lessonId]: { ...cur, completed: true, completedAt: new Date().toISOString() } },
    });
  },
  toggleBookmark(lessonId: string): void {
    const cur = state.lessons[lessonId] ?? {};
    commit({ ...state, lessons: { ...state.lessons, [lessonId]: { ...cur, bookmarked: !cur.bookmarked } } });
  },
  setLens(lens: LensFilter): void {
    if (state.engineLens === lens) return;
    commit({ ...state, engineLens: lens });
  },
  resetLesson(lessonId: string): void {
    if (!(lessonId in state.lessons)) return;
    const lessons = { ...state.lessons };
    delete lessons[lessonId];
    commit({ ...state, lessons });
  },
};
