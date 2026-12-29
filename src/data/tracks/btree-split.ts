import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { btreeSplitScenes } from '../scenes/btree';

/**
 * Lesson: btree-split — B+Tree leaf page split (exemplar, 5-beat arc, 11 steps).
 * All engine claims map to sources in this file's `sources` list.
 */
export const btreeSplit: Lesson = {
  id: 'btree-split',
  title: 'B+Tree Leaf Page Split',
  minutes: 12,
  difficulty: 'intermediate',
  keywords: ['btree', 'b+tree', 'index', 'split', 'fillfactor', 'page', 'wal', 'postgres', 'mysql', 'sqlite'],
  snippets: {
    ddl: {
      lang: 'sql',
      title: 'Schema & the index this lesson follows',
      code: [
        'CREATE TABLE events (',
        '  id          bigint GENERATED ALWAYS AS IDENTITY,',
        '  tenant_id   int         NOT NULL,',
        '  created_at  timestamptz NOT NULL,',
        '  payload     jsonb,',
        '  PRIMARY KEY (id)',
        ');',
        '',
        '-- The index this lesson follows:',
        'CREATE INDEX CONCURRENTLY idx_events_tenant_created',
        '  ON events (tenant_id, created_at)',
        '  WITH (fillfactor = 90);   -- B-tree default: 90',
      ].join('\n'),
    },
    insert: {
      lang: 'sql',
      title: 'The hot insert path',
      code: [
        '-- The write stream: tenant 7 appends continuously, so every new',
        '-- key lands in the rightmost leaf of (tenant_id, created_at).',
        '-- Key 1124 belongs on leaf page 42 — which is already 100% full.',
        'INSERT INTO events (tenant_id, created_at, payload)',
        'VALUES (7, to_timestamp(1124), \'{"kind":"login"}\');',
      ].join('\n'),
    },
    split: {
      lang: 'text',
      title: 'Page 42 split, step by step',
      code: [
        '-- Page 42 split — atomic, under an exclusive page lock:',
        '--   1. allocate page 43 as the right sibling of page 42',
        '--   2. choose the split point: median key 1110 is copied up',
        '--      to the parent (page 12) as the new separator',
        '--   3. page 42 keeps [1080 1090 1100 1110] + new high key',
        '--      page 43 gets  [1120 1124 1130]',
        '--   4. sibling pointer page 42 → 43 is published',
        '--   5. WAL: INSERT record, then SPLIT record, then sibling fixup',
      ].join('\n'),
    },
    fillfactor: {
      lang: 'sql',
      title: 'Mitigation: headroom policy',
      code: [
        '-- Mitigation: headroom policy for the hot right edge.',
        'ALTER INDEX idx_events_tenant_created',
        '  SET (fillfactor = 80);',
        'REINDEX CONCURRENTLY idx_events_tenant_created;',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'bs-01',
      beat: 'problem',
      label: 'A hot table, a quiet index',
      description:
        'Tenant 7 writes events continuously. The composite index on (tenant_id, created_at) routes every new row toward the same rightmost leaf. Placing key 1124 costs a descent: root, then internal, then page 42.',
      codeRef: { snippetId: 'insert', highlightLines: [3, 4] },
      metrics: { ioReads: 2, rowsScanned: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'Descent touches ~2–3 pages from the root. PG B-Tree levels form a linked list of pages, so scans can run without re-descending.', sourceId: 'pg-docs-btree' },
        { engine: 'mysql-innodb', summary: 'The secondary index leaf carries the primary key as a bookmark, so the descent ends at a leaf plus at most one clustered lookup.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite B-tree descent is the same idea; index leaves store rowids as bookmarks into the table B-tree.', sourceId: 'sqlite-fileformat' },
      ],
      scene: btreeSplitScenes[0],
    },
    {
      id: 'bs-02',
      beat: 'problem',
      label: 'Nowhere to put 1124',
      description:
        'Page 42 already holds six keys with no free slot at fillfactor 90. Key 1124 belongs here, but the page cannot take a seventh tuple — the insert must split the page first.',
      codeRef: { snippetId: 'insert', highlightLines: [1, 2, 3] },
      metrics: { ioReads: 1 },
      scene: btreeSplitScenes[1],
    },
    {
      id: 'bs-03',
      beat: 'technique',
      label: 'Make room: allocate page 43',
      description:
        'The index allocates a fresh page as the right sibling of page 42. Allocation is the split\u2019s first commit point: space exists before any row moves, all under a short exclusive page lock.',
      codeRef: { snippetId: 'split', highlightLines: [2] },
      metrics: { walBytes: 256 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG B-Tree deduplication is enabled by default and compresses duplicate keys, which can delay the moment a page overflows.', sourceId: 'pg-docs-btree' },
        { engine: 'mysql-innodb', summary: 'InnoDB performs the split inside a single mini-transaction: new page, separator and sibling links commit atomically.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite balances the child within the same write transaction; in WAL mode readers keep the pre-split snapshot until commit.', sourceId: 'sqlite-wal' },
      ],
      scene: btreeSplitScenes[2],
    },
    {
      id: 'bs-04',
      beat: 'technique',
      label: 'Median up, halves apart',
      description:
        'The sorted contents — including the incoming 1124 — split at the median. Key 1110 is copied up to the parent as a separator; both halves keep at least 50% occupancy.',
      codeRef: { snippetId: 'split', highlightLines: [3, 4, 5, 6] },
      metrics: { pageSplits: 1, ioReads: 2, walBytes: 512 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG splits near the midpoint and installs the new separator/high key before the split is considered complete.', sourceId: 'pg-docs-btree' },
        { engine: 'postgres', summary: 'Lehman–Yao high keys let the rightmost page grow without an upper bound until a sibling appears — the classic B-tree technique behind this design.', sourceId: 'graefe-btree' },
        { engine: 'mysql-innodb', summary: 'With an auto-increment PK, InnoDB inserts are right-most too — the same serial-split pressure applies to the clustered index itself.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite interior cells store the largest key of the left child — the separator concept, stored one level lower.', sourceId: 'sqlite-fileformat' },
      ],
      scene: btreeSplitScenes[3],
    },
    {
      id: 'bs-05',
      beat: 'insight',
      label: 'Why the median, not the incoming key',
      description:
        'Splitting at the median keeps both halves balanced no matter where future keys land. The separator 1110 is a routing decision: keys below it live left, keys from it live right.',
      codeRef: { snippetId: 'split', highlightLines: [3, 4] },
      metrics: { ioReads: 1 },
      scene: btreeSplitScenes[4],
    },
    {
      id: 'bs-06',
      beat: 'insight',
      label: 'Sibling pointers keep range scans alive',
      description:
        'Page 42\u2019s next-leaf pointer now targets page 43, closing the leaf chain. A range scan mid-flight across 41→42 keeps walking into 43 without climbing the tree again.',
      codeRef: { snippetId: 'split', highlightLines: [7] },
      metrics: { walBytes: 64 },
      engineNotes: [
        { engine: 'postgres', summary: 'Each B-Tree level is a doubly-linked list of pages, so leaf scans walk 42 → 43 without touching the parent.', sourceId: 'pg-docs-btree' },
        { engine: 'mysql-innodb', summary: 'InnoDB leaf pages are linked for scans in both directions; the new sibling joins the list in the same mini-transaction.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'SQLite table B-tree leaves are not sibling-linked; range scans descend through interior pages instead.', sourceId: 'sqlite-fileformat' },
      ],
      scene: btreeSplitScenes[5],
    },
    {
      id: 'bs-07',
      beat: 'insight',
      label: 'Durability order: log first, page later',
      description:
        'Every structural change — insert, split, sibling update — is written to WAL before the dirty pages reach disk. Redo replays that sequence after a crash; page 43 can never exist without its WAL record.',
      codeRef: { snippetId: 'split', highlightLines: [7] },
      metrics: { walBytes: 128 },
      engineNotes: [
        { engine: 'postgres', summary: 'WAL is written before the affected data pages; redo rebuilds the split during recovery.', sourceId: 'pg-docs-wal' },
        { engine: 'mysql-innodb', summary: 'InnoDB runs the same discipline with its redo log plus a doublewrite buffer for torn-page safety.', sourceId: 'cmu-445' },
        { engine: 'sqlite', summary: 'SQLite WAL appends checksummed frames; the commit frame makes the whole transaction atomic.', sourceId: 'sqlite-wal' },
      ],
      scene: btreeSplitScenes[6],
    },
    {
      id: 'bs-08',
      beat: 'case',
      label: 'The rightmost page keeps splitting',
      description:
        'Sequential keys always land on the rightmost leaf. Every median split leaves the new right page roughly half full, and the next inserts refill it immediately: split rate tracks insert rate, while the cold region never splits again.',
      codeRef: { snippetId: 'insert', highlightLines: [1, 2] },
      metrics: { pageSplits: 1, walBytes: 256 },
      engineNotes: [
        { engine: 'postgres', summary: 'Deduplication (on by default) compresses duplicate keys, delaying splits when many rows share a prefix.', sourceId: 'pg-docs-btree' },
        { engine: 'mysql-innodb', summary: 'Right-most pressure on a clustered index with an auto-increment PK is absorbed by repeatedly splitting the last page.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'Append-only tables keep splitting the rightmost leaf; WITHOUT ROWID tables behave like clustered indexes here.', sourceId: 'sqlite-withoutrowid' },
      ],
      scene: btreeSplitScenes[7],
    },
    {
      id: 'bs-09',
      beat: 'case',
      label: 'fillfactor: headroom as a policy',
      description:
        'fillfactor trades density for resilience of layout. At 90 (the B-tree default in PostgreSQL) pages split while 10% of slots are still free — enough headroom for mixed, out-of-order inserts to land without splitting.',
      codeRef: { snippetId: 'fillfactor', highlightLines: [0, 1, 2, 3] },
      metrics: { ioReads: 2, walBytes: 512 },
      engineNotes: [
        { engine: 'postgres', summary: 'CREATE INDEX … WITH (fillfactor = n); the B-tree default is 90.', sourceId: 'pg-docs-fillfactor' },
        { engine: 'mysql-innodb', summary: 'MySQL exposes a global innodb_fill_factor for page packing during index builds and merges — not a per-index knob like PostgreSQL.', sourceId: 'mysql-docs-innodbopt' },
        { engine: 'sqlite', summary: 'SQLite has no fillfactor; page density is decided by on-demand splitting and balancing.', sourceId: 'sqlite-fileformat' },
      ],
      scene: btreeSplitScenes[8],
    },
    {
      id: 'bs-10',
      beat: 'recap',
      label: 'Decision rule: anticipate the split',
      description:
        'Composite (tenant_id, created_at) keeps tenant slices contiguous; the rightmost leaf of the hottest tenant absorbs inserts. Monotonic keys → serial right-edge splits (pack tighter); random keys → balanced median splits (leave headroom); mixed → defaults are fine.',
      codeRef: { snippetId: 'ddl', highlightLines: [8, 9, 10, 11] },
      engineNotes: [
        { engine: 'postgres', summary: 'Default fillfactor 90 leaves ~10% headroom per leaf; tune per write pattern.', sourceId: 'pg-docs-fillfactor' },
        { engine: 'mysql-innodb', summary: 'Clustered layout: the PK is the storage order — choose it deliberately.', sourceId: 'mysql-docs-clustered' },
        { engine: 'sqlite', summary: 'WITHOUT ROWID gives clustered semantics when PK-ordered access dominates.', sourceId: 'sqlite-withoutrowid' },
      ],
      scene: btreeSplitScenes[9],
    },
    {
      id: 'bs-11',
      beat: 'recap',
      label: 'Check yourself',
      description: 'You can now trace a split end to end: descent, allocation, median promotion, sibling update, WAL ordering — and reason about fillfactor from the write pattern.',
      scene: btreeSplitScenes[10],
    },
  ],
  sources: [
    SOURCES['pg-docs-btree'],
    SOURCES['pg-docs-fillfactor'],
    SOURCES['pg-docs-wal'],
    SOURCES['mysql-docs-clustered'],
    SOURCES['mysql-docs-innodbopt'],
    SOURCES['sqlite-fileformat'],
    SOURCES['sqlite-withoutrowid'],
    SOURCES['sqlite-wal'],
    SOURCES['graefe-btree'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'An append-only stream inserts keys 1121, 1122, 1123… into an index whose rightmost leaf just split at the median. What best describes the next splits?',
    options: [
      'No further splits — the median promotion keeps the right page permanently half-empty',
      'The new right page refills and splits serially — split rate ≈ insert rate ÷ half-page capacity',
      'The tree splits at the root immediately to rebalance globally',
      'Splits stop until VACUUM runs',
    ],
    correctIndex: 1,
    explanation:
      'A median split leaves the new right page ~half full; monotonic keys land there and refill it, producing serial splits. A higher fillfactor (or a right-most insertion-point split) mitigates it.',
  },
};
