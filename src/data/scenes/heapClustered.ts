import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * heap-vs-clustered scenes — heap + TID pointers (PostgreSQL) vs clustered
 * primary key storage (InnoDB / WITHOUT ROWID), random-key scattering.
 * 5 deterministic steps (stub lesson).
 */

const VIEW: [number, number] = [960, 460];

function heapNode(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'heap', kind: 'table', label: 'customers · heap', sublabel,
    x: 40, y: 40, width: 220, height: 130,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function emailIdx(sublabel: string = 'leaf: (email, TID)', state?: NodeState | undefined) {
  return node({
    id: 'email-idx', kind: 'index-node', label: 'idx (email)', sublabel,
    x: 40, y: 210, width: 220, height: 60,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('a@x', '\u2192(3,1)'), cell('c@x', '\u2192(7,2)'), cell('g@x', '\u2192(3,7)')],
  });
}

function cluNode(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'clustered', kind: 'table', label: 'InnoDB · clustered by PK', sublabel,
    x: 640, y: 40, width: 280, height: 130,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function secIdx(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'sec-idx', kind: 'index-node', label: 'secondary (email)', sublabel,
    x: 640, y: 210, width: 280, height: 60,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('a@x', '\u2192 pk 1'), cell('c@x', '\u2192 pk 2'), cell('g@x', '\u2192 pk 3')],
  });
}

const HEAP_UNORDERED = [cell('row 3', 'g@x'), cell('row 1', 'a@x'), cell('row 4', 'h@x'), cell('row 2', 'c@x')];
const CLU_ORDERED = [cell('pk 1', 'a@x'), cell('pk 2', 'c@x'), cell('pk 3', 'g@x')];
const CLU_SCRAMBLED = [cell('pk 9c', 'f@x', 'conflict'), cell('pk 41', 'a@x', 'conflict'), cell('pk e2', 'g@x', 'conflict')];

// ————— Step 1 (problem): email lookup without an index —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [heapNode('600k rows · no email index', 'active')],
  edges: [],
  tokens: [token({ id: 'tok-q', label: 'WHERE email = ?', x: 150, y: 220, kind: 'query', state: 'moving' })],
  callout: callout('Seq Scan: every heap page read to find one email.', 'warn', 340, 300),
});

// ————— Step 2 (technique): B-tree on email → TID → heap —————
const s2 = scene({
  viewBox: VIEW,
  nodes: [
    heapNode('unordered rows', 'active', HEAP_UNORDERED),
    emailIdx('leaf: (email, TID)', 'active'),
  ],
  edges: [edge({ id: 'e-tid', from: 'email-idx', to: 'heap', kind: 'pointer', state: 'active', label: 'TID (page,offset)' })],
  tokens: [token({ id: 'tok-q', label: '2 hops', x: 150, y: 180, kind: 'query', state: 'moving' })],
  callout: callout('PostgreSQL: index leaf stores a TID pointing into the heap \u2014 one extra hop.', 'info', 340, 300),
});

// ————— Step 3 (insight): clustered storage — the leaf IS the row —————
const s3 = scene({
  viewBox: VIEW,
  nodes: [
    heapNode('unordered rows', undefined, HEAP_UNORDERED),
    emailIdx(),
    cluNode('rows live in PK order', 'active', CLU_ORDERED),
    secIdx('leaf: (email, PK)', 'active'),
  ],
  edges: [
    edge({ id: 'e-tid', from: 'email-idx', to: 'heap', kind: 'pointer', label: 'TID (page,offset)' }),
    edge({ id: 'e-pk', from: 'sec-idx', to: 'clustered', kind: 'pointer', state: 'active', label: 'PK descent' }),
  ],
  tokens: [token({ id: 'tok-q', label: '2 descents', x: 780, y: 180, kind: 'query', state: 'moving' })],
  callout: callout('InnoDB: the clustered leaf holds the whole row; secondary leaves carry the PK.', 'ok', 340, 300),
});

// ————— Step 4 (case): random UUID keys scatter inserts —————
const s4 = scene({
  viewBox: VIEW,
  nodes: [
    heapNode('heap: appends anywhere free'),
    emailIdx(),
    cluNode('UUIDv4 PK · scattered', 'conflict', CLU_SCRAMBLED),
    secIdx('every leaf carries the UUID', 'conflict'),
  ],
  edges: [
    edge({ id: 'e-tid', from: 'email-idx', to: 'heap', kind: 'pointer', label: 'TID (page,offset)' }),
    edge({ id: 'e-pk', from: 'sec-idx', to: 'clustered', kind: 'pointer', state: 'conflict', label: 'random descent' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'INSERT', x: 780, y: 180, kind: 'write', state: 'blocked' })],
  callout: callout('Random clustered keys scatter inserts: page splits, buffer churn, fat secondary indexes.', 'error', 340, 300),
});

// ————— Step 5 (recap): choose the clustered key deliberately —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['clustered', { state: 'hit', sublabel: 'sequential PK · append-friendly', cells: CLU_ORDERED }],
    ['sec-idx', { state: 'idle', sublabel: 'leaf: (email, PK)' }],
  ]),
  edges: [
    edge({ id: 'e-tid', from: 'email-idx', to: 'heap', kind: 'pointer', label: 'TID (page,offset)' }),
    edge({ id: 'e-pk', from: 'sec-idx', to: 'clustered', kind: 'pointer', label: 'PK descent' }),
  ],
  tokens: [],
  callout: callout('Rule: PG heap + indexes vs InnoDB cluster-by-PK vs SQLite rowid / WITHOUT ROWID.', 'ok', 340, 300),
});

export const heapClusteredScenes = [s1, s2, s3, s4, s5] as const;
