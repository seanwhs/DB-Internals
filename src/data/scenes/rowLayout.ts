import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * row-layout scenes — what a row really weighs: tuple header, null bitmap,
 * alignment padding, TOAST for oversized values, and how InnoDB/SQLite lay
 * the same data out. 6 deterministic steps.
 */

const VIEW: [number, number] = [960, 460];

function tupleNode(sublabel: string, cells: ReturnType<typeof cell>[], state?: NodeState | undefined) {
  return node({
    id: 'tuple', kind: 'row', label: 'Heap tuple · orders row',
    sublabel,
    x: 40, y: 40, width: 430, height: 210,
    ...(state !== undefined ? { state } : {}),
    cells,
  });
}

function hdrNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'hdr', kind: 'buffer', label: 'Tuple header',
    sublabel,
    x: 40, y: 290, width: 430, height: 80,
    ...(state !== undefined ? { state } : {}),
  });
}

function toastNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'toast', kind: 'page', label: 'pg_toast_<oid>',
    sublabel,
    x: 530, y: 40, width: 390, height: 130,
    ...(state !== undefined ? { state } : {}),
  });
}

function offPageNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'offpage', kind: 'page', label: 'InnoDB overflow page',
    sublabel,
    x: 530, y: 200, width: 390, height: 100,
    ...(state !== undefined ? { state } : {}),
  });
}

function sqliteNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'sqlite', kind: 'page', label: 'SQLite record',
    sublabel,
    x: 530, y: 330, width: 390, height: 90,
    ...(state !== undefined ? { state } : {}),
  });
}

// ————— Step 1 (problem): the row is bigger than its data —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    tupleNode('28 bytes of data → 40 bytes stored', [
      cell('id · int8', '8B', 'hit'),
      cell('flag · bool', '1B + 7 pad', 'conflict'),
      cell('qty · int4', '4B'),
      cell('created · timestamptz', '8B', 'hit'),
    ]),
    hdrNode('23B header + null bitmap, before any column'),
  ],
  edges: [],
  tokens: [token({ id: 'tok-m', label: 'pg_column_size = 40', x: 700, y: 240, kind: 'read', state: 'done' })],
  callout: callout('Fields are aligned to their natural boundaries: a bool after an int8 forces 7 padding bytes. Column order is storage cost.', 'warn', 560, 40),
});

// ————— Step 2 (technique): order columns by alignment —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['tuple', { sublabel: 'same data → 28 bytes, zero padding', state: 'mutated', cells: [
      cell('id · int8', '8B', 'hit'),
      cell('created · timestamptz', '8B', 'hit'),
      cell('qty · int4', '4B', 'hit'),
      cell('flag · bool', '1B', 'hit'),
    ] }],
    ['hdr', { state: 'hit', sublabel: 'header unchanged · body tighter' }],
  ]),
  edges: [],
  tokens: [token({ id: 'tok-m', label: '30% smaller', x: 700, y: 240, kind: 'write', state: 'done' })],
  callout: callout('Declare fixed-width columns from largest alignment to smallest, variadic last. Padding disappears without touching a single query.', 'info', 560, 40),
});

// ————— Step 3 (technique): oversized values live out-of-line (TOAST) —————
const s3 = scene({
  viewBox: VIEW,
  nodes: patched(s2.nodes, [
    ['tuple', { sublabel: 'row > ~2kB triggers TOAST', cells: [
      cell('id · int8', '8B', 'hit'),
      cell('qty · int4', '4B', 'hit'),
      cell('payload · jsonb', '18B pointer', 'active'),
    ] }],
    ['hdr', { state: 'idle', sublabel: 'main row stays small' }],
  ]).concat([toastNode('chunks of ~2000B, compressed first', 'active')]),
  edges: [
    edge({ id: 'e-toast', from: 'tuple', to: 'toast', kind: 'pointer', state: 'active', label: '18-byte pointer' }),
  ],
  tokens: [token({ id: 'tok-m', label: 'TOAST', x: 700, y: 240, kind: 'write', state: 'moving' })],
  callout: callout('Values wider than ~2kB are compressed and/or chunked out-of-line; the main row keeps an 18-byte pointer and stays cacheable.', 'info', 560, 40),
});

// ————— Step 4 (insight): InnoDB row formats — DYNAMIC off-page —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['tuple', { label: 'InnoDB clustered record', sublabel: 'DYNAMIC (default): pointer only', cells: [
      cell('PK', 'clustered key', 'hit'),
      cell('payload', '20-byte pointer', 'active'),
    ] }],
    ['toast', { state: 'idle', sublabel: 'long values: fully off-page' }],
  ]).concat([offPageNode('holds the whole long value; COMPACT would keep a 768B prefix inline', 'hit')]),
  edges: [
    edge({ id: 'e-off', from: 'tuple', to: 'offpage', kind: 'pointer', state: 'active', label: '20-byte pointer' }),
  ],
  tokens: [token({ id: 'tok-m', label: 'ROW_FORMAT=DYNAMIC', x: 700, y: 240, kind: 'read', state: 'done' })],
  callout: callout('DYNAMIC stores long values entirely off-page behind a 20-byte pointer; COMPACT inline 768 bytes — chosen per table via ROW_FORMAT.', 'info', 560, 40),
});

// ————— Step 5 (insight): SQLite — byte-packed records, no padding —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['toast', { state: 'idle', sublabel: 'no analogue: long values live inline' }],
    ['offpage', { state: 'idle', sublabel: 'no analogue either' }],
    ['tuple', { sublabel: 'in SQLite this is one record', cells: [
      cell('header', 'serial types', 'hit'),
      cell('id', 'varint', 'hit'),
      cell('payload', 'bytes as-is', 'hit'),
    ] }],
  ]).concat([sqliteNode('byte-packed: no alignment padding; NULL costs 0 bytes; ints 1–8B by magnitude', 'hit')]),
  edges: [
    edge({ id: 'e-rec', from: 'tuple', to: 'sqlite', kind: 'pointer', state: 'active', label: 'record format' }),
  ],
  tokens: [token({ id: 'tok-m', label: 'no padding', x: 700, y: 240, kind: 'read', state: 'done' })],
  callout: callout('SQLite records are byte-packed varint headers plus raw content: no alignment rules, no wasted bytes — a different design point entirely.', 'info', 560, 40),
});

// ————— Step 6 (recap): decision rule —————
const s6 = scene({
  viewBox: VIEW,
  nodes: patched(s5.nodes, [
    ['tuple', { state: 'hit', sublabel: 'ordered, tight, audited' }],
    ['hdr', { state: 'hit', sublabel: 'header fixed · body yours' }],
    ['toast', { state: 'idle', sublabel: 'out-of-line by design' }],
    ['offpage', { state: 'idle', sublabel: 'row format per table' }],
    ['sqlite', { state: 'idle', sublabel: 'byte-packed' }],
  ]),
  edges: [],
  tokens: [],
  callout: callout('Rule: order columns by alignment, keep hot rows under ~2kB, audit with pg_column_size — padding is a schema decision.', 'ok', 560, 40),
});

export const rowLayoutScenes = [s1, s2, s3, s4, s5, s6] as const;
