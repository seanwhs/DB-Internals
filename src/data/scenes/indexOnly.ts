import type { NodeState } from '../types';
import { callout, cell, edge, node, scene, token } from './kit';

/**
 * index-only-scan scenes — Seq Scan vs Index Scan vs Index-Only Scan,
 * the visibility map, heap fetches after writes. 6 deterministic steps.
 */

const VIEW: [number, number] = [960, 460];

function tableNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'payments-table', kind: 'table', label: 'payments', sublabel,
    x: 40, y: 40, width: 240, height: 130,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('t42 · 9.00'), cell('t42 · 7.50'), cell('t17 · 3.20'), cell('t42 · 8.10')],
  });
}

function indexNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'idx', kind: 'index-node', label: 'idx_payments_tenant_amount', sublabel,
    x: 400, y: 40, width: 320, height: 64,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('42 \u2192 9.00'), cell('42 \u2192 7.50'), cell('42 \u2192 8.10')],
  });
}

function vmNode(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'vm', kind: 'page', label: 'Visibility Map', sublabel,
    x: 400, y: 140, width: 320, height: 100,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function resultNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'result', kind: 'table', label: 'sum(amount) · tenant 42', sublabel,
    x: 400, y: 280, width: 320, height: 80,
    ...(state !== undefined ? { state } : {}),
  });
}

function vmHealthy() {
  return [
    cell('blk 0', 'all-vis', 'hit'), cell('blk 1', 'all-vis', 'hit'),
    cell('blk 2', 'all-vis', 'hit'), cell('blk 3', 'all-vis', 'hit'),
  ];
}

function vmDirty() {
  return [
    cell('blk 0', 'all-vis', 'hit'), cell('blk 1', 'all-vis', 'hit'),
    cell('blk 2', 'not-all-vis', 'conflict'), cell('blk 3', 'all-vis', 'hit'),
  ];
}

// ————— Step 1 (problem): Seq Scan reads 12,000 pages —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [tableNode('1.2M rows · 12,000 pages', 'active'), resultNode('Seq Scan · pending')],
  edges: [edge({ id: 'e-scan', from: 'payments-table', to: 'result', kind: 'pointer', state: 'active', label: 'read all pages' })],
  tokens: [token({ id: 'tok-q', label: 'QUERY', x: 160, y: 220, kind: 'query', state: 'moving' })],
  callout: callout('Seq Scan: 12,000 pages read to aggregate 38,000 rows of tenant 42.', 'warn', 40, 300),
});

// ————— Step 2 (technique): build the covering index —————
const s2 = scene({
  viewBox: VIEW,
  nodes: [
    tableNode('1.2M rows · 12,000 pages'),
    indexNode('build · (tenant_id, amount)', 'mutated'),
    resultNode('Seq Scan · pending'),
  ],
  edges: [edge({ id: 'e-scan', from: 'payments-table', to: 'result', kind: 'pointer', state: 'active', label: 'read all pages' })],
  tokens: [token({ id: 'tok-q', label: 'CREATE INDEX', x: 160, y: 220, kind: 'write', state: 'moving' })],
  callout: callout('Covering index on (tenant_id, amount): filter and aggregation live in the index.', 'info', 40, 300),
});

// ————— Step 3 (insight): index-only scan + visibility map —————
const s3 = scene({
  viewBox: VIEW,
  nodes: [
    tableNode('untouched · all-visible', 'hit'),
    indexNode('covering', 'active'),
    vmNode('all pages all-visible', 'hit', vmHealthy()),
    resultNode('Index Only · Heap Fetches: 0', 'hit'),
  ],
  edges: [
    edge({ id: 'e-idx-vm', from: 'idx', to: 'vm', kind: 'pointer', state: 'active', label: 'all-visible?' }),
    edge({ id: 'e-idx-res', from: 'idx', to: 'result', kind: 'pointer', state: 'active', label: 'heap fetches: 0' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'QUERY', x: 560, y: 120, kind: 'query', state: 'moving' })],
  callout: callout('All-visible pages skip the heap entirely: Buffers hit=420 vs read=12000.', 'ok', 40, 300),
});

// ————— Step 4 (case): unvacuumed table — heap fetches return —————
const s4 = scene({
  viewBox: VIEW,
  nodes: [
    tableNode('recent UPDATEs · dead tuples', 'conflict'),
    indexNode('covering', 'active'),
    vmNode('blk 2 not all-visible', 'conflict', vmDirty()),
    resultNode('Heap Fetches: 87,000', 'conflict'),
  ],
  edges: [
    edge({ id: 'e-idx-vm', from: 'idx', to: 'vm', kind: 'pointer', state: 'conflict', label: 'not all-visible' }),
    edge({ id: 'e-idx-res', from: 'idx', to: 'result', kind: 'pointer', state: 'conflict', label: 'heap fetch per row' }),
    edge({ id: 'e-heap', from: 'idx', to: 'payments-table', kind: 'pointer', state: 'conflict', label: 'fetch' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'QUERY', x: 560, y: 120, kind: 'query', state: 'blocked' })],
  callout: callout('A not-all-visible page forces a heap visit per row \u2014 the plan silently degrades.', 'error', 40, 300),
});

// ————— Step 5 (recap): decision rule —————
const s5 = scene({
  viewBox: VIEW,
  nodes: [
    tableNode('post-VACUUM', 'hit'),
    indexNode('covering', 'idle'),
    vmNode('all pages all-visible', 'hit', vmHealthy()),
    resultNode('Heap Fetches: 0', 'hit'),
  ],
  edges: [
    edge({ id: 'e-idx-vm', from: 'idx', to: 'vm', kind: 'pointer', state: 'active', label: 'all-visible' }),
    edge({ id: 'e-idx-res', from: 'idx', to: 'result', kind: 'pointer', state: 'active', label: 'heap fetches: 0' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'VACUUM', x: 160, y: 220, kind: 'flush', state: 'done' })],
  callout: callout('Rule: covering index + VACUUM cadence + INCLUDE() for payload columns.', 'ok', 40, 300),
});

// ————— Step 6 (recap): check yourself —————
const s6 = scene({
  viewBox: VIEW,
  nodes: s5.nodes,
  edges: s5.edges,
  tokens: [],
  callout: callout('Checkpoint: why does EXPLAIN show Heap Fetches: 87,000 after a busy hour?', 'ok', 40, 300),
});

export const indexOnlyScenes = [s1, s2, s3, s4, s5, s6] as const;
