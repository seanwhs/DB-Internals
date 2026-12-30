import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * isolation-anomalies scenes — the anomaly ladder: lost update,
 * non-repeatable read, phantom, write skew — mapped onto isolation levels
 * and engine defaults. 6 deterministic steps.
 */

const VIEW: [number, number] = [960, 460];

function txnA(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-a', kind: 'txn', label: 'Session A',
    sublabel,
    x: 40, y: 40, width: 220, height: 84,
    ...(state !== undefined ? { state } : {}),
  });
}

function txnB(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-b', kind: 'txn', label: 'Session B',
    sublabel,
    x: 40, y: 170, width: 220, height: 84,
    ...(state !== undefined ? { state } : {}),
  });
}

function stockRow(sublabel: string, state?: NodeState | undefined, val = '1') {
  return node({
    id: 'row-stock', kind: 'row', label: 'stock · sku A-1',
    sublabel,
    x: 350, y: 40, width: 240, height: 84,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('qty', val)],
  });
}

function ledgerNode(sublabel: string, state?: NodeState | undefined, rows = '10 rows') {
  return node({
    id: 'ledger', kind: 'page', label: 'audit log · range query',
    sublabel,
    x: 350, y: 160, width: 240, height: 84,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('matching rows', rows)],
  });
}

function levelNode(sublabel: string, state?: NodeState | undefined, val = 'READ COMMITTED') {
  return node({
    id: 'level', kind: 'buffer', label: 'Isolation level',
    sublabel,
    x: 350, y: 288, width: 240, height: 84,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('current', val)],
  });
}

// ————— Step 1 (problem): the lost update —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    txnA('reads qty=1 · writes 0', 'active'),
    txnB('reads qty=1 · writes 0', 'active'),
    stockRow('read-modify-write in app code'),
    ledgerNode('a range query runs here too'),
    levelNode('default: READ COMMITTED'),
  ],
  edges: [
    edge({ id: 'e-a', from: 'txn-a', to: 'row-stock', kind: 'pointer', state: 'active', label: 'reads then writes' }),
    edge({ id: 'e-b', from: 'txn-b', to: 'row-stock', kind: 'pointer', state: 'active', label: 'reads then writes' }),
  ],
  tokens: [token({ id: 'tok-s', label: '2 sold, 1 item', x: 170, y: 300, kind: 'write', state: 'blocked' })],
  callout: callout('Both sessions read qty=1, both write 0: one sale vanishes. No level below RR stops check-then-write app logic.', 'error', 660, 60),
});

// ————— Step 2 (problem): non-repeatable read and phantoms —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['txn-a', { state: 'active', sublabel: 'same SELECT twice' }],
    ['txn-b', { state: 'hit', sublabel: 'committed an INSERT between' }],
    ['ledger', { state: 'conflict', sublabel: '11 rows the second time', cells: [cell('matching rows', '11 rows', 'conflict')] }],
  ]),
  edges: [
    edge({ id: 'e-a', from: 'txn-a', to: 'row-stock', kind: 'pointer', state: 'active', label: 're-reads' }),
    edge({ id: 'e-b', from: 'txn-b', to: 'ledger', kind: 'pointer', state: 'active', label: 'inserted' }),
  ],
  tokens: [token({ id: 'tok-s', label: 'row set changed', x: 170, y: 300, kind: 'read', state: 'waiting' })],
  callout: callout('Read Committed takes a fresh snapshot per statement: values change mid-transaction and new rows appear in ranges.', 'warn', 660, 60),
});

// ————— Step 3 (technique): Repeatable Read — one snapshot, update guards —————
const s3 = scene({
  viewBox: VIEW,
  nodes: patched(s2.nodes, [
    ['txn-a', { state: 'active', sublabel: 'REPEATABLE READ' }],
    ['txn-b', { state: 'hit', sublabel: 'committed earlier' }],
    ['row-stock', { state: 'hit', sublabel: 'changed by B → A aborts on write', cells: [cell('qty', '0')] }],
    ['ledger', { state: 'hit', sublabel: 'frozen for A: 10 rows', cells: [cell('matching rows', '10 rows', 'hit')] }],
    ['level', { state: 'active', sublabel: 'snapshot at first statement', cells: [cell('current', 'REPEATABLE READ', 'active')] }],
  ]),
  edges: [
    edge({ id: 'e-a', from: 'txn-a', to: 'row-stock', kind: 'wait-for', state: 'conflict', label: 'UPDATE → 40001' }),
  ],
  tokens: [token({ id: 'tok-s', label: '40001', x: 170, y: 300, kind: 'lock-req', state: 'blocked' })],
  callout: callout('RR fixes the snapshot per transaction and refuses stale writes (40001). The lost update dies when the change is one atomic UPDATE.', 'info', 660, 60),
});

// ————— Step 4 (technique): write skew survives RR — SERIALIZABLE ends it —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['txn-a', { state: 'active', sublabel: 'reads a rule, writes another row' }],
    ['txn-b', { state: 'active', sublabel: 'same pattern, disjoint row' }],
    ['row-stock', { state: 'idle', sublabel: 'both write disjoint rows', cells: [cell('qty', '0', 'conflict')] }],
    ['level', { state: 'active', sublabel: 'SSI tracks rw conflicts', cells: [cell('current', 'SERIALIZABLE', 'active')] }],
  ]),
  edges: [
    edge({ id: 'e-a', from: 'txn-a', to: 'row-stock', kind: 'pointer', state: 'active', label: 'SIREAD' }),
    edge({ id: 'e-b', from: 'txn-b', to: 'row-stock', kind: 'pointer', state: 'active', label: 'SIREAD' }),
    edge({ id: 'e-cycle', from: 'txn-a', to: 'txn-b', kind: 'wait-for', state: 'conflict', label: 'rw cycle' }),
    edge({ id: 'e-cycle2', from: 'txn-b', to: 'txn-a', kind: 'wait-for', state: 'conflict', label: 'rw cycle' }),
  ],
  tokens: [token({ id: 'tok-s', label: 'abort one', x: 170, y: 300, kind: 'lock-req', state: 'done' })],
  callout: callout('RR still allows write skew (disjoint writes after shared reads). SERIALIZABLE tracks the read-write cycle and aborts one side.', 'info', 660, 60),
});

// ————— Step 5 (insight): the ladder and the engine defaults —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'PG default: READ COMMITTED' }],
    ['txn-b', { state: 'hit', sublabel: 'MySQL default: REPEATABLE READ' }],
    ['row-stock', { state: 'hit', sublabel: 'locking reads get next-key guards' }],
    ['ledger', { state: 'hit', sublabel: 'SQLite: serializable single writer' }],
    ['level', { state: 'hit', sublabel: 'defaults differ per engine', cells: [cell('current', 'engine-specific', 'hit')] }],
  ]),
  edges: [
    edge({ id: 'e-a', from: 'txn-a', to: 'level', kind: 'pointer', state: 'active', label: 'session default' }),
    edge({ id: 'e-b', from: 'txn-b', to: 'level', kind: 'pointer', state: 'active', label: 'session default' }),
  ],
  tokens: [token({ id: 'tok-s', label: 'SET TRANSACTION', x: 170, y: 300, kind: 'write', state: 'moving' })],
  callout: callout('MySQL RR uses gap/next-key locks for locking reads and turns SERIALIZABLE plain SELECTs into FOR SHARE. SQLite commits writes one at a time.', 'info', 660, 60),
});

// ————— Step 6 (case): the same app on a different default —————
const s6 = scene({
  viewBox: VIEW,
  nodes: patched(s5.nodes, [
    ['txn-a', { state: 'active', sublabel: 'worked at MySQL\u2019s RR default' }],
    ['txn-b', { state: 'conflict', sublabel: 'moved to PG\u2019s RC default' }],
    ['row-stock', { state: 'conflict', sublabel: 'same code: lost update reappears', cells: [cell('qty', '0', 'conflict')] }],
    ['ledger', { state: 'conflict', sublabel: 'phantoms are back too' }],
    ['level', { state: 'conflict', sublabel: 'defaults are not portable', cells: [cell('current', 'engine default', 'conflict')] }],
  ]),
  edges: [
    edge({ id: 'e-a', from: 'txn-a', to: 'level', kind: 'pointer', state: 'active', label: 'assumed' }),
    edge({ id: 'e-b', from: 'txn-b', to: 'row-stock', kind: 'pointer', state: 'conflict', label: 'races again' }),
  ],
  tokens: [token({ id: 'tok-s', label: 'migration', x: 170, y: 300, kind: 'write', state: 'moving' })],
  callout: callout('Case: an app tuned to one engine\u2019s default migrates and the anomaly ladder reappears. Isolation is an explicit choice, per service.', 'error', 660, 60),
});

// ————— Step 7 (recap): decision rule —————
const s7 = scene({
  viewBox: VIEW,
  nodes: patched(s6.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'weakest level that holds your invariants' }],
    ['txn-b', { state: 'hit', sublabel: 'retry the whole txn on 40001' }],
    ['row-stock', { state: 'hit', sublabel: 'atomic UPDATE over read-then-write' }],
    ['ledger', { state: 'hit', sublabel: 'ranges need RR or SERIALIZABLE' }],
    ['level', { state: 'hit', sublabel: 'chosen deliberately, not by default' }],
  ]),
  edges: [
    edge({ id: 'e-a', from: 'txn-a', to: 'level', kind: 'pointer', state: 'active', label: 'choose' }),
    edge({ id: 'e-b', from: 'txn-b', to: 'level', kind: 'pointer', state: 'active', label: 'choose' }),
  ],
  tokens: [],
  callout: callout('Rule: prefer one atomic statement; level up only for invariants plain updates cannot express; always pair 40001 with a full-txn retry.', 'ok', 660, 60),
});

export const isolationAnomalyScenes = [s1, s2, s3, s4, s5, s6, s7] as const;
