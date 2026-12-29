import { schemaDesign } from '../src/data/tracks/schema-design';
import { queryMechanics } from '../src/data/tracks/query-mechanics';
import { concurrencyReliability } from '../src/data/tracks/concurrency-reliability';
import type { Lesson, Track } from '../src/data/types';

export const ALL_TRACKS: Track[] = [schemaDesign, queryMechanics, concurrencyReliability];

export const ALL_LESSONS: Lesson[] = ALL_TRACKS.flatMap((t) =>
  t.courses.flatMap((c) => c.chapters.flatMap((ch) => ch.lessons)),
);

export function lessonById(id: string): Lesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}
