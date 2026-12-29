import { describe, expect, it } from 'vitest';
import { ALL_LESSONS } from './helpers';

const OFFICIAL_DOC_HOSTS = ['postgresql.org', 'dev.mysql.com', 'sqlite.org'];

/**
 * Gate V7 — Source grounding: every lesson cites >=2 primary sources
 * (>=1 official engine doc), and every engineNote's engine is grounded in
 * at least one source's engine scope. Notes may also pin a sourceId that
 * must exist in the lesson's source list.
 */
describe('source grounding (V7)', () => {
  it('every lesson has >= 2 sources, including >= 1 official engine doc', () => {
    for (const lesson of ALL_LESSONS) {
      expect(
        lesson.sources.length,
        `${lesson.id}: needs >= 2 sources`,
      ).toBeGreaterThanOrEqual(2);
      const official = lesson.sources.filter((s) =>
        OFFICIAL_DOC_HOSTS.some((host) => s.url.includes(host)),
      );
      expect(
        official.length,
        `${lesson.id}: needs >= 1 official engine doc`,
      ).toBeGreaterThanOrEqual(1);
    }
  });

  it('every engine note is grounded in a source with the matching engine scope', () => {
    for (const lesson of ALL_LESSONS) {
      const scopes = new Set(lesson.sources.flatMap((s) => s.engines ?? []));
      const sourceIds = new Set(lesson.sources.map((s) => s.id));
      for (const step of lesson.steps) {
        for (const note of step.engineNotes ?? []) {
          expect(
            scopes.has(note.engine),
            `${lesson.id} step ${step.id}: engine '${note.engine}' not covered by lesson sources`,
          ).toBe(true);
          if (note.sourceId) {
            expect(
              sourceIds.has(note.sourceId),
              `${lesson.id} step ${step.id}: sourceId '${note.sourceId}' not in lesson.sources`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it('source ids are unique and well-formed', () => {
    for (const lesson of ALL_LESSONS) {
      const ids = lesson.sources.map((s) => s.id);
      expect(new Set(ids).size, `${lesson.id}: duplicate source ids`).toBe(ids.length);
      for (const s of lesson.sources) {
        expect(s.url.startsWith('https://'), `${lesson.id}: ${s.id} url`).toBe(true);
        expect(/^\d{4}-\d{2}-\d{2}$/.test(s.accessedAt), `${lesson.id}: ${s.id} accessedAt`).toBe(true);
      }
    }
  });
});
