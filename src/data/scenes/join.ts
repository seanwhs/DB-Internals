import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * join-spill scenes — hash join work_mem exhaustion → batch partitioning
 * to temp files, skew hotspot, work_mem blast radius. 10 deterministic steps.
 */

const VIEW: [number, number] = [960, 460];

function buildScan(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'build-scan', kind: 'table', label: 'customers · build side', sublabel,
    x: 40, y: 180, width: 240, height: 100,
    ...(state !== undefined ? { state } : {}),
  });
}

function probeScan(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'probe-scan', kind: 'table', label: 'orders · probe side', sublabel,
    x: 40, y: 40, width: 240, height: 100,
    ...(state !== undefined ? { state } : {}),
  });
}

function hashNode(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'hash-table', kind: 'buffer', label: 'Hash table', sublabel,
    x: 420, y: 60, width: 260, height: 200,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function tempNode(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'temp-files', kind: 'disk', label: 'Temp files', sublabel,
    x: 760, y: 60, width: 160, height: 200,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function resultNode(sublabel: string) {
  return node({
    id: 'result', kind: 'table', label: 'Join output', sublabel,
    x: 420, y: 320, width: 260, height: 90,
  });
}

function coreEdges() {
  return [
    edge({ id: 'e-build', from: 'build-scan', to: 'hash-table', kind: 'pointer', label: 'insert' }),
    edge({ id: 'e-probe', from: 'probe-scan', to: 'hash-table', kind: 'pointer', label: 'probe' }),
    edge({ id: 'e-spill', from: 'hash-table', to: 'temp-files', kind: 'spill', label: 'batch 1\u20137' }),
    edge({ id: 'e-out', from: 'hash-table', to: 'result', kind: 'pointer', label: 'batch 0' }),
    edge({ id: 'e-read', from: 'temp-files', to: 'result', kind: 'pointer', label: 'read back' }),
  ];
}

const BUCKETS_CALM = [
  cell('b0', 'mem'), cell('b1', '390k'), cell('b2', '391k'), cell('b3', '389k'),
  cell('b4', '392k'), cell('b5', '388k'), cell('b6', '391k'), cell('b7', '392k'),
];
const BUCKETS_FULL = [
  cell('b0', 'full', 'conflict'), cell('b1', 'full', 'conflict'), cell('b2', 'full', 'conflict'), cell('b3', 'full', 'conflict'),
  cell('b4', 'full', 'conflict'), cell('b5', 'full', 'conflict'), cell('b6', 'full', 'conflict'), cell('b7', 'full', 'conflict'),
];
const BUCKETS_SKEW = [
  cell('b0', 'mem'), cell('b1', '263k'), cell('b2', '264k'), cell('b3', '262k'),
  cell('b4', '265k'), cell('b5', '1.28M', 'conflict'), cell('b6', '263k'), cell('b7', '264k'),
];
const TEMP_INIT = [
  cell('b1', '11M'), cell('b2', '10M'), cell('b3', '12M'), cell('b4', '11M'),
  cell('b5', '12M'), cell('b6', '12M'), cell('b7', '14M'),
];
const TEMP_SKEW = [
  cell('b1', '8M'), cell('b2', '8M'), cell('b3', '8M'), cell('b4', '8M'),
  cell('b5', '34M', 'conflict'), cell('b6', '8M'), cell('b7', '9M'),
];
const TEMP_EMPTY = [
  cell('b1', '\u2014'), cell('b2', '\u2014'), cell('b3', '\u2014'), cell('b4', '\u2014'),
  cell('b5', '\u2014'), cell('b6', '\u2014'), cell('b7', '\u2014'),
];

// ————— Step 1 (problem): the planner trusts 984 rows —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('12,000,000 rows'),
    buildScan('planner est. 984 rows'),
    hashNode('work_mem 8 MB', undefined, [cell('b0', '120'), cell('b1', '118'), cell('b2', '131'), cell('b3', '109')]),
    tempNode('idle', 'spill'),
    resultNode('pending'),
  ],
  edges: coreEdges(),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 320, y: 210, kind: 'write', state: 'moving' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 320, y: 70, kind: 'read', state: 'moving' }),
  ],
  callout: callout('Stale statistics: the planner sizes the hash for 984 customers. Reality is 3.12M.', 'warn', 40, 320),
});

// ————— Step 2 (problem): the hash table outgrows work_mem —————
const s2 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('12,000,000 rows'),
    buildScan('actual 3,120,000 rows', 'conflict'),
    hashNode('work_mem 8 MB · exceeded', 'conflict', BUCKETS_FULL),
    tempNode('idle', 'spill'),
    resultNode('pending'),
  ],
  edges: coreEdges(),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 320, y: 210, kind: 'write', state: 'blocked' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 320, y: 70, kind: 'read', state: 'waiting' }),
  ],
  callout: callout('Build side \u2248 90 MB \u226b work_mem 8 MB. The executor switches to hybrid batching.', 'warn', 40, 320),
});

// ————— Step 3 (technique): partition the build side —————
const s3 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('12,000,000 rows'),
    buildScan('3.12M · partitioned 1\u20137', 'mutated'),
    hashNode('batch 0 resident', 'active', BUCKETS_CALM),
    tempNode('build · 82 MB', 'spill', TEMP_INIT),
    resultNode('pending'),
  ],
  edges: coreEdges().map((e) => (e.id === 'e-spill' ? { ...e, state: 'active' as const } : e)),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 700, y: 120, kind: 'flush', state: 'moving' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 320, y: 70, kind: 'read', state: 'waiting' }),
  ],
  callout: callout('hash(customer_id) % 8 \u2192 batch 0 stays in RAM, batches 1\u20137 spill to pgsql_tmp.', 'info', 40, 320),
});

// ————— Step 4 (technique): partition the probe side the same way —————
const s4 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('partitioning 1\u20137', 'mutated'),
    buildScan('spilled to disk', 'mutated'),
    hashNode('batch 0 resident', 'active', BUCKETS_CALM),
    tempNode('build+probe · 156 MB', 'spill', TEMP_INIT),
    resultNode('pending'),
  ],
  edges: coreEdges().map((e) => (e.id === 'e-spill' ? { ...e, state: 'active' as const } : e)),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 700, y: 120, kind: 'flush', state: 'done' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 700, y: 150, kind: 'flush', state: 'moving' }),
  ],
  callout: callout('Probe rows hash to the same batches \u2014 only matching partitions ever meet.', 'info', 40, 320),
});

// ————— Step 5 (insight): one hash, both sides —————
const s5 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('reading batches 1\u20133', 'active'),
    buildScan('spilled to disk'),
    hashNode('rebuilding per batch', 'active', BUCKETS_CALM),
    tempNode('184 MB on disk', 'spill', TEMP_INIT),
    resultNode('batch 1\u20133 joined'),
  ],
  edges: coreEdges().map((e) => (e.id === 'e-spill' ? { ...e, state: 'active' as const } : e)),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 700, y: 120, kind: 'flush', state: 'done' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 480, y: 250, kind: 'read', state: 'moving' }),
  ],
  callout: callout('Same hash on both sides: batch k of orders can only match batch k of customers.', 'ok', 40, 320),
});

// ————— Step 6 (insight): batch 0 never touches disk —————
const s6 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('batch 0 streaming', 'hit'),
    buildScan('spilled to disk'),
    hashNode('batch 0 \u2248 8 MB in RAM', 'hit', BUCKETS_CALM),
    tempNode('229 MB on disk', 'spill', TEMP_INIT),
    resultNode('batch 0 joined'),
  ],
  edges: coreEdges(),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 700, y: 120, kind: 'flush', state: 'done' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 480, y: 250, kind: 'read', state: 'done' }),
  ],
  callout: callout('EXPLAIN: Batches: 8 · Memory Usage: 8193kB \u2014 batch 0 is the work_mem budget in action.', 'ok', 40, 320),
});

// ————— Step 7 (case): skew — one batch is a monster —————
const s7 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('reading batch 5 (skew)', 'conflict'),
    buildScan('spilled to disk'),
    hashNode('virtual batch re-spill', 'conflict', BUCKETS_SKEW),
    tempNode('252 MB on disk', 'conflict', TEMP_SKEW),
    resultNode('batch 4 joined'),
  ],
  edges: coreEdges().map((e) => (e.id === 'e-spill' ? { ...e, state: 'conflict' as const } : e)),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 700, y: 120, kind: 'flush', state: 'done' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 700, y: 150, kind: 'flush', state: 'blocked' }),
  ],
  callout: callout('Every NULL customer_id hashes to batch 5: one partition holds 41% of the build side.', 'error', 40, 320),
});

// ————— Step 8 (case): raising work_mem — and its blast radius —————
const s8 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('12,000,000 rows'),
    buildScan('fits in RAM (128 MB)', 'hit'),
    hashNode('work_mem 128 MB · no spill', 'hit', BUCKETS_CALM),
    tempNode('unused', 'idle', TEMP_EMPTY),
    resultNode('single pass'),
  ],
  edges: coreEdges(),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 320, y: 210, kind: 'write', state: 'moving' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 320, y: 70, kind: 'read', state: 'moving' }),
  ],
  callout: callout('SET work_mem = \u2018128MB\u2019 keeps the build in RAM \u2014 but it is per node, per query, per connection.', 'error', 40, 320),
});

// ————— Step 9 (recap): decision rule —————
const s9 = scene({
  viewBox: VIEW,
  nodes: [
    probeScan('read 12M rows total', 'idle'),
    buildScan('post-ANALYZE: 3.12M estimated', 'hit'),
    hashNode('right-sized · Batches: 1', 'hit', BUCKETS_CALM),
    tempNode('unused', 'idle', TEMP_EMPTY),
    resultNode('rows out: 3.12M groups'),
  ],
  edges: coreEdges(),
  tokens: [
    token({ id: 'tok-build', label: 'BUILD', x: 320, y: 210, kind: 'write', state: 'done' }),
    token({ id: 'tok-probe', label: 'PROBE', x: 320, y: 70, kind: 'read', state: 'done' }),
  ],
  callout: callout('ANALYZE first \u2192 shrink the build side \u2192 raise work_mem last, deliberately.', 'ok', 40, 320),
});

// ————— Step 10 (recap): check yourself —————
const s10 = scene({
  viewBox: VIEW,
  nodes: patched(s9.nodes, [['result', { sublabel: 'rows out: 3.12M groups' }]]),
  edges: coreEdges(),
  tokens: [],
  callout: callout('Checkpoint: read EXPLAIN\u2019s Batches and Memory Usage \u2014 what does Batches: 8 mean?', 'ok', 40, 320),
});

export const joinSpillScenes = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10] as const;
