import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * wal-recovery scenes — the write-ahead log discipline from commit to crash
 * recovery: log-first writes, durable commits, full page images, checkpoints,
 * redo/undo replay, and the checkpoint tuning trade-off. 12 deterministic
 * steps.
 *
 * Geometry: a writer txn, the buffer pool, the on-disk page, a power-loss
 * marker, and a WAL strip whose cells accumulate LSN-tagged records.
 */

const VIEW: [number, number] = [960, 460];

function writerTxn(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-a', kind: 'txn', label: 'Txn A · UPDATE orders',
    sublabel,
    x: 40, y: 40, width: 220, height: 80,
    ...(state !== undefined ? { state } : {}),
  });
}

function loserTxn(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'txn-b', kind: 'txn', label: 'Txn B · uncommitted',
    sublabel,
    x: 40, y: 148, width: 220, height: 80,
    ...(state !== undefined ? { state } : {}),
  });
}

function poolNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'pool', kind: 'buffer', label: 'Buffer pool (RAM)',
    sublabel,
    x: 330, y: 40, width: 270, height: 100,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('page 1', 'dirty', 'active')],
  });
}

function dataPage(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'page-1', kind: 'page', label: 'Data file · page 1',
    sublabel,
    x: 670, y: 40, width: 250, height: 100,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('row 7', 'total = 100')],
  });
}

function crashNode(state?: NodeState | undefined, sublabel = 'power fails mid-write') {
  return node({
    id: 'crash', kind: 'disk', label: '⚡ Power loss',
    sublabel,
    x: 670, y: 176, width: 250, height: 70,
    ...(state !== undefined ? { state } : {}),
  });
}

function walNode(sublabel: string, cells: ReturnType<typeof cell>[] = []) {
  return node({
    id: 'wal', kind: 'wal-record', label: 'WAL · pg_wal / redo log',
    sublabel,
    x: 40, y: 356, width: 880, height: 72,
    cells,
  });
}

// ————— Step 1 (problem): a committed change that lives only in RAM —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    writerTxn('committing now', 'active'),
    poolNode('page 1 cached · dirty'),
    dataPage('stale · last flush was yesterday'),
    walNode('not in use yet — naive in-place update'),
  ],
  edges: [
    edge({ id: 'e-write', from: 'txn-a', to: 'pool', kind: 'pointer', state: 'active', label: 'writes' }),
    edge({ id: 'e-flush', from: 'pool', to: 'page-1', kind: 'pointer', state: 'dashed', label: 'flush pending' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'COMMIT', x: 160, y: 150, kind: 'write', state: 'moving' })],
  callout: callout('The row change sits in a volatile buffer. COMMIT will return long before the page reaches disk.', 'warn', 616, 14),
});

// ————— Step 2 (problem): power loss between COMMIT and page flush —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'COMMIT acked to client' }],
    ['pool', { state: 'dead', sublabel: 'wiped — RAM is gone' }],
    ['page-1', { state: 'conflict', sublabel: 'stale on disk · row 7 missing' }],
    ['wal', { sublabel: 'nothing was logged' }],
  ]).concat([
    crashNode('dead'),
  ]),
  edges: s1.edges,
  tokens: [token({ id: 'tok-c', label: 'COMMIT', x: 160, y: 150, kind: 'write', state: 'done' })],
  callout: callout('Crash: RAM vanished, disk never saw the change. The client saw COMMIT — the row is gone. Durability needs a log.', 'error', 616, 14),
});

// ————— Step 3 (technique): log the change before the page —————
const s3 = scene({
  viewBox: VIEW,
  nodes: patched(s2.nodes, [
    ['txn-a', { state: 'active', sublabel: 'UPDATE in flight' }],
    ['pool', { state: 'active', sublabel: 'page 1 cached · dirty' }],
    ['page-1', { state: 'idle', sublabel: 'stale · may lag arbitrarily' }],
    ['crash', { state: 'idle', sublabel: 'recoverable from here on' }],
    ['wal', {
      sublabel: 'append-only · records survive crashes',
      cells: [cell('UPD r7', 'LSN 0/1201', 'active')],
    }],
  ]),
  edges: [
    edge({ id: 'e-write', from: 'txn-a', to: 'pool', kind: 'pointer', state: 'active', label: 'writes' }),
    edge({ id: 'e-flush', from: 'pool', to: 'page-1', kind: 'pointer', state: 'dashed', label: 'flush later' }),
    edge({ id: 'e-wal', from: 'pool', to: 'wal', kind: 'wal-append', state: 'active', label: 'log first' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'UPD r7', x: 430, y: 300, kind: 'write', state: 'moving' })],
  callout: callout('WAL discipline: append the change record with its LSN first — only then may the page be touched.', 'info', 616, 14),
});

// ————— Step 4 (technique): commit = flush the commit record —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['wal', {
      sublabel: 'fsync before the ack',
      cells: [cell('UPD r7', 'LSN 0/1201'), cell('COMMIT A', 'LSN 0/1210', 'active')],
    }],
  ]),
  edges: s3.edges,
  tokens: [token({ id: 'tok-c', label: 'COMMIT', x: 430, y: 300, kind: 'flush', state: 'moving' })],
  callout: callout('COMMIT = flush the commit record to stable storage. synchronous_commit=on waits for that fsync before acking.', 'info', 616, 14),
});

// ————— Step 5 (technique): full page images stop torn pages —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['wal', {
      sublabel: 'first touch after a checkpoint logs the whole page',
      cells: [cell('FPI page 1', 'LSN 0/1180', 'active'), cell('UPD r7', '0/1201'), cell('COMMIT A', '0/1210')],
    }],
    ['crash', { state: 'conflict', sublabel: 'a torn 8kB page write is survivable' }],
  ]),
  edges: s3.edges,
  tokens: [token({ id: 'tok-c', label: 'FPI', x: 430, y: 300, kind: 'flush', state: 'done' })],
  callout: callout('Torn pages: a half-written 8kB page mixes old and new sectors. A full page image lets recovery rebuild it byte-perfect.', 'ok', 616, 14),
});

// ————— Step 6 (insight): the checkpoint draws the redo horizon —————
const s6 = scene({
  viewBox: VIEW,
  nodes: patched(s5.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'committed · durable' }],
    ['pool', { state: 'hit', sublabel: 'page 1 flushed' }],
    ['page-1', { state: 'hit', sublabel: 'up to date on disk' }],
    ['crash', { state: 'idle', sublabel: 'horizon: replay from redo point' }],
    ['wal', {
      sublabel: 'checkpoint record = the redo point',
      cells: [cell('FPI page 1', '0/1180'), cell('UPD r7', '0/1201'), cell('COMMIT A', '0/1210'), cell('CKPT redo=0/1210', '0/1300', 'active')],
    }],
  ]),
  edges: [
    edge({ id: 'e-write', from: 'txn-a', to: 'pool', kind: 'pointer', state: 'active', label: 'writes' }),
    edge({ id: 'e-flush', from: 'pool', to: 'page-1', kind: 'pointer', state: 'active', label: 'checkpoint flush' }),
    edge({ id: 'e-wal', from: 'pool', to: 'wal', kind: 'wal-append', state: 'active', label: 'log first' }),
  ],
  tokens: [token({ id: 'tok-c', label: 'CHECKPOINT', x: 430, y: 300, kind: 'flush', state: 'done' })],
  callout: callout('Checkpoint: flush all dirty buffers, write a checkpoint record. Recovery starts at its redo point — everything before is already on disk.', 'ok', 616, 14),
});

// ————— Step 7 (insight): crash again — recovery replays history —————
const s7 = scene({
  viewBox: VIEW,
  nodes: patched(s6.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'Txn A committed before crash' }],
    ['pool', { state: 'dead', sublabel: 'wiped by crash' }],
    ['page-1', { state: 'conflict', sublabel: 'torn or stale again' }],
    ['crash', { state: 'dead', sublabel: 'second crash after commit' }],
    ['wal', {
      sublabel: 'analysis → redo → undo (ARIES: repeat history)',
      cells: [cell('CKPT redo=0/1210', '0/1300'), cell('UPD B r9', '0/1240', 'conflict'), cell('COMMIT A', '0/1210', 'active')],
    }],
  ]).concat([loserTxn('in flight at crash time', 'conflict')]),
  edges: [
    edge({ id: 'e-wal', from: 'pool', to: 'wal', kind: 'wal-append', state: 'dashed', label: 'replay' }),
    edge({ id: 'e-recov', from: 'wal', to: 'page-1', kind: 'wal-append', state: 'active', label: 'redo' }),
  ],
  tokens: [token({ id: 'tok-r', label: 'REDO', x: 430, y: 300, kind: 'flush', state: 'moving' })],
  callout: callout('Recovery reads the checkpoint record, then scans forward repeating history: every logged change is reapplied, committed or not.', 'info', 616, 14),
});

// ————— Step 8 (insight): undo the losers —————
const s8 = scene({
  viewBox: VIEW,
  nodes: patched(s7.nodes, [
    ['txn-b', { state: 'dead', sublabel: 'rolled back · never committed' }],
    ['page-1', { state: 'hit', sublabel: 'row 7 restored · row 9 reverted' }],
    ['wal', {
      sublabel: 'undo via compensation records',
      cells: [cell('CKPT redo=0/1210', '0/1300'), cell('UPD B r9', '0/1240', 'conflict'), cell('CLR r9', '0/1320', 'active')],
    }],
  ]),
  edges: [
    edge({ id: 'e-wal', from: 'pool', to: 'wal', kind: 'wal-append', state: 'dashed', label: 'replay' }),
    edge({ id: 'e-recov', from: 'wal', to: 'page-1', kind: 'wal-append', state: 'active', label: 'redo' }),
    edge({ id: 'e-undo', from: 'txn-b', to: 'wal', kind: 'wal-append', state: 'conflict', label: 'undo' }),
  ],
  tokens: [token({ id: 'tok-r', label: 'UNDO', x: 430, y: 300, kind: 'flush', state: 'done' })],
  callout: callout('Uncommitted work is rolled back with compensation log records (ARIES undo pass; InnoDB undo; SQLite hot journal).', 'ok', 616, 14),
});

// ————— Step 9 (case): a recovery drill on a torn page —————
const s9 = scene({
  viewBox: VIEW,
  nodes: patched(s8.nodes, [
    ['txn-b', { state: 'dead', sublabel: 'rolled back' }],
    ['page-1', { state: 'mutated', sublabel: 'rebuilt from FPI + delta' }],
    ['crash', { state: 'conflict', sublabel: 'torn sectors on page 1' }],
    ['wal', {
      sublabel: 'replay: FPI rebuilds, delta updates',
      cells: [cell('FPI page 1', '0/1180', 'active'), cell('UPD r7', '0/1201', 'active'), cell('CLR r9', '0/1320'), cell('DONE', '0/1330', 'hit')],
    }],
  ]),
  edges: [
    edge({ id: 'e-recov', from: 'wal', to: 'page-1', kind: 'wal-append', state: 'active', label: 'FPI + delta' }),
  ],
  tokens: [token({ id: 'tok-r', label: 'REPLAY', x: 430, y: 300, kind: 'flush', state: 'done' })],
  callout: callout('Drill: restore the FPI (correct base), reapply the delta, drop the loser. The torn page never wins.', 'ok', 616, 14),
});

// ————— Step 10 (case): the checkpoint trade-off —————
const s10 = scene({
  viewBox: VIEW,
  nodes: patched(s9.nodes, [
    ['page-1', { state: 'idle', sublabel: 'clean' }],
    ['crash', { state: 'idle', sublabel: 'recovery time = checkpoint age' }],
    ['pool', { state: 'active', sublabel: 'checkpoint pressure: flush faster' }],
    ['wal', {
      sublabel: 'longer interval → more redo to replay',
      cells: [cell('CKPT redo=0/1210', '0/1300'), cell('…600 more records…', 'age grows', 'conflict'), cell('NEXT CKPT', 'when?')],
    }],
  ]),
  edges: [
    edge({ id: 'e-flush', from: 'pool', to: 'page-1', kind: 'pointer', state: 'active', label: 'throttled flush' }),
    edge({ id: 'e-wal', from: 'pool', to: 'wal', kind: 'wal-append', state: 'active', label: 'log first' }),
  ],
  tokens: [token({ id: 'tok-r', label: 'CKPT', x: 430, y: 300, kind: 'flush', state: 'moving' })],
  callout: callout('Trade-off: rare checkpoints speed up steady state but lengthen recovery. PG: timeout 5min, max_wal_size 1GB, spread 0.9. InnoDB: redo capacity 100MB default.', 'error', 616, 14),
});

// ————— Step 11 (recap): decision rule —————
const s11 = scene({
  viewBox: VIEW,
  nodes: patched(s10.nodes, [
    ['txn-a', { state: 'hit', sublabel: 'durable by design' }],
    ['txn-b', { state: 'dead', sublabel: 'losers are undone' }],
    ['pool', { state: 'hit', sublabel: 'sized for the hot set' }],
    ['page-1', { state: 'hit', sublabel: 'always reconstructible' }],
    ['crash', { state: 'idle', sublabel: 'bounded recovery' }],
    ['wal', {
      sublabel: 'log first, fsync on commit, checkpoint on schedule',
      cells: [cell('FPI', 'torn-page guard'), cell('COMMIT', 'fsync'), cell('CKPT', 'redo horizon')],
    }],
  ]),
  edges: [
    edge({ id: 'e-wal', from: 'pool', to: 'wal', kind: 'wal-append', state: 'active', label: 'log first' }),
    edge({ id: 'e-flush', from: 'pool', to: 'page-1', kind: 'pointer', state: 'active', label: 'checkpoint flush' }),
  ],
  tokens: [],
  callout: callout('Rule: keep fsync + full page writes on, size checkpoints for your recovery budget, monitor WAL age — and rehearse the restore.', 'ok', 616, 14),
});

// ————— Step 12 (recap): check yourself —————
const s12 = scene({
  viewBox: VIEW,
  nodes: s11.nodes,
  edges: s11.edges,
  tokens: [],
  callout: callout('Checkpoint: narrate commit → crash → recovery with LSNs, full page images, and the undo of uncommitted work.', 'ok', 616, 14),
});

export const walRecoveryScenes = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12] as const;
