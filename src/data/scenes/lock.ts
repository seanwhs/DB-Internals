import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * deadlock-cycle scenes — two-transaction lock acquisition in opposite
 * order, wait-for graph cycle, victim abort, prevention & retries.
 * 10 deterministic steps.
 */

const VIEW: [number, number] = [960, 460];

function txnA(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'txn-a', kind: 'txn', label: 'T1 · transfer #501', sublabel,
    x: 60, y: 70, width: 230, height: 110,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function txnB(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'txn-b', kind: 'txn', label: 'T2 · transfer #502', sublabel,
    x: 670, y: 70, width: 230, height: 110,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function row1(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'row-1', kind: 'row', label: 'row-1 · acct 1001', sublabel,
    x: 380, y: 36, width: 200, height: 56,
    ...(state !== undefined ? { state } : {}),
  });
}

function row2(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'row-2', kind: 'row', label: 'row-2 · acct 2002', sublabel,
    x: 380, y: 170, width: 200, height: 56,
    ...(state !== undefined ? { state } : {}),
  });
}

function lockA1(state?: NodeState | undefined) {
  return node({
    id: 'lock-a1', kind: 'lock', label: 'T1 lock',
    x: 584, y: 38, width: 64, height: 52,
    ...(state !== undefined ? { state } : {}),
  });
}

function lockB2(state?: NodeState | undefined) {
  return node({
    id: 'lock-b2', kind: 'lock', label: 'T2 lock',
    x: 312, y: 168, width: 64, height: 52,
    ...(state !== undefined ? { state } : {}),
  });
}

function walNode(cells: ReturnType<typeof cell>[]) {
  return node({
    id: 'wal', kind: 'wal-record', label: 'WAL', sublabel: 'most recent records',
    x: 40, y: 392, width: 880, height: 52,
    cells,
  });
}

function calloutAt(text: string, tone: 'info' | 'warn' | 'error' | 'ok') {
  return callout(text, tone, 340, 268);
}

// ————— Step 1 (problem): two transfers, opposite orders —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    txnA('holds: row-1', 'active', [cell('has', 'row-1', 'hit')]),
    txnB('holds: row-2', 'active', [cell('has', 'row-2', 'hit')]),
    row1('locked by T1', 'active'),
    row2('locked by T2', 'active'),
    lockA1('active'),
    lockB2('active'),
    walNode([cell('UPDATE row-1', '0/301')]),
  ],
  edges: [
    edge({ id: 'e-a1', from: 'txn-a', to: 'lock-a1', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-b2', from: 'txn-b', to: 'lock-b2', kind: 'pointer', state: 'active', label: 'holds' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'T1 \u2192 row-2', x: 470, y: 260, kind: 'lock-req', state: 'moving' }),
  ],
  callout: calloutAt('T1 updated row-1; T2 updated row-2. Row locks are held until commit.', 'warn'),
});

// ————— Step 2 (problem): the wait-for cycle forms —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['txn-a', { cells: [cell('has', 'row-1', 'hit'), cell('wants', 'row-2', 'conflict')] }],
    ['txn-b', { cells: [cell('has', 'row-2', 'hit'), cell('wants', 'row-1', 'conflict')] }],
    ['row-1', { state: 'conflict', sublabel: 'contended' }],
    ['row-2', { state: 'conflict', sublabel: 'contended' }],
    ['wal', { cells: [cell('UPDATE row-1', '0/301'), cell('UPDATE row-2', '0/305')] }],
  ]),
  edges: [
    edge({ id: 'e-a1', from: 'txn-a', to: 'lock-a1', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-b2', from: 'txn-b', to: 'lock-b2', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-a-w2', from: 'txn-a', to: 'row-2', kind: 'wait-for', state: 'conflict', label: 'waits' }),
    edge({ id: 'e-b-w1', from: 'txn-b', to: 'row-1', kind: 'wait-for', state: 'conflict', label: 'waits' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'T1 \u2194 T2', x: 480, y: 130, kind: 'lock-req', state: 'blocked' }),
  ],
  callout: calloutAt('T1 waits on row-2 (held by T2); T2 waits on row-1 (held by T1): a cycle.', 'error'),
});

// ————— Step 3 (technique): the detector picks a victim —————
const s3 = scene({
  viewBox: VIEW,
  nodes: patched(s2.nodes, [
    ['txn-b', { state: 'locked', sublabel: 'victim candidate · least undo' }],
    ['txn-a', { sublabel: 'waits \u00b7 deadlock_timeout 1s' }],
  ]),
  edges: [
    edge({ id: 'e-a1', from: 'txn-a', to: 'lock-a1', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-b2', from: 'txn-b', to: 'lock-b2', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-a-w2', from: 'txn-a', to: 'row-2', kind: 'wait-for', state: 'conflict', label: 'waits' }),
    edge({ id: 'e-b-w1', from: 'txn-b', to: 'row-1', kind: 'wait-for', state: 'conflict', label: 'waits' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'DETECTOR', x: 480, y: 130, kind: 'query', state: 'moving' }),
  ],
  callout: calloutAt('Wait-for graph has a cycle \u2192 detector aborts one transaction as the victim.', 'error'),
});

// ————— Step 4 (technique): abort, release, proceed —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['txn-b', { state: 'dead', sublabel: 'aborted · rolled back', cells: [cell('state', 'ABORTED', 'dead')] }],
    ['txn-a', { state: 'hit', sublabel: 'acquired row-2 · commits', cells: [cell('has', 'row-1', 'hit'), cell('has', 'row-2', 'hit')] }],
    ['row-2', { state: 'hit', sublabel: 'locked by T1' }],
    ['row-1', { state: 'hit', sublabel: 'locked by T1' }],
    ['lock-b2', { state: 'dead' }],
    ['wal', { cells: [cell('UPDATE row-1', '0/301'), cell('UPDATE row-2', '0/305'), cell('ABORT xid 12', '0/310')] }],
  ]),
  edges: [
    edge({ id: 'e-a1', from: 'txn-a', to: 'lock-a1', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-b2', from: 'txn-b', to: 'lock-b2', kind: 'pointer', state: 'dashed' }),
    edge({ id: 'e-a-w2', from: 'txn-a', to: 'row-2', kind: 'pointer', state: 'active', label: 'acquired' }),
    edge({ id: 'e-rollback', from: 'txn-b', to: 'wal', kind: 'wal-append', state: 'active', label: 'rollback' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'T1 commits', x: 480, y: 130, kind: 'write', state: 'done' }),
  ],
  callout: calloutAt('T2 rolls back and releases; T1 acquires row-2 and commits normally.', 'info'),
});

// ————— Step 5 (insight): wait-for graphs and the 1-second fine —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['txn-a', { state: 'idle', sublabel: 'committed' }],
    ['txn-b', { sublabel: 'aborted \u00b7 retry pending' }],
  ]),
  edges: [
    edge({ id: 'e-a1', from: 'txn-a', to: 'lock-a1', kind: 'pointer', label: 'held' }),
    edge({ id: 'e-b2', from: 'txn-b', to: 'lock-b2', kind: 'pointer', state: 'dashed' }),
    edge({ id: 'e-cycle', from: 'txn-b', to: 'txn-a', kind: 'wait-for', state: 'dashed', label: 'cycle (now broken)' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'DETECTOR', x: 480, y: 130, kind: 'query', state: 'done' }),
  ],
  callout: calloutAt('Detection runs per waiter after deadlock_timeout (default 1s) \u2014 cheap path: sleep.', 'ok'),
});

// ————— Step 6 (insight): ordering beats detection —————
const s6 = scene({
  viewBox: VIEW,
  nodes: [
    txnA('locks rows in id order', 'hit', [cell('has', 'row-1', 'hit'), cell('has', 'row-2', 'hit')]),
    txnB('waiting \u00b7 one edge only', 'locked', [cell('wants', 'row-1', 'conflict')]),
    row1('locked by T1', 'active'),
    row2('locked by T1', 'active'),
    lockA1('active'),
    lockB2('idle'),
    walNode([cell('UPDATE row-1', '0/301'), cell('UPDATE row-2', '0/305'), cell('COMMIT xid 11', '0/312')]),
  ],
  edges: [
    edge({ id: 'e-a1', from: 'txn-a', to: 'lock-a1', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-a-w2', from: 'txn-a', to: 'row-2', kind: 'pointer', state: 'active', label: 'acquired 2nd' }),
    edge({ id: 'e-b-w1', from: 'txn-b', to: 'row-1', kind: 'wait-for', state: 'active', label: 'waits (ordered)' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'ORDER BY id', x: 480, y: 130, kind: 'query', state: 'moving' }),
  ],
  callout: calloutAt('One global row order (ORDER BY id FOR UPDATE) makes a cycle impossible.', 'ok'),
});

// ————— Step 7 (case): the retry storm —————
const s7 = scene({
  viewBox: VIEW,
  nodes: patched(s6.nodes, [
    ['txn-a', { state: 'conflict', sublabel: 'retried \u00d73 \u00b7 no backoff', cells: [cell('has', 'row-1', 'hit'), cell('wants', 'row-2', 'conflict')] }],
    ['txn-b', { state: 'conflict', sublabel: 'retried \u00d73 \u00b7 no backoff', cells: [cell('has', 'row-2', 'hit'), cell('wants', 'row-1', 'conflict')] }],
    ['row-1', { state: 'conflict', sublabel: 'contended' }],
    ['row-2', { state: 'conflict', sublabel: 'contended' }],
    ['wal', { cells: [cell('COMMIT xid 11', '0/312'), cell('ABORT xid 13', '0/314'), cell('ABORT xid 14', '0/316'), cell('ABORT xid 15', '0/318')] }],
  ]),
  edges: [
    edge({ id: 'e-a-w2', from: 'txn-a', to: 'row-2', kind: 'wait-for', state: 'conflict', label: 'waits' }),
    edge({ id: 'e-b-w1', from: 'txn-b', to: 'row-1', kind: 'wait-for', state: 'conflict', label: 'waits' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'RETRY LOOP', x: 480, y: 130, kind: 'lock-req', state: 'blocked' }),
  ],
  callout: calloutAt('Naive immediate retries re-deadlock both sides: jitter the backoff, stay idempotent.', 'error'),
});

// ————— Step 8 (case): wider locks, wider cycles —————
const s8 = scene({
  viewBox: VIEW,
  nodes: patched(s7.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'committed', cells: [cell('has', 'row-1', 'hit')] }],
    ['txn-b', { state: 'locked', sublabel: 'REPEATABLE READ', cells: [cell('has', 'row-2', 'hit'), cell('gap?', '2001\u20133001', 'conflict')] }],
    ['row-2', { state: 'conflict', sublabel: 'range 2001\u20133001 guarded' }],
  ]).concat([
    node({ id: 'lock-b-gap', kind: 'lock', label: 'gap lock', x: 584, y: 172, width: 64, height: 52, state: 'conflict' }),
  ]),
  edges: [
    edge({ id: 'e-b2', from: 'txn-b', to: 'lock-b2', kind: 'pointer', state: 'active', label: 'holds' }),
    edge({ id: 'e-gap', from: 'txn-b', to: 'lock-b-gap', kind: 'pointer', state: 'conflict', label: 'next-key' }),
    edge({ id: 'e-b-w1', from: 'txn-b', to: 'row-1', kind: 'wait-for', state: 'conflict', label: 'waits' }),
  ],
  tokens: [
    token({ id: 'tok-victim', label: 'RANGE 2001\u20133001', x: 480, y: 130, kind: 'lock-req', state: 'waiting' }),
  ],
  callout: calloutAt('InnoDB next-key locks span record + gap; PG SERIALIZABLE reports 40001 instead.', 'error'),
});

// ————— Step 9 (recap): decision rule —————
const s9 = scene({
  viewBox: VIEW,
  // I6 structural transition: the gap lock disappears once T2 commits.
  removedNodes: ['lock-b-gap'],
  nodes: [
    txnA('committed', 'hit', [cell('has', 'row-1', 'hit'), cell('has', 'row-2', 'hit')]),
    txnB('retried \u00b7 committed', 'hit', [cell('has', 'row-2', 'hit'), cell('has', 'row-1', 'hit')]),
    row1('committed', 'idle'),
    row2('committed', 'idle'),
    lockA1('idle'),
    lockB2('idle'),
    walNode([cell('ABORT xid 14', '0/316'), cell('COMMIT xid 11', '0/312'), cell('COMMIT xid 16', '0/320')]),
  ],
  edges: [
    edge({ id: 'e-a1', from: 'txn-a', to: 'lock-a1', kind: 'pointer', label: 'held' }),
    edge({ id: 'e-b2', from: 'txn-b', to: 'lock-b2', kind: 'pointer', label: 'held' }),
  ],
  tokens: [],
  callout: calloutAt('Order lock acquisition \u00b7 keep txns short \u00b7 retry 40P01/1213 with jitter \u00b7 FOR UPDATE over read-then-write.', 'ok'),
});

// ————— Step 10 (recap): check yourself —————
const s10 = scene({
  viewBox: VIEW,
  nodes: s9.nodes,
  edges: s9.edges,
  tokens: [],
  callout: calloutAt('Checkpoint: T1 holds row-1 and wants row-2; T2 holds row-2 and wants row-1. What happens?', 'ok'),
});

export const deadlockCycleScenes = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10] as const;
