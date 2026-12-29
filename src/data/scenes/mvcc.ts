import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * mvcc-visibility scenes — snapshot isolation across concurrent transactions
 * (xmin/xmax version chains, visibility rules, vacuum pressure).
 * 5 deterministic steps (stub lesson).
 */

const VIEW: [number, number] = [960, 460];

function writerTxn(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-w', kind: 'txn', label: 'Writer · xid 205', sublabel,
    x: 40, y: 40, width: 200, height: 90,
    ...(state !== undefined ? { state } : {}),
  });
}

function readerTxn(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-r', kind: 'txn', label: 'Reader · snapshot 204', sublabel,
    x: 40, y: 170, width: 200, height: 90,
    ...(state !== undefined ? { state } : {}),
  });
}

function v1Node(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'row-v1', kind: 'row', label: 'orders row · v1', sublabel,
    x: 340, y: 40, width: 260, height: 60,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('status', 'received')],
  });
}

function v2Node(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'row-v2', kind: 'row', label: 'orders row · v2', sublabel,
    x: 340, y: 130, width: 260, height: 60,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('status', 'shipped')],
  });
}

function vacNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'vacuum', kind: 'page', label: 'VACUUM', sublabel,
    x: 340, y: 230, width: 260, height: 60,
    ...(state !== undefined ? { state } : {}),
  });
}

// ————— Step 1 (problem): lock-based storage blocks readers —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    writerTxn('UPDATE in flight', 'active'),
    readerTxn('blocked on writer', 'locked'),
  ],
  edges: [edge({ id: 'e-block', from: 'txn-w', to: 'txn-r', kind: 'wait-for', state: 'conflict', label: 'blocks' })],
  tokens: [token({ id: 'tok-r', label: 'SELECT', x: 150, y: 150, kind: 'read', state: 'blocked' })],
  callout: callout('Without versions, every reader queues behind the writer\u2019s lock.', 'warn', 650, 60),
});

// ————— Step 2 (technique): MVCC — new version, no locks —————
const s2 = scene({
  viewBox: VIEW,
  nodes: [
    writerTxn('UPDATE in flight', 'active'),
    readerTxn('reads v1 freely', 'active'),
    v1Node('xmin 100 · xmax 205', 'active'),
    v2Node('xmin 205 · uncommitted', 'conflict'),
  ],
  edges: [
    edge({ id: 'e-w2', from: 'txn-w', to: 'row-v2', kind: 'pointer', state: 'active', label: 'writes' }),
    edge({ id: 'e-r1', from: 'txn-r', to: 'row-v1', kind: 'pointer', state: 'active', label: 'snapshot read' }),
    edge({ id: 'e-chain', from: 'row-v1', to: 'row-v2', kind: 'pointer', state: 'dashed', label: 'version chain' }),
  ],
  tokens: [token({ id: 'tok-r', label: 'SELECT', x: 150, y: 150, kind: 'read', state: 'moving' })],
  callout: callout('MVCC: the writer chains a new version; readers never block and are never blocked.', 'info', 650, 60),
});

// ————— Step 3 (insight): the visibility rule —————
const s3 = scene({
  viewBox: VIEW,
  nodes: [
    writerTxn('uncommitted', 'active'),
    readerTxn('sees v1 only', 'active'),
    v1Node('xmax 205 not yet committed \u2192 visible', 'hit'),
    v2Node('xmin 205 in flight \u2192 invisible', 'conflict'),
  ],
  edges: [
    edge({ id: 'e-w2', from: 'txn-w', to: 'row-v2', kind: 'pointer', state: 'active', label: 'writes' }),
    edge({ id: 'e-r1', from: 'txn-r', to: 'row-v1', kind: 'pointer', state: 'active', label: 'visible' }),
    edge({ id: 'e-chain', from: 'row-v1', to: 'row-v2', kind: 'pointer', state: 'dashed', label: 'version chain' }),
  ],
  tokens: [token({ id: 'tok-r', label: 'visibility?', x: 150, y: 150, kind: 'read', state: 'moving' })],
  callout: callout('Visible = xmin committed before my snapshot AND xmax not committed before it.', 'ok', 650, 60),
});

// ————— Step 4 (case): long readers pin dead versions —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['txn-w', { state: 'hit', sublabel: 'committed' }],
    ['txn-r', { state: 'locked', sublabel: 'still open · hour 3' }],
    ['row-v1', { state: 'spill', sublabel: 'dead · pinned by snapshot 204' }],
    ['row-v2', { state: 'hit', sublabel: 'xmin 205 · committed' }],
  ]).concat([vacNode('blocked: oldest snapshot 204', 'conflict')]),
  edges: [
    edge({ id: 'e-r1', from: 'txn-r', to: 'row-v1', kind: 'pointer', state: 'conflict', label: 'still needs' }),
    edge({ id: 'e-vac', from: 'vacuum', to: 'row-v1', kind: 'pointer', state: 'conflict', label: 'cannot clean' }),
    edge({ id: 'e-chain', from: 'row-v1', to: 'row-v2', kind: 'pointer', state: 'dashed', label: 'version chain' }),
  ],
  tokens: [token({ id: 'tok-r', label: 'idle txn', x: 150, y: 150, kind: 'read', state: 'waiting' })],
  callout: callout('One idle reader pins xmin 204: VACUUM cannot remove v1 \u2014 dead-tuple bloat grows.', 'error', 650, 60),
});

// ————— Step 5 (recap): snapshot hygiene —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['txn-r', { state: 'hit', sublabel: 'committed · snapshot released' }],
    ['row-v1', { state: 'dead', sublabel: 'removed by VACUUM' }],
    ['vacuum', { state: 'hit', sublabel: 'cleaned' }],
  ]),
  edges: [
    edge({ id: 'e-vac', from: 'vacuum', to: 'row-v1', kind: 'pointer', state: 'active', label: 'cleaned' }),
  ],
  tokens: [],
  callout: callout('Rule: keep readers short, monitor oldest-xid lag, let VACUUM keep up.', 'ok', 650, 60),
});

export const mvccScenes = [s1, s2, s3, s4, s5] as const;
