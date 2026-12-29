import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { indexOnlyScenes } from '../scenes/indexOnly';

/**
 * Lesson: index-only-scan — Seq Scan vs Index Scan vs Index-Only Scan and
 * the visibility map (compact lesson, 5-beat arc, 6 steps).
 */
export const indexOnlyScan: Lesson = {
  id: 'index-only-scan',
  title: 'Index-Only Scan & the Visibility Map',
  minutes: 6,
  difficulty: 'intermediate',
  prereqs: ['btree-split'],
  keywords: ['index-only', 'covering index', 'visibility map', 'vacuum', 'heap fetches', 'include'],
  snippets: {
    query: {
      lang: 'sql',
      title: 'Dashboard tile: totals per tenant',
      code: [
        '-- Dashboard tile: totals per tenant, no payload columns needed.',
        'SELECT tenant_id, sum(amount)',
        'FROM payments',
        'WHERE tenant_id = 42',
        'GROUP BY tenant_id;',
      ].join('\n'),
    },
    ddl: {
      lang: 'sql',
      title: 'Build the covering index',
      code: [
        '-- Covering index: every column the query touches lives in the index.',
        'CREATE INDEX CONCURRENTLY idx_payments_tenant_amount',
        '  ON payments (tenant_id, amount);',
      ].join('\n'),
    },
    explain: {
      lang: 'text',
      title: 'EXPLAIN — the plan shape to look for',
      code: [
        'HashAggregate  (rows=1)',
        '  ->  Index Only Scan using idx_payments_tenant_amount',
        '        Index Cond: (tenant_id = 42)',
        '        Heap Fetches: 0        -- the win',
        '        Buffers: shared hit=420',
        '-- Seq Scan for the same query: Buffers: shared read=12000',
      ].join('\n'),
    },
    vacuum: {
      lang: 'sql',
      title: 'Keep the visibility map warm',
      code: [
        '-- The visibility map is what makes Heap Fetches: 0 possible.',
        'VACUUM (ANALYZE) payments;',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'io-01',
      beat: 'problem',
      label: 'Seq Scan reads 12,000 pages',
      description:
        'The tile aggregates 38,000 rows of one tenant, but with no usable index the plan reads every page of the 1.2M-row table: 12,000 pages for a fraction of the data.',
      codeRef: { snippetId: 'query', highlightLines: [2, 3, 4] },
      metrics: { ioReads: 12000, rowsScanned: 1200000 },
      engineNotes: [
        { engine: 'postgres', summary: 'EXPLAIN shows Seq Scan with Buffers: shared read=12000 for 38,000 matching rows.', sourceId: 'pg-docs-explain' },
        { engine: 'mysql-innodb', summary: 'InnoDB would full-scan the clustered index — the same cost class as a PG heap scan.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite would scan the table B-tree; without an index there is no shortcut.', sourceId: 'sqlite-planner' },
      ],
      scene: indexOnlyScenes[0],
    },
    {
      id: 'io-02',
      beat: 'technique',
      label: 'Build the covering index',
      description:
        'A B-tree on (tenant_id, amount) covers both the filter and the aggregation column: the query never needs payload columns, so the index alone could answer it.',
      codeRef: { snippetId: 'ddl', highlightLines: [1, 2] },
      metrics: { ioReads: 200, walBytes: 4096 },
      engineNotes: [
        { engine: 'postgres', summary: 'A B-tree on (tenant_id, amount) covers both filter and aggregation columns.', sourceId: 'pg-docs-indexes' },
        { engine: 'mysql-innodb', summary: 'InnoDB secondary indexes work the same way; leaves carry the PK plus indexed columns.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite covering indexes let queries answer from the index alone.', sourceId: 'sqlite-planner' },
      ],
      scene: indexOnlyScenes[1],
    },
    {
      id: 'io-03',
      beat: 'insight',
      label: 'Index-only scan + visibility map',
      description:
        'An index-only scan checks the visibility map before touching the heap: pages whose all-visible bit is set are skipped entirely. Heap Fetches: 0, and 420 buffer hits instead of 12,000 reads.',
      codeRef: { snippetId: 'explain', highlightLines: [2, 3, 4, 5] },
      metrics: { ioReads: 420, rowsScanned: 38000 },
      engineNotes: [
        { engine: 'postgres', summary: 'Index-only scans check the visibility map: all-visible pages skip the heap entirely.', sourceId: 'pg-docs-indexes' },
        { engine: 'mysql-innodb', summary: 'InnoDB has no visibility map — secondary index reads already avoid the clustered table when columns are covered.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite has no visibility map to consult; covering-index access is always heap-free.', sourceId: 'sqlite-planner' },
      ],
      scene: indexOnlyScenes[2],
    },
    {
      id: 'io-04',
      beat: 'case',
      label: 'Unvacuumed table — heap fetches return',
      description:
        'After a burst of UPDATEs, some pages are no longer all-visible. Every matching row on such a page forces a heap visit, and Heap Fetches climbs from 0 to 87,000 — the plan looks identical, the cost is not.',
      codeRef: { snippetId: 'explain', highlightLines: [4, 5] },
      metrics: { ioReads: 38000, rowsScanned: 38000 },
      engineNotes: [
        { engine: 'postgres', summary: 'Not-all-visible pages force a heap fetch per row until VACUUM sets the bits again.', sourceId: 'pg-docs-indexes' },
        { engine: 'mysql-innodb', summary: 'MVCC bloat shows up differently in InnoDB: purge lag grows undo history, but covered index reads stay index-only.', sourceId: 'mysql-docs-undo' },
        { engine: 'sqlite', summary: 'No analogue: SQLite has no MVCC bloat to vacuum; whole-database VACUUM rebuilds pages.', sourceId: 'sqlite-planner' },
      ],
      scene: indexOnlyScenes[3],
    },
    {
      id: 'io-05',
      beat: 'recap',
      label: 'Decision rule',
      description:
        'Covering index + VACUUM cadence = index-only scans. Add payload columns with INCLUDE() instead of widening the key, monitor Heap Fetches as a regression signal, and treat VACUUM as part of the query plan.',
      codeRef: { snippetId: 'vacuum', highlightLines: [0, 1] },
      engineNotes: [
        { engine: 'postgres', summary: 'VACUUM (ANALYZE) sets all-visible bits and refreshes statistics — the two ingredients of a fast index-only scan.', sourceId: 'pg-docs-vacuum' },
        { engine: 'mysql-innodb', summary: 'InnoDB covering access never consults the heap — no vacuum cadence needed for this plan shape.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'Covering indexes in SQLite need no maintenance pass; the planner uses them automatically.', sourceId: 'sqlite-planner' },
      ],
      scene: indexOnlyScenes[4],
    },
    {
      id: 'io-06',
      beat: 'recap',
      label: 'Check yourself',
      description: 'You can now read Heap Fetches as a maintenance signal, not just a plan line.',
      scene: indexOnlyScenes[5],
    },
  ],
  sources: [
    SOURCES['pg-docs-indexes'],
    SOURCES['pg-docs-explain'],
    SOURCES['pg-docs-vacuum'],
    SOURCES['mysql-docs-clustered'],
    SOURCES['mysql-docs-undo'],
    SOURCES['sqlite-planner'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'An Index Only Scan suddenly reports Heap Fetches: 87,000. What is the most likely cause?',
    options: [
      'The index is corrupt and must be reindexed',
      'Recent writes left pages that are not all-visible since the last VACUUM',
      'work_mem is too small for the aggregation',
      'Statistics are stale, so the planner picked the wrong index',
    ],
    correctIndex: 1,
    explanation:
      'Visibility is stored per heap page: rows modified recently make pages not-all-visible, forcing a heap visit per row until VACUUM resets the bits.',
  },
};
