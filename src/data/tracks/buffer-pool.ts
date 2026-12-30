import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { bufferPoolScenes } from '../scenes/bufferPool';

/**
 * Lesson: buffer-pool — the page cache, eviction policies and why one big
 * scan makes everything slow (compact lesson, 5-beat arc, 6 steps).
 */
export const bufferPool: Lesson = {
  id: 'buffer-pool',
  title: 'The Buffer Pool: Why One Scan Makes Everything Slow',
  minutes: 7,
  difficulty: 'intermediate',
  prereqs: ['heap-vs-clustered'],
  keywords: ['buffer pool', 'shared buffers', 'cache', 'eviction', 'lru', 'clock sweep', 'hit rate', 'scan resistant', 'cache_size', 'postgres', 'mysql', 'sqlite'],
  snippets: {
    query: {
      lang: 'sql',
      title: 'The report that evicts the hot set',
      code: [
        '-- Runs monthly, touches every page of a 40,000-page table.',
        'SELECT region, sum(total) FROM orders GROUP BY region;',
        '-- While it runs, app lookups that were memory hits',
        '-- start hitting the disk.',
      ].join('\n'),
    },
    explain: {
      lang: 'text',
      title: 'Reading cache behavior from the plans',
      code: [
        'EXPLAIN (ANALYZE, BUFFERS) SELECT …;',
        '-- shared hit=420   read=39,600   ← the storm',
        '-- 39,600 cold reads means the cache no longer holds the hot set.',
        '',
        '-- InnoDB: SHOW ENGINE INNODB STATUS → Buffer pool hit rate',
        '-- SQLite: no counters — measure latency directly.',
      ].join('\n'),
    },
    tune: {
      lang: 'sql',
      title: 'Sizing and protecting the cache',
      code: [
        '-- PostgreSQL: cache + a small ring for bulk work',
        "ALTER SYSTEM SET shared_buffers = '4GB';",
        "SET vacuum_buffer_usage_limit = '256kB';  -- bulk work stays out",
        '',
        '-- MySQL: scan-resistant LRU is on by default',
        'SET GLOBAL innodb_buffer_pool_size = 4294967296;  -- 4GB',
        '',
        '-- SQLite: per-connection, so size it deliberately',
        'PRAGMA cache_size = -262144;  -- 256MB for this connection',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'bp-01',
      beat: 'problem',
      label: 'One scan washes out the cache',
      description:
        'The reporting query reads 40,000 pages in one go. The cache must evict to make room, and it evicts the app\u2019s hot pages first the same way it evicts scan pages: least-recently-used, no discrimination. Hit rate collapses, and every app lookup becomes a disk read.',
      codeRef: { snippetId: 'query', highlightLines: [1] },
      metrics: { ioReads: 39600, rowsScanned: 1200000 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG reads through shared_buffers; a scan of a large table cycles cold pages through it, evicting hot ones.', sourceId: 'pg-docs-resource' },
        { engine: 'mysql-innodb', summary: 'A plain LRU would let one scan evict an equivalent amount of older data even if the new pages are never reused.', sourceId: 'mysql-docs-bufpool' },
        { engine: 'sqlite', summary: 'SQLite\u2019s page cache is per connection and small by default — the same storm, on a smaller budget.', sourceId: 'sqlite-pragma' },
      ],
      scene: bufferPoolScenes[0],
    },
    {
      id: 'bp-02',
      beat: 'technique',
      label: 'PostgreSQL: shared buffers and the clock sweep',
      description:
        'PostgreSQL keeps one shared cache (default 128MB — usually far too small). Eviction is a clock sweep: usage counts decay, unpinned low-count pages go first. EXPLAIN (ANALYZE, BUFFERS) shows hit vs read; pg_buffercache shows what is actually cached.',
      codeRef: { snippetId: 'explain', highlightLines: [1, 2, 3] },
      metrics: { ioReads: 39600 },
      engineNotes: [
        { engine: 'postgres', summary: 'shared_buffers defaults to 128MB; the clock-sweep approximates LRU without per-access list updates.', sourceId: 'pg-docs-resource' },
        { engine: 'postgres', summary: 'pg_buffercache exposes per-page usage counts and contents for inspection.', sourceId: 'pg-docs-pgbuffercache' },
        { engine: 'mysql-innodb', summary: 'InnoDB exposes equivalent health in SHOW ENGINE INNODB STATUS (hit rate, old database pages).', sourceId: 'mysql-docs-bufpool' },
        { engine: 'sqlite', summary: 'SQLite has no shared cache — each connection manages its own pages, so counters live elsewhere.', sourceId: 'sqlite-pragma' },
      ],
      scene: bufferPoolScenes[1],
    },
    {
      id: 'bp-03',
      beat: 'technique',
      label: 'InnoDB: midpoint insertion is scan resistance',
      description:
        'InnoDB inserts new pages at the LRU midpoint, splitting the list into a young 5/8 and an old 3/8. Scan pages land old and age out unless they are re-accessed after innodb_old_blocks_time (default 1000ms). One-time scan pages cannot wash the young end.',
      codeRef: { snippetId: 'explain', highlightLines: [5] },
      metrics: { ioReads: 39600 },
      engineNotes: [
        { engine: 'mysql-innodb', summary: 'Midpoint insertion treats the LRU as two sublists; 3/8 of the pool is the old sublist; innodb_old_blocks_pct default 37.', sourceId: 'mysql-docs-bufpool' },
        { engine: 'mysql-innodb', summary: 'The 1000ms delay (innodb_old_blocks_time) keeps one-touch scan pages from becoming young.', sourceId: 'mysql-docs-bufpool' },
        { engine: 'postgres', summary: 'PG solves the same problem differently: ring buffers for bulk operations (next beat).', sourceId: 'pg-docs-resource' },
        { engine: 'sqlite', summary: 'No midpoint strategy; the mitigation is cache sizing and separating connections.', sourceId: 'sqlite-pragma' },
      ],
      scene: bufferPoolScenes[2],
    },
    {
      id: 'bp-04',
      beat: 'insight',
      label: 'Ring buffers keep bulk work out of the cache',
      description:
        'PostgreSQL gives bulk operations (VACUUM, COPY, ALTER) a tiny ring buffer — 256kB by default for VACUUM — so they stream pages in and out without evicting anything else. Two designs, one goal: InnoDB protects the hot set by where scans enter; PG protects it by shrinking what bulk work is allowed to touch.',
      codeRef: { snippetId: 'tune', highlightLines: [2] },
      metrics: { ioReads: 39600 },
      engineNotes: [
        { engine: 'postgres', summary: 'vacuum_buffer_usage_limit (default 256kB) bounds the ring VACUUM uses, protecting the shared cache.', sourceId: 'pg-docs-resource' },
        { engine: 'mysql-innodb', summary: 'InnoDB\u2019s midpoint insertion is its bulk-protection mechanism; the old sublist absorbs scans.', sourceId: 'mysql-docs-bufpool' },
        { engine: 'sqlite', summary: 'SQLite streams through its single per-connection cache; protection comes from cache_size and query design.', sourceId: 'sqlite-pragma' },
      ],
      scene: bufferPoolScenes[3],
    },
    {
      id: 'bp-05',
      beat: 'case',
      label: 'SQLite: N connections, N small caches',
      description:
        'SQLite\u2019s cache belongs to the connection, not the database: the default is about 2MB (cache_size = −2000 kibibytes). A reporting connection fills only its own cache — but 2MB is tiny for a report, and ten connections mean ten independent cold caches warming up.',
      codeRef: { snippetId: 'tune', highlightLines: [8] },
      metrics: { ioReads: 4200, rowsScanned: 1200000 },
      engineNotes: [
        { engine: 'sqlite', summary: 'Default suggested cache is −2000 ≈ 2MB per connection; the setting endures for the session only.', sourceId: 'sqlite-pragma' },
        { engine: 'postgres', summary: 'PG\u2019s single shared cache means one warm copy for all sessions — a different sharing model.', sourceId: 'pg-docs-resource' },
        { engine: 'mysql-innodb', summary: 'InnoDB\u2019s buffer pool is shared server-wide like PG\u2019s, sized by innodb_buffer_pool_size (default 128MB).', sourceId: 'mysql-docs-bufpool' },
      ],
      scene: bufferPoolScenes[4],
    },
    {
      id: 'bp-06',
      beat: 'recap',
      label: 'Decision rule: size, protect, measure',
      description:
        'Size the cache to the hot set (shared_buffers / innodb_buffer_pool_size / cache_size), keep bulk work in rings or the old sublist, and measure with BUFFERS / INNODB STATUS / latency before blaming storage. A cache you never probe is a cache you cannot tune.',
      codeRef: { snippetId: 'tune', highlightLines: [1, 5, 8] },
      engineNotes: [
        { engine: 'postgres', summary: 'Raise shared_buffers (plus the OS cache below it) and verify with BUFFERS + pg_buffercache.', sourceId: 'pg-docs-resource' },
        { engine: 'mysql-innodb', summary: 'Size innodb_buffer_pool_size for the hot set; scan resistance is default-on via midpoint insertion.', sourceId: 'mysql-docs-bufpool' },
        { engine: 'sqlite', summary: 'Set cache_size per connection class; keep big scans on their own connection.', sourceId: 'sqlite-pragma' },
      ],
      scene: bufferPoolScenes[5],
    },
  ],
  sources: [
    SOURCES['pg-docs-resource'],
    SOURCES['pg-docs-pgbuffercache'],
    SOURCES['mysql-docs-bufpool'],
    SOURCES['sqlite-pragma'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'A monthly full-table report runs and app lookups suddenly read from disk. Which design specifically stops scan pages from evicting hot pages?',
    options: [
      'PostgreSQL\u2019s clock-sweep eviction inside shared_buffers',
      'InnoDB\u2019s midpoint insertion LRU with innodb_old_blocks_time',
      'SQLite\u2019s 2MB default per-connection cache',
      'A larger OS page cache',
    ],
    correctIndex: 1,
    explanation:
      'Midpoint insertion places scan pages in the old sublist; without a re-access after innodb_old_blocks_time (1000ms) they age out and never reach the young end. The clock-sweep and the small SQLite cache do not discriminate against scans the same way.',
  },
};
