import type { Lesson, Track, TrackId } from '../types';

/**
 * Track registry — track modules (lesson content, scenes, snippets) are
 * lazy-loaded so the initial bundle carries only catalog metadata.
 */

const loaders: Record<TrackId, () => Promise<Track>> = {
  'schema-design': () => import('./schema-design').then((m) => m.schemaDesign),
  'query-mechanics': () => import('./query-mechanics').then((m) => m.queryMechanics),
  'concurrency-reliability': () => import('./concurrency-reliability').then((m) => m.concurrencyReliability),
};

export const TRACK_IDS = Object.keys(loaders) as TrackId[];

export async function getTrack(id: TrackId): Promise<Track> {
  return loaders[id]();
}

export async function allTracks(): Promise<Track[]> {
  return Promise.all(TRACK_IDS.map((id) => getTrack(id)));
}

export function lessonsOf(track: Track): Lesson[] {
  return track.courses.flatMap((c) => c.chapters.flatMap((ch) => ch.lessons));
}

export async function getLesson(id: string): Promise<Lesson | undefined> {
  for (const trackId of TRACK_IDS) {
    const track = await getTrack(trackId);
    const found = lessonsOf(track).find((l) => l.id === id);
    if (found) return found;
  }
  return undefined;
}
