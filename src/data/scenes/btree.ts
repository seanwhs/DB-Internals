import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * btree-split scenes — B+Tree leaf page overflow, median promotion,
 * sibling pointer update, fillfactor mitigation. 11 deterministic steps.
 *
 * Geometry: root → 2 internal nodes → 4 (later 5) leaf pages + WAL strip.
 * Steps 1–7 use the 4-leaf layout; step 8+ re-lays the tree to 5 leaves
 * (stable node ids make elements glide to their new coordinates).
 */

const VIEW: [number, number] = [960, 460];

// 4-leaf layout (steps 1–7)
const L4 = { w: 200, y: 224, h: 120, xs: [40, 264, 488, 712] as const };
// 5-leaf layout (steps 8+)
const L5 = { w: 168, y: 224, h: 120, xs: [40, 218, 396, 574, 752] as const };

function leaf40(x: number = L4.xs[0], w: number = L4.w, state?: NodeState | undefined) {
  return node({
    id: 'page-40',
    kind: 'page',
    label: 'Leaf · page 40',
    sublabel: 'fillfactor 90 · cold region',
    x,
    y: L4.y,
    width: w,
    height: L4.h,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('1000', '(40,1)'), cell('1010', '(40,2)'), cell('1020', '(40,3)'), cell('1030', '(40,4)')],
  });
}

function leaf41(x: number = L4.xs[1], w: number = L4.w, state?: NodeState | undefined) {
  return node({
    id: 'page-41',
    kind: 'page',
    label: 'Leaf · page 41',
    sublabel: 'fillfactor 90',
    x,
    y: L4.y,
    width: w,
    height: L4.h,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('1040', '(41,1)'), cell('1050', '(41,2)'), cell('1060', '(41,3)'), cell('1070', '(41,4)')],
  });
}

function walNode(cells: ReturnType<typeof cell>[] = []) {
  return node({
    id: 'wal',
    kind: 'wal-record',
    label: 'WAL',
    sublabel: 'truncated · most recent records',
    x: 40,
    y: 392,
    width: 880,
    height: 52,
    cells,
  });
}

function walEdges(on: boolean) {
  if (!on) return [];
  return [
    edge({ id: 'wal-p42', from: 'page-42', to: 'wal', kind: 'wal-append', state: 'active', label: 'flush' }),
    edge({ id: 'wal-p43', from: 'page-43', to: 'wal', kind: 'wal-append', state: 'active', label: 'flush' }),
  ];
}

function baseTreeEdges() {
  return [
    edge({ id: 'e-root-l', from: 'root', to: 'node-l', kind: 'pointer', label: '< 1080' }),
    edge({ id: 'e-root-r', from: 'root', to: 'node-r', kind: 'pointer', label: '\u2265 1080' }),
    edge({ id: 'e-l-40', from: 'node-l', to: 'page-40', kind: 'pointer', label: '1000' }),
    edge({ id: 'e-l-41', from: 'node-l', to: 'page-41', kind: 'pointer', label: '1040' }),
    edge({ id: 'e-r-42', from: 'node-r', to: 'page-42', kind: 'pointer', label: '1080' }),
  ];
}

// ————— Step 1 (problem): the descent —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    node({ id: 'root', kind: 'index-node', label: 'Root', sublabel: 'level 2 · (tenant_id, created_at)', x: 380, y: 14, width: 200, height: 60, cells: [cell('1000'), cell('1080')] }),
    node({ id: 'node-l', kind: 'index-node', label: 'Internal A', sublabel: 'page 11', x: 100, y: 108, width: 200, height: 60, cells: [cell('1000'), cell('1040')] }),
    node({ id: 'node-r', kind: 'index-node', label: 'Internal B', sublabel: 'page 12', x: 520, y: 108, width: 200, height: 60, cells: [cell('1080')] }),
    leaf40(),
    leaf41(),
    node({ id: 'page-42', kind: 'page', label: 'Leaf · page 42', sublabel: '6/6 slots used', x: L4.xs[2], y: L4.y, width: L4.w, height: L4.h, state: 'active', cells: [cell('1080', '(42,1)'), cell('1090', '(42,2)'), cell('1100', '(42,3)'), cell('1110', '(42,4)'), cell('1120', '(42,5)'), cell('1130', '(42,6)')] }),
    walNode(),
  ],
  edges: [
    ...baseTreeEdges(),
    edge({ id: 'sib-40-41', from: 'page-40', to: 'page-41', kind: 'sibling' }),
    edge({ id: 'sib-41-42', from: 'page-41', to: 'page-42', kind: 'sibling' }),
  ],
  tokens: [token({ id: 'tok-ins', label: 'INS 1124', x: 600, y: 30, kind: 'write', state: 'moving' })],
  callout: callout('Key 1124 arrives for tenant 7. The index descends root \u2192 internal \u2192 page 42.', 'warn', 616, 14),
});

// ————— Step 2 (problem): nowhere to put 1124 —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['page-42', {
      state: 'conflict',
      sublabel: '6/6 full · incoming 1124',
      cells: [cell('1080', '(42,1)'), cell('1090', '(42,2)'), cell('1100', '(42,3)'), cell('1110', '(42,4)'), cell('1120', '(42,5)'), cell('1130', '(42,6)'), cell('1124', '(42,?)', 'conflict')],
    }],
  ]),
  edges: s1.edges,
  tokens: [token({ id: 'tok-ins', label: 'INS 1124', x: 700, y: 176, kind: 'write', state: 'blocked' })],
  callout: callout('Leaf page 42 is full at fillfactor 90 \u2014 insert 1124 must first split it.', 'warn', 616, 14),
});

// ————— Step 3 (technique): allocate page 43 —————
const s3 = scene({
  viewBox: VIEW,
  nodes: patched(s2.nodes, [
    ['page-42', {
      state: 'active',
      sublabel: 'split pending',
      cells: [cell('1080', '(42,1)'), cell('1090', '(42,2)'), cell('1100', '(42,3)'), cell('1110', '(42,4)'), cell('1120', '(42,5)'), cell('1130', '(42,6)')],
    }],
    ['wal', { cells: [cell('ALLOC p43', 'LSN 0/1A50')] }],
  ]).concat([
    node({ id: 'page-43', kind: 'page', label: 'Leaf · page 43', sublabel: 'new · empty', x: L4.xs[3], y: L4.y, width: L4.w, height: L4.h, state: 'spill', cells: [] }),
  ]),
  edges: [
    ...baseTreeEdges(),
    edge({ id: 'sib-40-41', from: 'page-40', to: 'page-41', kind: 'sibling' }),
    edge({ id: 'sib-41-42', from: 'page-41', to: 'page-42', kind: 'sibling' }),
    edge({ id: 'e-r-43', from: 'node-r', to: 'page-43', kind: 'pointer', label: 'pending', state: 'dashed' }),
    edge({ id: 'sib-42-43', from: 'page-42', to: 'page-43', kind: 'sibling', state: 'dashed' }),
  ],
  tokens: [token({ id: 'tok-ins', label: 'INS 1124', x: 830, y: 176, kind: 'write', state: 'moving' })],
  callout: callout('Allocate page 43 as the right sibling. Space exists before any row moves.', 'info', 616, 14),
});

// ————— Step 4 (technique): median up, halves apart —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['page-42', {
      state: 'mutated',
      sublabel: '4/9 slots · new high key',
      cells: [cell('1080', '(42,1)'), cell('1090', '(42,2)'), cell('1100', '(42,3)'), cell('1110', '(42,4)')],
    }],
    ['page-43', {
      state: 'mutated',
      sublabel: '3/9 slots',
      cells: [cell('1120', '(43,1)'), cell('1124', '(43,2)'), cell('1130', '(43,3)')],
    }],
    ['node-r', { cells: [cell('1080'), cell('1110', 'sep', 'active')] }],
    ['wal', { cells: [cell('ALLOC p43', '0/1A50'), cell('SPLIT p42', '0/1A52')] }],
  ]),
  edges: [
    ...baseTreeEdges(),
    edge({ id: 'sib-40-41', from: 'page-40', to: 'page-41', kind: 'sibling' }),
    edge({ id: 'sib-41-42', from: 'page-41', to: 'page-42', kind: 'sibling' }),
    edge({ id: 'e-r-43', from: 'node-r', to: 'page-43', kind: 'pointer', label: '1110', state: 'active' }),
    edge({ id: 'sib-42-43', from: 'page-42', to: 'page-43', kind: 'sibling', state: 'active' }),
  ],
  tokens: [token({ id: 'tok-ins', label: 'INS 1124', x: 830, y: 176, kind: 'write', state: 'moving' })],
  callout: callout('Median key 1110 is copied up to the parent; rows re-home into two balanced halves.', 'info', 616, 14),
});

// ————— Step 5 (insight): why the median —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['page-42', { state: 'idle', sublabel: 'fillfactor 90' }],
    ['page-43', { state: 'idle', sublabel: 'fillfactor 90' }],
    ['node-r', { cells: [cell('1080'), cell('1110')] }],
  ]),
  edges: s4.edges,
  tokens: [token({ id: 'tok-ins', label: 'INS 1124', x: 640, y: 84, kind: 'write', state: 'done' })],
  callout: callout('Median split keeps both halves \u2265 50% full \u2014 stable routing for any future key.', 'ok', 616, 14),
});

// ————— Step 6 (insight): sibling pointers keep range scans alive —————
const s6 = scene({
  viewBox: VIEW,
  nodes: patched(s5.nodes, [
    ['wal', { cells: [cell('ALLOC p43', '0/1A50'), cell('SPLIT p42', '0/1A52'), cell('SIBL 42\u219243', '0/1A55')] }],
  ]),
  edges: [
    ...baseTreeEdges(),
    edge({ id: 'e-r-43', from: 'node-r', to: 'page-43', kind: 'pointer', label: '1110' }),
    edge({ id: 'sib-40-41', from: 'page-40', to: 'page-41', kind: 'sibling', state: 'active' }),
    edge({ id: 'sib-41-42', from: 'page-41', to: 'page-42', kind: 'sibling', state: 'active' }),
    edge({ id: 'sib-42-43', from: 'page-42', to: 'page-43', kind: 'sibling', state: 'active' }),
  ],
  tokens: [token({ id: 'tok-ins', label: 'RANGE SCAN', x: 640, y: 84, kind: 'query', state: 'moving' })],
  callout: callout('Sibling pointer 42 \u2192 43 closes the leaf chain \u2014 range scans never restart.', 'ok', 616, 14),
});

// ————— Step 7 (insight): durability order — log first, page later —————
const s7 = scene({
  viewBox: VIEW,
  nodes: patched(s6.nodes, [
    ['wal', { cells: [cell('INS p42', '0/1A45'), cell('SPLIT p42', '0/1A52'), cell('SIBL 42\u219243', '0/1A55'), cell('DIRTY 42/43', '0/1A56')] }],
  ]),
  edges: [
    ...baseTreeEdges(),
    edge({ id: 'e-r-43', from: 'node-r', to: 'page-43', kind: 'pointer', label: '1110' }),
    edge({ id: 'sib-42-43', from: 'page-42', to: 'page-43', kind: 'sibling' }),
    ...walEdges(true),
  ],
  tokens: [token({ id: 'tok-ins', label: 'RANGE SCAN', x: 640, y: 84, kind: 'query', state: 'moving' })],
  callout: callout('Log first, page later: WAL carries INSERT \u2192 SPLIT \u2192 sibling fixup before any page flush.', 'ok', 616, 14),
});

// ————— Step 8 (case): the rightmost page keeps splitting —————
const s8Nodes = [
  node({ id: 'root', kind: 'index-node', label: 'Root', sublabel: 'level 2', x: 380, y: 14, width: 200, height: 60, cells: [cell('1000'), cell('1080')] }),
  node({ id: 'node-l', kind: 'index-node', label: 'Internal A', sublabel: 'page 11', x: 110, y: 108, width: 200, height: 60, cells: [cell('1000'), cell('1040')] }),
  node({ id: 'node-r', kind: 'index-node', label: 'Internal B', sublabel: 'page 12', x: 558, y: 108, width: 200, height: 60, cells: [cell('1080'), cell('1110'), cell('1136', 'sep', 'active')] }),
  leaf40(L5.xs[0], L5.w),
  leaf41(L5.xs[1], L5.w),
  node({ id: 'page-42', kind: 'page', label: 'Leaf · page 42', sublabel: 'refilling\u2026', x: L5.xs[2], y: L5.y, width: L5.w, height: L5.h, state: 'active', cells: [cell('1080', '(42,1)'), cell('1090', '(42,2)'), cell('1100', '(42,3)'), cell('1110', '(42,4)')] }),
  node({ id: 'page-43', kind: 'page', label: 'Leaf · page 43', sublabel: 'full again', x: L5.xs[3], y: L5.y, width: L5.w, height: L5.h, state: 'active', cells: [cell('1120', '(43,1)'), cell('1124', '(43,2)'), cell('1130', '(43,3)'), cell('1136', '(43,4)')] }),
  node({ id: 'page-44', kind: 'page', label: 'Leaf · page 44', sublabel: 'new sibling', x: L5.xs[4], y: L5.y, width: L5.w, height: L5.h, state: 'mutated', cells: [cell('1140', '(44,1)'), cell('1144', '(44,2)'), cell('1148', '(44,3)')] }),
  walNode([cell('SPLIT p43', '0/1A60'), cell('SIBL 43\u219244', '0/1A62'), cell('DIRTY 43/44', '0/1A63')]),
];
const s8Edges = [
  ...baseTreeEdges(),
  edge({ id: 'e-r-43', from: 'node-r', to: 'page-43', kind: 'pointer', label: '1110' }),
  edge({ id: 'e-r-44', from: 'node-r', to: 'page-44', kind: 'pointer', label: '1136', state: 'active' }),
  edge({ id: 'sib-40-41', from: 'page-40', to: 'page-41', kind: 'sibling' }),
  edge({ id: 'sib-41-42', from: 'page-41', to: 'page-42', kind: 'sibling' }),
  edge({ id: 'sib-42-43', from: 'page-42', to: 'page-43', kind: 'sibling' }),
  edge({ id: 'sib-43-44', from: 'page-43', to: 'page-44', kind: 'sibling', state: 'active' }),
  ...walEdges(true),
];
const s8 = scene({
  viewBox: VIEW,
  nodes: s8Nodes,
  edges: s8Edges,
  tokens: [token({ id: 'tok-ins', label: 'INS 1148', x: 770, y: 176, kind: 'write', state: 'moving' })],
  callout: callout('Monotonic keys always land rightmost: page 43 refilled and split serially.', 'error', 40, 14),
});

// ————— Step 9 (case): fillfactor as headroom policy —————
const s9 = scene({
  viewBox: VIEW,
  nodes: patched(s8.nodes, [
    ['page-42', { state: 'hit', sublabel: 'ff 80 · headroom' }],
    ['page-43', { state: 'hit', sublabel: 'ff 80 · headroom' }],
    ['page-44', { state: 'hit', sublabel: 'ff 80 · headroom' }],
    ['node-r', { cells: [cell('1080'), cell('1110'), cell('1136')] }],
    ['wal', { cells: [cell('SIBL 42\u219243', '0/1A55'), cell('DIRTY 43/44', '0/1A56'), cell('SPLIT p43', '0/1A60'), cell('REIDX ff80', '0/1A70')] }],
  ]),
  edges: s8Edges,
  tokens: [token({ id: 'tok-ins', label: 'INS 1148', x: 770, y: 176, kind: 'write', state: 'done' })],
  callout: callout('fillfactor = headroom policy: 90 default \u00b7 append-only packs tighter \u00b7 random leaves room.', 'ok', 40, 14),
});

// ————— Step 10 (recap): decision rule —————
const s10 = scene({
  viewBox: VIEW,
  nodes: patched(s9.nodes, [
    ['page-42', { state: 'idle', sublabel: 'fillfactor 80' }],
    ['page-43', { state: 'idle', sublabel: 'fillfactor 80' }],
    ['page-44', { state: 'idle', sublabel: 'fillfactor 80' }],
  ]),
  edges: s8Edges,
  tokens: [],
  callout: callout('Rule: index the access path, size fillfactor for the write pattern, budget WAL for the split rate.', 'ok', 40, 14),
});

// ————— Step 11 (recap): check yourself —————
const s11 = scene({
  viewBox: VIEW,
  nodes: s10.nodes,
  edges: s10.edges,
  tokens: [],
  callout: callout('Checkpoint: trace the split \u2014 descent, allocation, median, sibling, WAL order.', 'ok', 40, 14),
});

export const btreeSplitScenes = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11] as const;
