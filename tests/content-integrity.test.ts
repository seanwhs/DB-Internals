import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BEAT_ORDER } from '../src/data/types';
import { CATALOG } from '../src/data/catalog';
import { ALL_LESSONS, ALL_TRACKS } from './helpers';

const EXEMPLARS = ['btree-split', 'join-spill', 'deadlock-cycle', 'wal-recovery', 'write-skew-ssi'];

/** Gate V4 + content integrity: beats, snippets, catalog consistency, I7 scan. */
describe('beat coverage & arc order (V4)', () => {
  it('every lesson has all 5 beats, each in order', () => {
    for (const lesson of ALL_LESSONS) {
      const beats = lesson.steps.map((s) => s.beat);
      let prevIdx = -1;
      let stepNo = 0;
      for (const beat of beats) {
        stepNo += 1;
        const idx = BEAT_ORDER.indexOf(beat);
        expect(idx, `${lesson.id} step ${stepNo}: known beat`).toBeGreaterThanOrEqual(0);
        expect(idx, `${lesson.id} step ${stepNo}: beats must be non-decreasing`).toBeGreaterThanOrEqual(prevIdx);
        prevIdx = idx;
      }
      for (const beat of BEAT_ORDER) {
        expect(beats, `${lesson.id}: missing beat '${beat}'`).toContain(beat);
      }
    }
  });

  it('exemplar lessons have >= 10 steps; compact lessons >= 5', () => {
    for (const lesson of ALL_LESSONS) {
      if (EXEMPLARS.includes(lesson.id)) {
        expect(lesson.steps.length, `${lesson.id} steps`).toBeGreaterThanOrEqual(10);
        expect(lesson.stub).toBeFalsy();
      } else {
        expect(lesson.steps.length, `${lesson.id} steps`).toBeGreaterThanOrEqual(5);
      }
    }
  });
});

describe('snippet & codeRef integrity', () => {
  it('every codeRef points at an existing snippet with in-bounds highlight lines', () => {
    for (const lesson of ALL_LESSONS) {
      lesson.steps.forEach((step, i) => {
        const ref = step.codeRef;
        if (!ref) return;
        const snippet = lesson.snippets[ref.snippetId];
        expect(snippet, `${lesson.id} step ${i + 1}: unknown snippetId '${ref.snippetId}'`).toBeTruthy();
        if (!snippet) return;
        const lineCount = snippet.code.split('\n').length;
        for (const line of ref.highlightLines) {
          expect(line, `${lesson.id} step ${i + 1}: highlight line ${line} out of range`).toBeGreaterThanOrEqual(0);
          expect(line, `${lesson.id} step ${i + 1}: highlight line ${line} out of range`).toBeLessThan(lineCount);
        }
        expect(ref.highlightLines.length, `${lesson.id} step ${i + 1}: empty highlightLines`).toBeGreaterThan(0);
      });
    }
  });

  it('checkpoint questions have a valid correct index', () => {
    for (const lesson of ALL_LESSONS) {
      const q = lesson.checkpointQuestion;
      if (!q) continue;
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(q.options.length);
    }
  });
});

describe('catalog consistency', () => {
  it('catalog matches the actual track data', () => {
    const actualIds = ALL_LESSONS.map((l) => l.id).sort();
    const catalogIds = CATALOG.map((l) => l.id).sort();
    expect(catalogIds).toEqual(actualIds);

    for (const entry of CATALOG) {
      const lesson = ALL_LESSONS.find((l) => l.id === entry.id);
      expect(lesson, `catalog entry ${entry.id} has no lesson`).toBeTruthy();
      if (!lesson) continue;
      expect(lesson.title).toBe(entry.title);
      expect(lesson.minutes).toBe(entry.minutes);
      expect(lesson.difficulty).toBe(entry.difficulty);
      expect(Boolean(lesson.stub)).toBe(entry.stub);
      const containingCourse = ALL_TRACKS.flatMap((t) => t.courses).find((c) => c.id === entry.courseId);
      expect(containingCourse, `${entry.id}: courseId '${entry.courseId}' not found`).toBeTruthy();
      const containingChapter = containingCourse?.chapters.find((ch) => ch.id === entry.chapterId);
      expect(containingChapter, `${entry.id}: chapterId '${entry.chapterId}' not found`).toBeTruthy();
      expect(containingChapter?.lessons.some((l) => l.id === entry.id)).toBe(true);
    }
  });
});

describe('determinism source scan (I7)', () => {
  it('scene builders and lesson data never call nondeterministic APIs', () => {
    const dirs = ['src/data/scenes', 'src/data/tracks'];
    const forbidden = [/Math\.random/, /Date\.now/, /performance\.now/, /\bnew Date\(/, /toLocaleString/, /toLocaleDateString/];
    const offenders: string[] = [];
    for (const dir of dirs) {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.ts')) continue;
        const text = readFileSync(join(dir, file), 'utf8');
        for (const rx of forbidden) {
          if (rx.test(text)) offenders.push(`${dir}/${file}: matches ${rx}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
