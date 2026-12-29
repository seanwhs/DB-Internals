import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { joinSpillScenes } from '../scenes/join';

/**
 * Lesson: join-spill — hash join work_mem exhaustion → batch partitioning
 * to temp files (exemplar, 5-beat arc, 10 steps).
 */
export const joinSpill: Lesson = {
  id: 'join-spill',
  title: 'Hash Join Spill: work_mem Exhaustion',
  minutes: 11,
  difficulty: 'advanced',
  prereqs: ['btree-split'],
  keywords: ['hash join', 'work_mem', 'spill', 'temp files', 'batch', 'skew', 'join_buffer_size', 'explain'],
  snippets: {
    query: {
      lang: 'sql',
      title: 'The reporting query',
      code: [
        'SELECT c.region, count(*), sum(o.amount)',
        'FROM customers c',
        'JOIN orders o ON o.customer_id = c.id',
        'WHERE c.created_at >= \'2026-01-01\'',
        'GROUP BY c.region;',
      ].join('\n'),
    },
    'explain-est': {
      lang: 'text',
      title: 'EXPLAIN (ANALYZE, BUFFERS) — stale statistics',
      code: [
        'EXPLAIN (ANALYZE, BUFFERS)',
        'Hash Join  (actual rows=3120000 loops=1)',
        '  Hash Cond:  (o.customer_id = c.id)',
        '  ->  Seq Scan on orders o        (planned rows=12,000,000)',
        '  ->  Hash  (planned rows=984 · actual rows=3120000)',
        '        ->  Seq Scan on customers c',
        '-- plan built from statistics 90 days old: estimate 984,',
        '-- reality 3.12M — the hash table was sized for a puddle.',
      ].join('\n'),
    },
    'explain-batch': {
      lang: 'text',
      title: 'Same node after the executor switches to batching',
      code: [
        '-- Same Hash node after the executor switches to batching:',
        'Hash Join  (actual rows=3120000 loops=1)',
        '  Buckets: 262144  Batches: 8  Memory Usage: 8193kB',
        '  ->  Seq Scan on orders o',
        '  ->  Hash  (Batches: 8)  temp read/write: 82MB/82MB',
        '        ->  Seq Scan on customers c',
      ].join('\n'),
    },
    'fix-stats': {
      lang: 'sql',
      title: 'Fix the estimate, then the memory',
      code: [
        'ANALYZE customers;      -- planner sees 3.12M, sizes batches honestly',
        'SET work_mem = \'128MB\'; -- session-level: build side stays in RAM',
        '-- work_mem is per hash/sort node per query: 200 connections',
        '-- × 128MB is a 25GB promise the box cannot keep.',
      ].join('\n'),
    },
    skew: {
      lang: 'text',
      title: 'Skew: one batch is a monster',
      code: [
        '-- Skew: every NULL customer_id hashes to the same batch.',
        '-- Guest checkouts (NULL) are 41% of build rows this hour:',
        '--   batch 5: 1.28M rows  → "virtual batch" re-spills in chunks',
        '--   batch k (k ≠ 5): ~263K rows — fits comfortably',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'js-01',
      beat: 'problem',
      label: 'The planner trusts 984 rows',
      description:
        'EXPLAIN shows a Hash Join with the build side estimated at 984 customers — statistics are 90 days old. The plan sizes the in-memory hash table for a puddle while the scan starts reading the real table.',
      codeRef: { snippetId: 'explain-est', highlightLines: [2, 5, 6] },
      metrics: { ioReads: 3, rowsScanned: 984 },
      engineNotes: [
        { engine: 'postgres', summary: 'EXPLAIN (ANALYZE) prints planned vs actual rows side by side — the fastest way to catch stale statistics.', sourceId: 'pg-docs-explain' },
        { engine: 'mysql-innodb', summary: 'MySQL hash join arrived in 8.0.18; EXPLAIN FORMAT=TREE shows the same build/probe shape.', sourceId: 'mysql-docs-hashjoin' },
        { engine: 'sqlite', summary: 'SQLite has no hash join — every join is a nested loop; the planner compensates with automatic transient indexes.', sourceId: 'sqlite-planner' },
      ],
      scene: joinSpillScenes[0],
    },
    {
      id: 'js-02',
      beat: 'problem',
      label: 'The hash table outgrows work_mem',
      description:
        'As the build side fills, the hash table crosses work_mem (8 MB). PostgreSQL will not abort: the executor converts the plan into a hybrid, partitioned join — but every partitioned row is temp-file I/O.',
      codeRef: { snippetId: 'explain-est', highlightLines: [5, 6, 7] },
      metrics: { ioReads: 12, rowsScanned: 3119016 },
      engineNotes: [
        { engine: 'postgres', summary: 'work_mem (default 4MB) bounds each sort/hash operation; exceeding it is handled by the executor, not an error.', sourceId: 'pg-docs-workmem' },
        { engine: 'mysql-innodb', summary: 'Hash join memory is capped by join_buffer_size — a hash join cannot use more memory than this amount.', sourceId: 'mysql-docs-hashjoin' },
        { engine: 'sqlite', summary: 'SQLite keeps join memory bounded by cache_size pragmas; no per-join hash exists to overflow.', sourceId: 'sqlite-pragma' },
      ],
      scene: joinSpillScenes[1],
    },
    {
      id: 'js-03',
      beat: 'technique',
      label: 'Partition the build side',
      description:
        'Rows are partitioned by hash(customer_id) into 8 batches — the next power of two above build-size ÷ work_mem. Batch 0 stays in memory; batches 1–7 are written to temp files.',
      codeRef: { snippetId: 'explain-batch', highlightLines: [2, 3, 5] },
      metrics: { tempSpillMb: 82 },
      engineNotes: [
        { engine: 'postgres', summary: 'Rows that do not fit are written to temporary files (pgsql_tmp); EXPLAIN reports Batches > 1 when it happens.', sourceId: 'pg-docs-workmem' },
        { engine: 'mysql-innodb', summary: 'When the hash join exceeds the buffer, MySQL handles this by using files on disk — watch open_files_limit for very wide joins.', sourceId: 'mysql-docs-hashjoin' },
        { engine: 'sqlite', summary: 'No spill exists because there is no hash join; SQLite would plan a nested loop with an automatic index instead.', sourceId: 'sqlite-planner' },
      ],
      scene: joinSpillScenes[2],
    },
    {
      id: 'js-04',
      beat: 'technique',
      label: 'Partition the probe side the same way',
      description:
        'The probe side (orders) is partitioned with the same hash function, so batch k of orders can only match batch k of customers. Peak memory stays bounded by work_mem for the entire join.',
      codeRef: { snippetId: 'explain-batch', highlightLines: [3, 5] },
      metrics: { tempSpillMb: 74, rowsScanned: 2000000 },
      scene: joinSpillScenes[3],
    },
    {
      id: 'js-05',
      beat: 'insight',
      label: 'One hash, both sides',
      description:
        'Partitioning works because both sides apply the same hash to the join key: customer_id 5017 always hashes to the same batch on both sides. The join decomposes into 8 independent joins that each fit in memory.',
      codeRef: { snippetId: 'query', highlightLines: [3] },
      metrics: { tempSpillMb: 68, ioReads: 24, rowsScanned: 4000000 },
      engineNotes: [
        { engine: 'postgres', summary: 'Both sides partition with the same hash, so batch k of orders can only match batch k of customers.', sourceId: 'cmu-445' },
        { engine: 'mysql-innodb', summary: 'MySQL also spills to disk files when the build side exceeds join_buffer_size; monitor open_files_limit for wide joins.', sourceId: 'mysql-docs-hashjoin' },
        { engine: 'sqlite', summary: 'Nested-loop joins never partition; cost control comes from indexes on the inner side.', sourceId: 'sqlite-planner' },
      ],
      scene: joinSpillScenes[4],
    },
    {
      id: 'js-06',
      beat: 'insight',
      label: 'Batch 0 never touches disk',
      description:
        'The first batch stays resident: probe rows hashing to batch 0 stream directly against the in-memory table. That is why EXPLAIN reports Batches: 8 with Memory Usage ≈ work_mem.',
      codeRef: { snippetId: 'explain-batch', highlightLines: [3] },
      metrics: { tempSpillMb: 45, ioReads: 16, rowsScanned: 4000000 },
      engineNotes: [
        { engine: 'postgres', summary: 'EXPLAIN reports Batches and Memory Usage on the Hash node — batch 0 lives inside that memory budget.', sourceId: 'pg-docs-explain' },
      ],
      scene: joinSpillScenes[5],
    },
    {
      id: 'js-07',
      beat: 'case',
      label: 'Skew: one batch is a monster',
      description:
        'Every checkout with customer_id NULL hashes to the same batch. One partition holds 41% of the build side and re-spills into a "virtual batch" iterated in chunks. Skew, not size, is what turns a 2-second join into a 40-second one.',
      codeRef: { snippetId: 'skew', highlightLines: [2, 3] },
      metrics: { tempSpillMb: 23, ioReads: 9, rowsScanned: 4000000 },
      engineNotes: [
        { engine: 'postgres', summary: 'Skew is visible as one batch with disproportionate rows; NULLs and hot keys all hash to one slot.', sourceId: 'cmu-445' },
        { engine: 'mysql-innodb', summary: 'The same skew concentrates disk files; compare join_buffer_size and open_files_limit before blaming the table.', sourceId: 'mysql-docs-hashjoin' },
        { engine: 'sqlite', summary: 'A hot inner key makes nested-loop cost explode; an index on the inner side restores O(log n) probes.', sourceId: 'sqlite-planner' },
      ],
      scene: joinSpillScenes[6],
    },
    {
      id: 'js-08',
      beat: 'case',
      label: 'Raising work_mem — and its blast radius',
      description:
        'SET work_mem = \u2018128MB\u2019 lets this 90 MB build side live in RAM. But work_mem is per hash/sort node, per operation, per connection: 200 analytics connections × 128 MB is a 25 GB promise the box cannot keep. Fix statistics first; raise memory deliberately.',
      codeRef: { snippetId: 'fix-stats', highlightLines: [0, 1, 2, 3] },
      engineNotes: [
        { engine: 'postgres', summary: 'work_mem is per operation per connection — multiply before raising it session- or role-wide.', sourceId: 'pg-docs-workmem' },
        { engine: 'mysql-innodb', summary: 'join_buffer_size is likewise session-tunable and per-join; raise it for the analyst role, not globally.', sourceId: 'mysql-docs-hashjoin' },
        { engine: 'sqlite', summary: 'SQLite bounds memory with cache_size; there is no session work_mem analogue.', sourceId: 'sqlite-pragma' },
      ],
      scene: joinSpillScenes[7],
    },
    {
      id: 'js-09',
      beat: 'recap',
      label: 'Decision rule',
      description:
        'Check EXPLAIN\u2019s Batches and Memory Usage before touching memory: Batches > 1 means you already spilled. Prefer fixing statistics (ANALYZE), reducing the build side (filters, indexes), then — deliberately — work_mem. Spill isn\u2019t failure; unmonitored spill is.',
      codeRef: { snippetId: 'fix-stats', highlightLines: [1] },
      engineNotes: [
        { engine: 'postgres', summary: 'Fix statistics first (ANALYZE), shrink the build side second, raise work_mem last.', sourceId: 'pg-docs-explain' },
        { engine: 'mysql-innodb', summary: 'Prefer indexes over oversized join buffers; hash joins are chosen when no usable index exists.', sourceId: 'mysql-docs-hashjoin' },
        { engine: 'sqlite', summary: 'SQLite\u2019s planner already prefers indexed nested loops; covering indexes make probes heap-free.', sourceId: 'sqlite-planner' },
      ],
      scene: joinSpillScenes[8],
    },
    {
      id: 'js-10',
      beat: 'recap',
      label: 'Check yourself',
      description: 'You can now read a spilled hash join from EXPLAIN alone: estimate error, batch count, memory usage and the skew hotspot.',
      scene: joinSpillScenes[9],
    },
  ],
  sources: [
    SOURCES['pg-docs-explain'],
    SOURCES['pg-docs-workmem'],
    SOURCES['mysql-docs-hashjoin'],
    SOURCES['sqlite-planner'],
    SOURCES['sqlite-pragma'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'EXPLAIN ANALYZE shows Hash Join with Batches: 8 and Memory Usage: 8193kB. What does that tell you?',
    options: [
      'The query used 8 parallel workers',
      'The build side spilled to 8 temp-batch files; roughly 8 MB stayed resident in RAM',
      'The planner estimated 8 output rows',
      'The hash table has 8 buckets in total',
    ],
    correctIndex: 1,
    explanation:
      'Batches counts the disk partitions the executor created; batch 0 plus the hash table live in the reported memory budget (≈ work_mem). Batches > 1 means at least one partition spilled.',
  },
};
