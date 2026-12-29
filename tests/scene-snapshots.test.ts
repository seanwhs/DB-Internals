import { describe, expect, it } from 'vitest';
import { serializeScene } from '../src/lib/sceneValidate';
import { ALL_LESSONS } from './helpers';

/**
 * Gate V6 — Determinism snapshots: for every (lesson, step) the serialized
 * SceneSpec is byte-identical across machines and sessions. Snapshots are
 * committed; any content change must intentionally update them in the same PR.
 */
describe('scene determinism snapshots (V6)', () => {
  for (const lesson of ALL_LESSONS) {
    describe(lesson.id, () => {
      lesson.steps.forEach((step, i) => {
        it(`step ${i + 1} (${step.id}) renders a stable SceneSpec`, () => {
          expect(serializeScene(step.scene)).toMatchSnapshot();
        });
      });
    });
  }
});
