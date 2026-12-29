import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { heapClusteredScenes } from '../scenes/heapClustered';

/**
 * Lesson: heap-vs-clustered — heap + TID pointers vs clustered storage
 * (compact stub lesson for Track 1, still a valid 5-beat arc, 5 steps).
 */
export const heapVsClustered: Lesson = {
  id: 'heap-vs-clustered',
  title: 'Heap vs Clustered Storage',
  minutes: 5,
  difficulty: 'foundational',
  stub: true,
  keywords: ['heap', 'clustered', 'tid', 'primary key', 'rowid', 'uuid', 'innodb', 'without rowid'],
  snippets: {
    lookup: {
      lang: 'sql',
      title: 'Lookup by email — no supporting index',
      code: [
        '-- Lookup by email with no supporting index:',
        'SELECT * FROM customers WHERE email = \'dana@ex.dev\';',
        '-- Plan: Seq Scan on customers (600,000 rows)',
      ].join('\n'),
    },
    ddl: {
      lang: 'sql',
      title: 'What the index leaf stores per engine',
      code: [
        'CREATE INDEX CONCURRENTLY idx_customers_email',
        '  ON customers (email);',
        '-- PostgreSQL: leaf holds (email, TID) → heap fetch',
        '-- InnoDB:     table clustered by PK; secondary leaf holds (email, PK)',
      ].join('\n'),
    },
    uuid: {
      lang: 'text',
      title: 'The random-key failure mode',
      code: [
        '-- Case: PRIMARY KEY (id) with random UUIDv4 values.',
        '-- Every insert lands on a random leaf → page splits everywhere,',
        '-- buffer pool churn, and fat secondary indexes (UUID in every leaf).',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'hc-01',
      beat: 'problem',
      label: 'One email, 600,000 rows scanned',
      description:
        'A login form looks up one customer by email, but the heap has no fast path for it: the plan scans every page to find a single row.',
      codeRef: { snippetId: 'lookup', highlightLines: [1, 2] },
      metrics: { ioReads: 6000, rowsScanned: 600000 },
      scene: heapClusteredScenes[0],
    },
    {
      id: 'hc-02',
      beat: 'technique',
      label: 'B-tree on email → TID → heap',
      description:
        'PostgreSQL\u2019s answer: a B-tree whose leaf entries store a TID — a (page, offset) pointer into the heap. Two hops: descend the index, then fetch the heap page.',
      codeRef: { snippetId: 'ddl', highlightLines: [1, 2, 3] },
      metrics: { ioReads: 4, rowsScanned: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'Heap + B-tree: the leaf entry stores a TID (page, offset) pointing at the row — one extra hop.', sourceId: 'pg-docs-btree' },
        { engine: 'mysql-innodb', summary: 'InnoDB stores rows in the clustered index; the lookup lands directly on the row\u2019s leaf page.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'Rowid tables: the index leaf stores the rowid; WITHOUT ROWID tables cluster by primary key instead.', sourceId: 'sqlite-withoutrowid' },
      ],
      scene: heapClusteredScenes[1],
    },
    {
      id: 'hc-03',
      beat: 'insight',
      label: 'Clustered storage — the leaf IS the row',
      description:
        'InnoDB organizes the table itself as a B+Tree ordered by the primary key: the leaf holds the whole row. Secondary index lookups take two descents — one to find the PK, one into the clustered index.',
      codeRef: { snippetId: 'ddl', highlightLines: [3] },
      metrics: { ioReads: 8, rowsScanned: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'Secondary leaves carry TIDs; lookups always add at least one heap page read.', sourceId: 'pg-docs-btree' },
        { engine: 'mysql-innodb', summary: 'Secondary leaves carry the primary key: a second B-tree descent into the clustered index replaces the heap hop.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite index leaves store rowids — a second B-tree probe into the table fetches the row.', sourceId: 'sqlite-fileformat' },
      ],
      scene: heapClusteredScenes[2],
    },
    {
      id: 'hc-04',
      beat: 'case',
      label: 'Random UUID keys scatter inserts',
      description:
        'Make the clustered key random (UUIDv4) and every insert lands on a different leaf: page splits everywhere, buffer churn, and every secondary index grows a UUID per entry. Sequential keys keep the hot edge append-friendly.',
      codeRef: { snippetId: 'uuid', highlightLines: [1, 2] },
      metrics: { pageSplits: 3, walBytes: 2048 },
      engineNotes: [
        { engine: 'postgres', summary: 'Heap inserts are indifferent to key order — any page with space works, so random PKs don\u2019t fragment the heap itself.', sourceId: 'cmu-445' },
        { engine: 'mysql-innodb', summary: 'Random (UUIDv4) clustered keys scatter inserts across leaves — page splits, churn, and bloated secondary indexes.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'WITHOUT ROWID tables with random keys have the same scattering problem.', sourceId: 'sqlite-withoutrowid' },
      ],
      scene: heapClusteredScenes[3],
    },
    {
      id: 'hc-05',
      beat: 'recap',
      label: 'Decision rule',
      description:
        'PostgreSQL heap keeps physical order out of your hands — indexes define logical order. InnoDB and WITHOUT ROWID tables make the primary key the storage order: choose it deliberately (sequential beats random), and keep secondary indexes narrow.',
      engineNotes: [
        { engine: 'postgres', summary: 'PG heap keeps physical order out of your hands; indexes define logical order.', sourceId: 'cmu-445' },
        { engine: 'mysql-innodb', summary: 'Pick the clustered key deliberately — sequential keys keep the clustered index append-friendly.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'Use WITHOUT ROWID when PK-ordered access dominates; keep an explicit rowid otherwise.', sourceId: 'sqlite-withoutrowid' },
      ],
      scene: heapClusteredScenes[4],
    },
  ],
  sources: [
    SOURCES['pg-docs-btree'],
    SOURCES['mysql-docs-clustered'],
    SOURCES['sqlite-withoutrowid'],
    SOURCES['sqlite-fileformat'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'In InnoDB, a secondary index lookup for a non-covered column reads…',
    options: [
      'A heap page via a TID, like PostgreSQL',
      'The primary key stored in the secondary leaf, then a clustered-index descent',
      'The row directly from the secondary leaf — always',
      'Nothing — InnoDB secondary indexes cannot be used for lookups',
    ],
    correctIndex: 1,
    explanation:
      'InnoDB secondary leaves store (indexed columns, PK). If the query needs non-indexed columns, the engine descends the clustered index by that PK to reach the row.',
  },
};
