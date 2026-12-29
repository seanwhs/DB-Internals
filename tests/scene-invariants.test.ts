import { describe, expect, it } from 'vitest';
import { validateLessonProgression, validateScene } from '../src/lib/sceneValidate';
import { ALL_LESSONS } from './helpers';

/**
 * Gate V3 — Scene invariants (§3.1):
 *   I1 unique ids · I2 edge endpoints resolve · I3 node bounds ·
 *   I5 token bounds · I6 node superset across steps (removedNodes honored).
 *   (I4 is compile-time; I7 is enforced by content-integrity's source scan.)
 */
describe('scene invariants (V3)', () => {
  it('every scene of every lesson satisfies I1–I5', () => {
    const problems: string[] = [];
    for (const lesson of ALL_LESSONS) {
      lesson.steps.forEach((step, i) => {
        for (const err of validateScene(step.scene)) {
          problems.push(`${lesson.id} step ${i + 1} (${step.id}): ${err}`);
        }
      });
    }
    expect(problems).toEqual([]);
  });

  it('node ids form a superset chain across steps (I6), honoring removedNodes', () => {
    const problems: string[] = [];
    for (const lesson of ALL_LESSONS) {
      for (const err of validateLessonProgression(lesson.steps)) {
        problems.push(`${lesson.id}: ${err}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
