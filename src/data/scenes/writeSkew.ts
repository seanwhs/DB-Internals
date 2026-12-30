import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * write-skew-ssi scenes — snapshot isolation's blind spot (write skew) and
 * how Serializable Snapshot Isolation catches it: SIREAD predicate locks,
 * rw-antidependency edges, abort at commit, retry discipline. 10
 * deterministic steps.
 *
 * Domain: the on-call rota invariant "at least one doctor stays on call",
 * violated by two sessions that each check the rule and then go off call.
 */

const VIEW: [number, number] = [960, 460];

function txnA(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-a', kind: 'txn', label: 'Session A · Dr. Ana',
    sublabel,
    x: 40, y: 40, width: 230, height: 90,
    ...(state !== undefined ? { state } : {}),
  });
}

function txnB(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-b', kind: 'txn', label: 'Session B · Dr. Ben',
    sublabel,
    x: 40, y: 180, width: 230, height: 90,
    ...(state !== undefined ? { state } : {}),
  });
}

function rowAna(sublabel: string, state?: NodeState | undefined, val = 'true') {
  return node({
    id: 'row-ana', kind: 'row', label: 'doctors · Ana',
    sublabel,
    x: 370, y: 40, width: 250, height: 76,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('on_call', val)],
  });
}

function rowBen(sublabel: string, state?: NodeState | undefined, val = 'true') {
  return node({
    id: 'row-ben', kind: 'row', label: 'doctors · Ben',
    sublabel,
    x: 370, y: 150, width: 250, height: 76,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('on_call', val)],
  });
}

function ruleNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'rule', kind: 'page', label: 'Rota invariant',
    sublabel,
    x: 370, y: 260, width: 250, height: 76,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('min on call', '1')],
  });
}

function sireadA(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'lock-a', kind: 'lock', label: 'A · SIREAD',
    sublabel,
    x: 690, y: 40, width: 230, height: 76,
    ...(state !== undefined ? { state } : {}),
  });
}

function sireadB(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'lock-b', kind: 'lock', label: 'B · SIREAD',
    sublabel,
    x: 690, y: 150, width: 230, height: 76,
    ...(state !== undefined ? { state } : {}),
  });
}

// ————— Step 1 (problem): both sessions read the rule under one snapshot —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    txnA('REPEATABLE READ · counts on-call', 'active'),
    txnB('REPEATABLE READ · counts on-call', 'active'),
    rowAna('snapshot: on_call = true'),
    rowBen('snapshot: on_call = true'),
    ruleNode('at least 1 doctor on call'),
  ],
  edges: [
    edge({ id: 'e-r-a', from: 'txn-a', to: 'row-ana', kind: 'pointer', state: 'active', label: 'reads' }),
    edge({ id: 'e-r-b', from: 'txn-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'reads' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'count = 2', x: 190, y: 320, kind: 'read', state: 'done' })],
  callout: callout('Both sessions see 2 doctors on call, so going off call looks safe. Snapshot isolation let each read the same past.', 'warn', 660, 300),
});

// ————— Step 2 (problem): disjoint writes, both commit — invariant broken —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'UPDATE Ana; COMMIT ✓' }],
    ['txn-b', { state: 'hit', sublabel: 'UPDATE Ben; COMMIT ✓' }],
    ['row-ana', { state: 'mutated', sublabel: 'on_call = false', cells: [cell('on_call', 'false')] }],
    ['row-ben', { state: 'mutated', sublabel: 'on_call = false', cells: [cell('on_call', 'false')] }],
    ['rule', { state: 'conflict', sublabel: 'violated: 0 on call' }],
  ]),
  edges: [
    edge({ id: 'e-w-a', from: 'txn-a', to: 'row-ana', kind: 'pointer', state: 'active', label: 'wrote' }),
    edge({ id: 'e-w-b', from: 'txn-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'wrote' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'count = 0', x: 190, y: 320, kind: 'read', state: 'blocked' })],
  callout: callout('Write skew: each wrote a row the other only read. No write-write conflict, so snapshot isolation commits both.', 'error', 660, 300),
});

// ————— Step 3 (technique): SERIALIZABLE = SSI — track reads, don't block —————
const s3 = scene({
  viewBox: VIEW,
  nodes: [
    txnA('SERIALIZABLE · same snapshot reads', 'active'),
    txnB('SERIALIZABLE · same snapshot reads', 'active'),
    rowAna('read at snapshot'),
    rowBen('read at snapshot'),
    ruleNode('still holds', 'hit'),
    sireadA('predicate lock · read of rows', 'active'),
    sireadB('predicate lock · read of rows', 'active'),
  ],
  edges: [
    edge({ id: 'e-sr-a', from: 'txn-a', to: 'lock-a', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-sr-b', from: 'txn-b', to: 'lock-b', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-lock-a', from: 'lock-a', to: 'row-ana', kind: 'pointer', state: 'active', label: 'SIREAD' }),
    edge({ id: 'e-lock-b', from: 'lock-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'SIREAD' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'count = 2', x: 190, y: 320, kind: 'read', state: 'done' })],
  callout: callout('SSI reads exactly like Repeatable Read — but every read is registered as a predicate (SIREAD) lock that never blocks anyone.', 'info', 660, 300),
});

// ————— Step 4 (technique): the rw-antidependency cycle —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['txn-a', { state: 'active', sublabel: 'wrote Ana (B read Ana)' }],
    ['txn-b', { state: 'active', sublabel: 'wrote Ben (A read Ben)' }],
    ['row-ana', { state: 'mutated', sublabel: 'on_call = false', cells: [cell('on_call', 'false')] }],
    ['row-ben', { state: 'mutated', sublabel: 'on_call = false', cells: [cell('on_call', 'false')] }],
    ['rule', { state: 'conflict', sublabel: 'would be violated', cells: [cell('min on call', '1', 'conflict')] }],
  ]),
  edges: [
    edge({ id: 'e-sr-a', from: 'txn-a', to: 'lock-a', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-sr-b', from: 'txn-b', to: 'lock-b', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-rw-a', from: 'txn-a', to: 'txn-b', kind: 'wait-for', state: 'conflict', label: 'A read Ben\u2019s new state' }),
    edge({ id: 'e-rw-b', from: 'txn-b', to: 'txn-a', kind: 'wait-for', state: 'conflict', label: 'B read Ana\u2019s new state' }),
    edge({ id: 'e-lock-a', from: 'lock-a', to: 'row-ana', kind: 'pointer', state: 'active', label: 'SIREAD' }),
    edge({ id: 'e-lock-b', from: 'lock-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'SIREAD' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'rw cycle', x: 190, y: 320, kind: 'lock-req', state: 'blocked' })],
  callout: callout('Two rw-antidependency edges (A→B→A) form a cycle in the serialization graph — the dangerous structure SSI watches for.', 'error', 660, 300),
});

// ————— Step 5 (insight): abort at commit — 40001, retry —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['txn-a', { state: 'dead', sublabel: 'aborted: 40001' }],
    ['txn-b', { state: 'hit', sublabel: 'committed · alone' }],
    ['row-ana', { state: 'idle', sublabel: 'on_call = true', cells: [cell('on_call', 'true')] }],
    ['rule', { state: 'hit', sublabel: 'holds again', cells: [cell('min on call', '1', 'hit')] }],
  ]),
  edges: [
    edge({ id: 'e-sr-b', from: 'txn-b', to: 'lock-b', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-lock-b', from: 'lock-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'SIREAD' }),
    edge({ id: 'e-rw-a', from: 'txn-a', to: 'txn-b', kind: 'wait-for', state: 'conflict', label: 'rw conflict' }),
  ],
  tokens: [token({ id: 'tok-c', label: '40001', x: 190, y: 320, kind: 'lock-req', state: 'blocked' })],
  callout: callout('At commit, the cycle is resolved: one side aborts with SQLSTATE 40001. The rule survives because the app retries.', 'ok', 660, 300),
});

// ————— Step 6 (insight): coarsening and the memory budget —————
const s6 = scene({
  viewBox: VIEW,
  nodes: patched(s5.nodes, [
    ['txn-a', { state: 'active', sublabel: 'retrying · seq scan ahead' }],
    ['txn-b', { state: 'active', sublabel: 'short txn · committed earlier' }],
    ['row-ana', { state: 'idle', sublabel: 'index scan: page-level lock' }],
    ['lock-a', { sublabel: 'coarsened: page → relation', state: 'conflict' }],
    ['lock-b', { sublabel: 'tunable: max_pred_locks_*', state: 'idle' }],
  ]),
  edges: [
    edge({ id: 'e-sr-a', from: 'txn-a', to: 'lock-a', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-lock-a', from: 'lock-a', to: 'row-ana', kind: 'pointer', state: 'active', label: 'SIREAD' }),
    edge({ id: 'e-sr-b', from: 'txn-b', to: 'lock-b', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-lock-b', from: 'lock-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'SIREAD' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'seq scan', x: 190, y: 320, kind: 'read', state: 'moving' })],
  callout: callout('Predicate locks coarsen row → page → relation when memory runs out: a sequential scan locks the whole relation and lifts abort risk.', 'info', 660, 300),
});

// ————— Step 7 (case): the retry discipline —————
const s7 = scene({
  viewBox: VIEW,
  nodes: patched(s6.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'retry #2 committed' }],
    ['txn-b', { state: 'hit', sublabel: 'committed first' }],
    ['rule', { state: 'hit', sublabel: 'holds: 1 on call' }],
    ['lock-a', { state: 'hit', sublabel: 'released on commit' }],
    ['lock-b', { state: 'hit', sublabel: 'released on commit' }],
  ]),
  edges: [
    edge({ id: 'e-sr-a', from: 'txn-a', to: 'lock-a', kind: 'pointer', state: 'active', label: 'records' }),
    edge({ id: 'e-sr-b', from: 'txn-b', to: 'lock-b', kind: 'pointer', state: 'active', label: 'records' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'RETRY', x: 190, y: 320, kind: 'write', state: 'done' })],
  callout: callout('Retry the whole transaction on 40001 — earlier reads are invalid. Keep txns short; READ ONLY txns never conflict.', 'ok', 660, 300),
});

// ————— Step 8 (case): how the other engines handle check-then-act —————
const s8 = scene({
  viewBox: VIEW,
  nodes: patched(s7.nodes, [
    ['txn-a', { state: 'active', sublabel: 'MySQL RR: plain SELECT = consistent read' }],
    ['txn-b', { state: 'active', sublabel: 'MySQL RR: write skew survives' }],
    ['row-ana', { state: 'idle', sublabel: 'gap locks only guard locking reads' }],
    ['lock-a', { state: 'idle', sublabel: 'SERIALIZABLE: SELECT \u2192 FOR SHARE (blocks)' }],
    ['lock-b', { state: 'idle', sublabel: 'SQLite WAL: stale write \u2192 BUSY_SNAPSHOT' }],
  ]),
  edges: [
    edge({ id: 'e-r-a', from: 'txn-a', to: 'row-ana', kind: 'pointer', state: 'active', label: 'snapshot read' }),
    edge({ id: 'e-r-b', from: 'txn-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'snapshot read' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'compare engines', x: 190, y: 320, kind: 'read', state: 'moving' })],
  callout: callout('MySQL RR still allows write skew; its SERIALIZABLE blocks readers instead of aborting. SQLite\u2019s single writer refuses stale upgrades.', 'info', 660, 300),
});

// ————— Step 9 (recap): decision rule —————
const s9 = scene({
  viewBox: VIEW,
  nodes: patched(s8.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'SERIALIZABLE + retry' }],
    ['txn-b', { state: 'hit', sublabel: 'or lock rows explicitly' }],
    ['row-ana', { state: 'hit', sublabel: 'FOR UPDATE pins the premise' }],
    ['rule', { state: 'hit', sublabel: 'enforced by the engine' }],
    ['lock-a', { state: 'idle', sublabel: 'SSI: detection' }],
    ['lock-b', { state: 'idle', sublabel: 'FOR UPDATE: prevention' }],
  ]),
  edges: [
    edge({ id: 'e-r-a', from: 'txn-a', to: 'row-ana', kind: 'pointer', state: 'active', label: 'FOR UPDATE' }),
    edge({ id: 'e-r-b', from: 'txn-b', to: 'row-ben', kind: 'pointer', state: 'active', label: 'SIREAD' }),
  ],
  tokens: [],
  callout: callout('Rule: check-then-act invariants → SERIALIZABLE with 40001 retries, or pin the premise with FOR UPDATE. Keep transactions short.', 'ok', 660, 300),
});

// ————— Step 10 (recap): check yourself —————
const s10 = scene({
  viewBox: VIEW,
  nodes: s9.nodes,
  edges: s9.edges,
  tokens: [],
  callout: callout('Checkpoint: explain why snapshot isolation commits the doctors, and which rw edges SSI needs to abort one of them.', 'ok', 660, 300),
});

export const writeSkewScenes = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10] as const;
