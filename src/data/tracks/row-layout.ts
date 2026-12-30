import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { rowLayoutScenes } from '../scenes/rowLayout';

/**
 * Lesson: row-layout — tuple headers, alignment padding, TOAST and how the
 * engines lay the same columns out differently (compact lesson, 5-beat arc,
 * 6 steps).
 */
export const rowLayout: Lesson = {
  id: 'row-layout',
  title: 'Row Layout: Headers, Padding & TOAST',
  minutes: 6,
  difficulty: 'foundational',
  prereqs: ['heap-vs-clustered'],
  keywords: ['alignment', 'padding', 'tuple header', 'toast', 'row format', 'column order', 'pg_column_size', 'dynamic', 'record format', 'postgres', 'mysql', 'sqlite'],
  snippets: {
    ddl: {
      lang: 'sql',
      title: 'Same columns, two orders, two sizes',
      code: [
        '-- Padding-prone: small fields before wide ones.',
        'CREATE TABLE orders_bad (',
        '  id      bigint,        -- 8B, needs 8-byte alignment',
        '  flag    boolean,       -- 1B + 7B padding after it',
        '  qty     integer,       -- 4B',
        '  created timestamptz    -- 8B',
        ');',
        '',
        '-- Padding-free: wide fields first.',
        'CREATE TABLE orders_good (',
        '  id      bigint,        -- 8B',
        '  created timestamptz,   -- 8B',
        '  qty     integer,       -- 4B',
        '  flag    boolean        -- 1B, tail padding only',
        ');',
        '',
        'SELECT pg_column_size(row(1::bigint, true, 1::int, now()::timestamptz));',
      ].join('\n'),
    },
    toast: {
      lang: 'sql',
      title: 'Out-of-line storage for oversized values',
      code: [
        '-- A row wider than ~2kB triggers TOAST:',
        '-- compress first, then move out-of-line in ~2000B chunks.',
        '-- The main row keeps an 18-byte pointer.',
        'ALTER TABLE docs ALTER COLUMN body SET STORAGE EXTERNAL;',
        'ALTER TABLE docs SET (toast_tuple_target = 4096);',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'rl-01',
      beat: 'problem',
      label: 'The row weighs more than its data',
      description:
        'Four columns, 28 bytes of data — yet the stored tuple needs 40: a boolean after a bigint forces 7 alignment-padding bytes, and every tuple pays a 23-byte header plus a null bitmap before the first column even starts.',
      codeRef: { snippetId: 'ddl', highlightLines: [2, 3, 4, 5] },
      metrics: { ioReads: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG tuples carry a 23-byte header and align fields to their natural boundaries; padding is invisible in SQL, visible in pg_column_size.', sourceId: 'pg-docs-toast' },
        { engine: 'mysql-innodb', summary: 'InnoDB packs variable-length columns tightly in its own record format — the padding story differs per engine.', sourceId: 'mysql-docs-rowformat' },
        { engine: 'sqlite', summary: 'SQLite byte-packs records with no alignment at all — this problem does not exist there.', sourceId: 'sqlite-fileformat' },
      ],
      scene: rowLayoutScenes[0],
    },
    {
      id: 'rl-02',
      beat: 'technique',
      label: 'Order columns by alignment',
      description:
        'Declare fixed-width columns from widest alignment to narrowest: 8-byte fields first, then 4, then 2, then 1 and variable-length last. Same data, zero interior padding — millions of rows shrink by a third with no query change.',
      codeRef: { snippetId: 'ddl', highlightLines: [9, 10, 11, 12, 13, 14] },
      metrics: { ioReads: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'Column order is a physical storage decision; measure candidates with pg_column_size(row(…)).', sourceId: 'pg-docs-toast' },
        { engine: 'mysql-innodb', summary: 'InnoDB stores variable-length parts compactly regardless of order, but fixed-width-first still helps page packing.', sourceId: 'mysql-docs-rowformat' },
        { engine: 'sqlite', summary: 'Order is irrelevant to record size in SQLite — only content length matters.', sourceId: 'sqlite-fileformat' },
      ],
      scene: rowLayoutScenes[1],
    },
    {
      id: 'rl-03',
      beat: 'technique',
      label: 'Oversized values move out-of-line (TOAST)',
      description:
        'A row wider than ~2kB triggers TOAST: values are compressed first, then moved to a shadow table in ~2000-byte chunks. The main row keeps an 18-byte pointer — so hot pages stay cacheable and rows never span pages.',
      codeRef: { snippetId: 'toast', highlightLines: [1, 2, 3] },
      metrics: { ioReads: 2 },
      engineNotes: [
        { engine: 'postgres', summary: 'TOAST triggers above TOAST_TUPLE_THRESHOLD (~2kB); out-of-line values are chunked (~2000B) and referenced by an 18-byte pointer.', sourceId: 'pg-docs-toast' },
        { engine: 'mysql-innodb', summary: 'InnoDB\u2019s equivalent is overflow pages behind 20-byte pointers, governed by ROW_FORMAT (next step).', sourceId: 'mysql-docs-rowformat' },
        { engine: 'sqlite', summary: 'SQLite has no out-of-line mechanism: large values live in the record itself, spilling across overflow pages only when huge.', sourceId: 'sqlite-fileformat' },
      ],
      scene: rowLayoutScenes[2],
    },
    {
      id: 'rl-04',
      beat: 'insight',
      label: 'InnoDB row formats: DYNAMIC vs COMPACT',
      description:
        'InnoDB chooses per table: DYNAMIC (the default) stores long values fully off-page behind a 20-byte pointer; COMPACT keeps the first 768 bytes inline. Row format is a deliberate trade between in-page locality and clustered-index density.',
      codeRef: { snippetId: 'toast', highlightLines: [1, 2] },
      metrics: { ioReads: 2 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG has no per-table row format choice — TOAST strategies (PLAIN/EXTENDED/EXTERNAL/MAIN) are the per-column knobs.', sourceId: 'pg-docs-toast' },
        { engine: 'mysql-innodb', summary: 'DYNAMIC stores long variable-length values fully off-page with a 20-byte pointer; COMPACT stores a 768-byte prefix inline.', sourceId: 'mysql-docs-rowformat' },
        { engine: 'sqlite', summary: 'SQLite\u2019s single record format has no such switch.', sourceId: 'sqlite-fileformat' },
      ],
      scene: rowLayoutScenes[3],
    },
    {
      id: 'rl-05',
      beat: 'case',
      label: 'The counterexample: SQLite stores the same row smaller',
      description:
        'Hand the same four columns to SQLite and the record shrinks further: a header of serial types followed by raw content — integers use 1–8 bytes by magnitude, NULL costs zero bytes, no alignment rules at all. When a "padding problem" claim is tested across engines, this is the case that breaks it: padding is a design choice, not physics.',
      codeRef: { snippetId: 'ddl', highlightLines: [9, 10, 11, 12, 13] },
      metrics: { ioReads: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG\u2019s alignment rules buy faster access at the cost of space — a deliberate trade SQLite declines.', sourceId: 'pg-docs-toast' },
        { engine: 'mysql-innodb', summary: 'InnoDB sits between the two: compact record framing with per-format overflow rules.', sourceId: 'mysql-docs-rowformat' },
        { engine: 'sqlite', summary: 'The record format stores a varint header of serial types; content is byte-packed with no alignment.', sourceId: 'sqlite-fileformat' },
      ],
      scene: rowLayoutScenes[4],
    },
    {
      id: 'rl-06',
      beat: 'recap',
      label: 'Decision rule: padding is a schema decision',
      description:
        'Order columns by alignment, keep hot rows under the TOAST threshold, put oversized payloads in their own columns (or tables) so the hot row stays small, and audit with pg_column_size. Storage layout is one of the few optimizations that touches every row of every query.',
      codeRef: { snippetId: 'ddl', highlightLines: [9, 15] },
      engineNotes: [
        { engine: 'postgres', summary: 'pg_column_size / pg_total_relation_size make layout measurable; TOAST settings tune the out-of-line threshold.', sourceId: 'pg-docs-toast' },
        { engine: 'mysql-innodb', summary: 'Pick ROW_FORMAT deliberately; DYNAMIC is the sensible default for new tables.', sourceId: 'mysql-docs-rowformat' },
        { engine: 'sqlite', summary: 'In SQLite, row weight is purely content weight — normalize large blobs to a side table when they dominate.', sourceId: 'sqlite-fileformat' },
      ],
      scene: rowLayoutScenes[5],
    },
  ],
  sources: [
    SOURCES['pg-docs-toast'],
    SOURCES['mysql-docs-rowformat'],
    SOURCES['sqlite-fileformat'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'A boolean column sits between two bigint columns in a PostgreSQL table with 50M rows. What is the cheapest way to reclaim the padding?',
    options: [
      'VACUUM FULL the table',
      'Reorder columns wide-to-narrow and rebuild the table — column order is physical layout',
      'Increase fillfactor on the table',
      'Convert the boolean to text',
    ],
    correctIndex: 1,
    explanation:
      'Alignment padding depends on column order. PG aligns each field to its natural boundary, so declaring 8-byte fields first removes the forced padding; a table rebuild makes it physical. VACUUM only reclaims dead space.',
  },
};
