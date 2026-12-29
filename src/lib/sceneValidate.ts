import type { DiagramStep, SceneSpec } from '../data/types';

/**
 * Scene invariant checks (§3.1). Violations are surfaced by tests (V3) and
 * by a dev-only console error; they never crash production rendering.
 *   I1 unique ids · I2 edge endpoints resolve · I3 node bounds ·
 *   I5 token bounds · I6 node superset across steps (removedNodes honored)
 *   I4/I7 are enforced by the type system and a source-scan test respectively.
 */
export function validateScene(scene: SceneSpec): string[] {
  const errors: string[] = [];
  const [vw, vh] = scene.viewBox;
  const nodeIds = new Set<string>();

  for (const n of scene.nodes) {
    if (nodeIds.has(n.id)) errors.push(`I1: duplicate node id '${n.id}'`);
    nodeIds.add(n.id);
    if (n.x < 0 || n.y < 0 || n.x + n.width > vw || n.y + n.height > vh) {
      errors.push(`I3: node '${n.id}' (${n.x},${n.y},w=${n.width},h=${n.height}) exceeds viewBox ${vw}x${vh}`);
    }
  }

  const edgeIds = new Set<string>();
  for (const e of scene.edges) {
    if (edgeIds.has(e.id)) errors.push(`I1: duplicate edge id '${e.id}'`);
    edgeIds.add(e.id);
    if (!nodeIds.has(e.from)) errors.push(`I2: edge '${e.id}' references missing node '${e.from}'`);
    if (!nodeIds.has(e.to)) errors.push(`I2: edge '${e.id}' references missing node '${e.to}'`);
  }

  const tokenIds = new Set<string>();
  for (const t of scene.tokens ?? []) {
    if (tokenIds.has(t.id)) errors.push(`I1: duplicate token id '${t.id}'`);
    tokenIds.add(t.id);
    if (t.x < 0 || t.y < 0 || t.x > vw || t.y > vh) {
      errors.push(`I5: token '${t.id}' (${t.x},${t.y}) exceeds viewBox ${vw}x${vh}`);
    }
  }

  return errors;
}

/** I6: node ids in step n+1 must be a superset of step n minus declared removals. */
export function validateLessonProgression(steps: readonly DiagramStep[]): string[] {
  const errors: string[] = [];
  let prevIds = new Set<string>();
  steps.forEach((step, i) => {
    const removed = new Set(step.scene.removedNodes ?? []);
    for (const id of prevIds) {
      if (!removed.has(id) && !step.scene.nodes.some((n) => n.id === id)) {
        errors.push(`I6: step ${i + 1} (${step.id}) dropped node '${id}' without declaring removedNodes`);
      }
    }
    prevIds = new Set(step.scene.nodes.map((n) => n.id));
  });
  return errors;
}

/** Deterministic, key-sorted JSON — snapshots (V6) compare this byte-for-byte. */
export function serializeScene(scene: SceneSpec): string {
  return JSON.stringify(sortKeysDeep(scene));
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      out[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}
