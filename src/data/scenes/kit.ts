import type {
  Callout,
  NodeState,
  SceneEdge,
  SceneNode,
  SceneNodeCell,
  SceneSpec,
  SceneToken,
} from '../types';

/**
 * Scene construction kit — tiny pure helpers so scene builders stay explicit,
 * deterministic object literals (guardrail: determinism over cleverness).
 * These helpers draw from no random sources and read no clock/locale APIs —
 * every value comes from the caller (invariant I7).
 */

export interface NodeInput {
  id: string;
  kind: SceneNode['kind'];
  label: string;
  sublabel?: string | undefined;
  x: number;
  y: number;
  width: number;
  height: number;
  state?: NodeState | undefined;
  cells?: SceneNodeCell[] | undefined;
}

export function node(input: NodeInput): SceneNode {
  const { sublabel, state, cells, ...rest } = input;
  return {
    ...rest,
    ...(sublabel !== undefined ? { sublabel } : {}),
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  };
}

export interface EdgeInput {
  id: string;
  from: string;
  to: string;
  kind: SceneEdge['kind'];
  label?: string | undefined;
  state?: SceneEdge['state'] | undefined;
}

export function edge(input: EdgeInput): SceneEdge {
  const { label, state, ...rest } = input;
  return {
    ...rest,
    ...(label !== undefined ? { label } : {}),
    ...(state !== undefined ? { state } : {}),
  };
}

export interface TokenInput {
  id: string;
  label: string;
  x: number;
  y: number;
  kind: SceneToken['kind'];
  state?: SceneToken['state'] | undefined;
}

export function token(input: TokenInput): SceneToken {
  const { state, ...rest } = input;
  return {
    ...rest,
    ...(state !== undefined ? { state } : {}),
  };
}

export function cell(
  key: string,
  val?: string | undefined,
  state?: NodeState | undefined,
): SceneNodeCell {
  return {
    key,
    ...(val !== undefined ? { val } : {}),
    ...(state !== undefined ? { state } : {}),
  };
}

export function callout(text: string, tone: Callout['tone'], x: number, y: number): Callout {
  return { x, y, text, tone };
}

/** Strip undefined properties so exactOptionalPropertyTypes stays honest in patches. */
function cleanPatch<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

export type NodePatch = Partial<Omit<SceneNode, 'id'>>;

/** Apply per-node patches to a base node list; nodes without a patch pass through unchanged. */
export function patched(
  base: readonly SceneNode[],
  updates: Array<readonly [string, NodePatch]>,
): SceneNode[] {
  const map = new Map(updates);
  return base.map((nd) => {
    const p = map.get(nd.id);
    return p ? { ...nd, ...cleanPatch(p) } : nd;
  });
}

export interface SceneInput {
  viewBox: [number, number];
  nodes: SceneNode[];
  edges: SceneEdge[];
  tokens?: SceneToken[] | undefined;
  callout?: Callout | undefined;
  removedNodes?: string[] | undefined;
}

/** Assemble a SceneSpec, dropping undefined optional fields. */
export function scene(input: SceneInput): SceneSpec {
  const { tokens, callout, removedNodes, ...rest } = input;
  return {
    ...rest,
    ...(tokens !== undefined ? { tokens } : {}),
    ...(callout !== undefined ? { callout } : {}),
    ...(removedNodes !== undefined ? { removedNodes } : {}),
  };
}
