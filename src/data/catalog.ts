import type { TrackId } from './types';

/**
 * Static catalog metadata for the home page, command palette and route
 * guards. The full track modules (with scenes, steps and snippets) are
 * lazy-loaded via src/data/tracks/index.ts. tests/content-integrity.test.ts
 * asserts this catalog stays consistent with the real track data.
 */

export type LessonDifficulty = 'foundational' | 'intermediate' | 'advanced';

export interface CatalogLesson {
  id: string;
  title: string;
  minutes: number;
  difficulty: LessonDifficulty;
  trackId: TrackId;
  courseId: string;
  chapterId: string;
  stub: boolean;
  keywords: string[];
}

export interface CatalogTrack {
  id: TrackId;
  title: string;
  summary: string;
}

export interface CatalogCourse {
  id: string;
  trackId: TrackId;
  title: string;
  blurb: string;
  motif: string;
}

export const TRACK_META: CatalogTrack[] = [
  {
    id: 'schema-design',
    title: 'Schema Design & Storage Foundations',
    summary: 'How rows physically live: heap vs clustered storage, keys, types and alignment.',
  },
  {
    id: 'query-mechanics',
    title: 'Query Mechanics & Indexing',
    summary: 'What the executor really does: B-tree splits, join algorithms, sorts and spills.',
  },
  {
    id: 'concurrency-reliability',
    title: 'Concurrency & Reliability',
    summary: 'Locks, snapshots, MVCC and what happens between WAL append and commit.',
  },
];

export const COURSE_META: CatalogCourse[] = [
  {
    id: 'storage-foundations',
    trackId: 'schema-design',
    title: 'Heap vs Clustered: Where Rows Live',
    blurb: 'Compare heap-plus-index storage with clustered layouts and pick primary keys deliberately.',
    motif: 'page',
  },
  {
    id: 'execution-internals',
    trackId: 'query-mechanics',
    title: 'Execution Internals: Trees, Joins & Spills',
    blurb: 'Watch the executor split pages, batch joins to disk and pay for every I/O.',
    motif: 'tree',
  },
  {
    id: 'locks-and-recovery',
    trackId: 'concurrency-reliability',
    title: 'Locks, Snapshots & Recovery',
    blurb: 'Trace lock cycles, snapshot visibility and WAL-ordered durability step by step.',
    motif: 'lock',
  },
];

export const CATALOG: CatalogLesson[] = [
  {
    id: 'btree-split',
    title: 'B+Tree Leaf Page Split',
    minutes: 12,
    difficulty: 'intermediate',
    trackId: 'query-mechanics',
    courseId: 'execution-internals',
    chapterId: 'ch-btrees',
    stub: false,
    keywords: ['btree', 'b+tree', 'index', 'split', 'fillfactor', 'page', 'postgres', 'mysql', 'sqlite'],
  },
  {
    id: 'index-only-scan',
    title: 'Index-Only Scan & the Visibility Map',
    minutes: 6,
    difficulty: 'intermediate',
    trackId: 'query-mechanics',
    courseId: 'execution-internals',
    chapterId: 'ch-btrees',
    stub: false,
    keywords: ['index-only', 'covering index', 'visibility map', 'vacuum', 'heap fetches'],
  },
  {
    id: 'join-spill',
    title: 'Hash Join Spill: work_mem Exhaustion',
    minutes: 11,
    difficulty: 'advanced',
    trackId: 'query-mechanics',
    courseId: 'execution-internals',
    chapterId: 'ch-joins',
    stub: false,
    keywords: ['hash join', 'work_mem', 'spill', 'temp files', 'batch', 'skew', 'join_buffer_size'],
  },
  {
    id: 'deadlock-cycle',
    title: 'Two-Transaction Deadlock Cycle',
    minutes: 10,
    difficulty: 'intermediate',
    trackId: 'concurrency-reliability',
    courseId: 'locks-and-recovery',
    chapterId: 'ch-concurrency',
    stub: false,
    keywords: ['deadlock', 'lock', 'wait-for graph', 'victim', 'retry', '40P01', 'gap lock'],
  },
  {
    id: 'mvcc-visibility',
    title: 'MVCC Snapshot Visibility (xmin/xmax)',
    minutes: 6,
    difficulty: 'intermediate',
    trackId: 'concurrency-reliability',
    courseId: 'locks-and-recovery',
    chapterId: 'ch-concurrency',
    stub: true,
    keywords: ['mvcc', 'xmin', 'xmax', 'snapshot', 'vacuum', 'bloat', 'visibility'],
  },
  {
    id: 'heap-vs-clustered',
    title: 'Heap vs Clustered Storage',
    minutes: 5,
    difficulty: 'foundational',
    trackId: 'schema-design',
    courseId: 'storage-foundations',
    chapterId: 'ch-storage',
    stub: true,
    keywords: ['heap', 'clustered', 'tid', 'primary key', 'rowid', 'uuid', 'innodb'],
  },
  {
    id: 'row-layout',
    title: 'Row Layout: Headers, Padding & TOAST',
    minutes: 6,
    difficulty: 'foundational',
    trackId: 'schema-design',
    courseId: 'storage-foundations',
    chapterId: 'ch-storage',
    stub: false,
    keywords: ['alignment', 'padding', 'tuple header', 'toast', 'row format', 'column order', 'pg_column_size', 'dynamic', 'record format'],
  },
  {
    id: 'planner-stats',
    title: 'Planner Statistics: Where Estimates Come From',
    minutes: 7,
    difficulty: 'intermediate',
    trackId: 'query-mechanics',
    courseId: 'execution-internals',
    chapterId: 'ch-planner',
    stub: false,
    keywords: ['statistics', 'analyze', 'estimate', 'cardinality', 'mcv', 'histogram', 'extended statistics', 'selectivity', 'autovacuum'],
  },
  {
    id: 'isolation-anomalies',
    title: 'The Anomaly Ladder: Levels and Defaults',
    minutes: 7,
    difficulty: 'intermediate',
    trackId: 'concurrency-reliability',
    courseId: 'locks-and-recovery',
    chapterId: 'ch-isolation',
    stub: false,
    keywords: ['isolation', 'lost update', 'phantom', 'non-repeatable read', 'write skew', 'read committed', 'repeatable read', 'serializable', '40001'],
  },
  {
    id: 'write-skew-ssi',
    title: 'Write Skew & Serializable Snapshot Isolation',
    minutes: 13,
    difficulty: 'advanced',
    trackId: 'concurrency-reliability',
    courseId: 'locks-and-recovery',
    chapterId: 'ch-isolation',
    stub: false,
    keywords: ['write skew', 'ssi', 'serializable', 'snapshot isolation', 'predicate lock', 'siread', 'rw conflict', '40001', 'repeatable read'],
  },
  {
    id: 'wal-recovery',
    title: 'Write-Ahead Log: Commit, Crash, Recovery',
    minutes: 14,
    difficulty: 'advanced',
    trackId: 'concurrency-reliability',
    courseId: 'locks-and-recovery',
    chapterId: 'ch-recovery',
    stub: false,
    keywords: ['wal', 'redo', 'undo', 'lsn', 'checkpoint', 'fsync', 'torn page', 'full page image', 'aries', 'recovery', 'doublewrite', 'durability'],
  },
  {
    id: 'buffer-pool',
    title: 'The Buffer Pool: Why One Scan Makes Everything Slow',
    minutes: 7,
    difficulty: 'intermediate',
    trackId: 'concurrency-reliability',
    courseId: 'locks-and-recovery',
    chapterId: 'ch-recovery',
    stub: false,
    keywords: ['buffer pool', 'shared buffers', 'cache', 'eviction', 'lru', 'clock sweep', 'hit rate', 'scan resistant', 'cache_size'],
  },
];

export function catalogLesson(id: string): CatalogLesson | undefined {
  return CATALOG.find((l) => l.id === id);
}

export function catalogCourse(id: string): CatalogCourse | undefined {
  return COURSE_META.find((c) => c.id === id);
}

/** Flattened catalog order used for prev/next lesson navigation. */
export function catalogNeighbors(id: string): { prev?: CatalogLesson | undefined; next?: CatalogLesson | undefined } {
  const idx = CATALOG.findIndex((l) => l.id === id);
  if (idx < 0) return {};
  return {
    prev: idx > 0 ? CATALOG[idx - 1] : undefined,
    next: idx < CATALOG.length - 1 ? CATALOG[idx + 1] : undefined,
  };
}
