/**
 * Typed content model for DB Internals.
 *
 * SceneSpec is a strict, discriminated DSL: invalid diagram states should
 * fail at compile time (union types) and at test time (src/lib/sceneValidate.ts).
 * Scene builders are pure functions of their inputs — no Math.random,
 * Date.now or locale-dependent APIs (invariant I7).
 */

export type Beat = 'problem' | 'technique' | 'insight' | 'case' | 'recap';
export type EngineId = 'postgres' | 'mysql-innodb' | 'sqlite';
export type TrackId = 'schema-design' | 'query-mechanics' | 'concurrency-reliability';
export type LensFilter = 'all' | EngineId;

export interface Callout {
  x: number;
  y: number;
  text: string;
  tone: 'info' | 'warn' | 'error' | 'ok';
}

export const BEAT_ORDER = ['problem', 'technique', 'insight', 'case', 'recap'] as const satisfies readonly Beat[];

export const BEAT_META: Record<Beat, { label: string; tone: Callout['tone'] }> = {
  problem: { label: 'Problem', tone: 'warn' },
  technique: { label: 'Technique', tone: 'info' },
  insight: { label: 'Insight', tone: 'ok' },
  case: { label: 'Case', tone: 'error' },
  recap: { label: 'Recap', tone: 'ok' },
};

export type NodeState =
  | 'idle'
  | 'active'
  | 'mutated'
  | 'locked'
  | 'conflict'
  | 'dead'
  | 'hit'
  | 'spill';

export interface SceneNodeCell {
  key: string;
  val?: string;
  state?: NodeState;
}

export interface SceneNode {
  /** Stable across steps so CSS transitions can glide elements between coordinates. */
  id: string;
  kind:
    | 'table'
    | 'page'
    | 'row'
    | 'index-node'
    | 'lock'
    | 'wal-record'
    | 'buffer'
    | 'disk'
    | 'txn';
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  state?: NodeState;
  cells?: SceneNodeCell[];
}

export interface SceneEdge {
  id: string;
  /** SceneNode.id of the source node. */
  from: string;
  /** SceneNode.id of the target node. */
  to: string;
  kind: 'pointer' | 'fk' | 'wait-for' | 'spill' | 'wal-append' | 'sibling';
  label?: string;
  state?: 'idle' | 'active' | 'conflict' | 'dashed';
}

export interface SceneToken {
  id: string;
  label: string;
  x: number;
  y: number;
  kind: 'query' | 'read' | 'write' | 'lock-req' | 'flush';
  state?: 'moving' | 'waiting' | 'blocked' | 'done';
}

export interface SceneSpec {
  viewBox: [number, number];
  nodes: SceneNode[];
  edges: SceneEdge[];
  tokens?: SceneToken[];
  callout?: Callout;
  /**
   * Invariant I6 structural transition: node ids explicitly removed at this
   * step. The lesson-level superset check (sceneValidate) ignores them.
   */
  removedNodes?: string[];
}

export interface MetricDelta {
  ioReads?: number;
  rowsScanned?: number;
  pageSplits?: number;
  lockWaits?: number;
  walBytes?: number;
  tempSpillMb?: number;
}

export interface EngineNote {
  engine: EngineId;
  summary: string;
  diffDetail?: string;
  /** Optional source id that grounds this note; must exist in lesson.sources. */
  sourceId?: string;
}

export interface DiagramStep {
  id: string;
  beat: Beat;
  label: string;
  description: string;
  codeRef?: { snippetId: string; highlightLines: number[] };
  metrics?: MetricDelta;
  engineNotes?: EngineNote[];
  scene: SceneSpec;
}

export interface SourceLink {
  id: string;
  title: string;
  authorOrOrg: string;
  url: string;
  pagesOrSection?: string;
  /** ISO date (YYYY-MM-DD) the source was last consulted. */
  accessedAt: string;
  /** Engine scopes this source grounds claims for (V7 source-grounding gate). */
  engines?: EngineId[];
}

export interface CheckpointQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  difficulty: 'foundational' | 'intermediate' | 'advanced';
  prereqs?: string[];
  /** Explicitly-marked stub lessons may be compact but must still render a valid 5-beat arc. */
  stub?: boolean;
  keywords?: string[];
  snippets: Record<string, { lang: 'sql' | 'text'; title: string; code: string }>;
  steps: DiagramStep[];
  sources: SourceLink[];
  checkpointQuestion?: CheckpointQuestion;
}

export interface Chapter {
  id: string;
  title: string;
  lessons: Lesson[];
}

export interface Course {
  id: string;
  title: string;
  track: TrackId;
  blurb: string;
  chapters: Chapter[];
  motif: string;
}

export interface Track {
  id: TrackId;
  title: string;
  summary: string;
  courses: Course[];
}

export const METRIC_LABELS: Record<keyof MetricDelta, { label: string; suffix?: string }> = {
  ioReads: { label: 'I/O Reads' },
  pageSplits: { label: 'Page Splits' },
  rowsScanned: { label: 'Rows Scanned' },
  lockWaits: { label: 'Lock Waits' },
  walBytes: { label: 'WAL Bytes' },
  tempSpillMb: { label: 'Temp Spill', suffix: 'MB' },
};

export const METRIC_ORDER = [
  'ioReads',
  'pageSplits',
  'rowsScanned',
  'lockWaits',
  'walBytes',
  'tempSpillMb',
] as const satisfies readonly (keyof MetricDelta)[];
