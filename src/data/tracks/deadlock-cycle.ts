import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { deadlockCycleScenes } from '../scenes/lock';

/**
 * Lesson: deadlock-cycle — two-transaction lock acquisition, wait-for graph
 * cycle detection, victim abort (exemplar, 5-beat arc, 10 steps).
 */
export const deadlockCycle: Lesson = {
  id: 'deadlock-cycle',
  title: 'Two-Transaction Deadlock Cycle',
  minutes: 10,
  difficulty: 'intermediate',
  prereqs: ['btree-split'],
  keywords: ['deadlock', 'lock', 'wait-for graph', 'victim', 'retry', '40P01', '1213', 'gap lock', 'for update'],
  snippets: {
    txns: {
      lang: 'sql',
      title: 'Two transfers, opposite row order',
      code: [
        '-- Connection A — transfer #501 (acct 1001 → 2002)',
        'BEGIN;',
        'UPDATE accounts SET balance = balance - 100 WHERE id = 1001;  -- row-1',
        'UPDATE accounts SET balance = balance + 100 WHERE id = 2002;  -- row-2',
        'COMMIT;',
        '',
        '-- Connection B — transfer #502 (acct 2002 → 1001)',
        'BEGIN;',
        'UPDATE accounts SET balance = balance - 50 WHERE id = 2002;   -- row-2',
        'UPDATE accounts SET balance = balance + 50 WHERE id = 1001;   -- row-1',
        'COMMIT;',
      ].join('\n'),
    },
    detect: {
      lang: 'text',
      title: 'What the victim sees',
      code: [
        '-- Connection B, blocked; after deadlock_timeout (default 1s):',
        'ERROR:  40P01 deadlock_detected',
        'DETAIL:  Process 2013 waits for ShareLock on transaction 2012;',
        '         blocked by process 2012, which waits for this process.',
        'HINT:  The victim is not predictable — design retries for it.',
      ].join('\n'),
    },
    order: {
      lang: 'sql',
      title: 'Prevention: one global row order',
      code: [
        '-- Prevention: acquire row locks in one global order (by id).',
        'BEGIN;',
        'SELECT balance FROM accounts WHERE id IN (1001, 2002)',
        'ORDER BY id FOR UPDATE;',
        'UPDATE accounts SET balance = balance - 100 WHERE id = 1001;',
        'UPDATE accounts SET balance = balance + 100 WHERE id = 2002;',
        'COMMIT;',
      ].join('\n'),
    },
    retry: {
      lang: 'text',
      title: 'Application retry policy',
      code: [
        '-- Application policy: 40P01 / SQLSTATE 40001 class = retriable.',
        '--   1. roll back, keep the transfer idempotent (idempotency key)',
        '--   2. retry with jittered backoff — never a tight loop',
        '--   3. cap retries; surface to ops after N failures',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'dc-01',
      beat: 'problem',
      label: 'Two transfers, opposite orders',
      description:
        'T1 updates row-1 then row-2; T2 updates row-2 then row-1 — the same two accounts touched in opposite order. Row locks are held until commit, so each UPDATE is a claim that will not be released early.',
      codeRef: { snippetId: 'txns', highlightLines: [3, 9] },
      metrics: { walBytes: 128 },
      engineNotes: [
        { engine: 'postgres', summary: 'Row-level locks are held until commit; an UPDATE takes a row-level exclusive lock on the tuple — MVCC readers are never blocked.', sourceId: 'pg-docs-locking' },
        { engine: 'mysql-innodb', summary: 'InnoDB row locks are index-record locks; lookups through secondary indexes can also take gap locks.', sourceId: 'mysql-docs-locking' },
        { engine: 'sqlite', summary: 'SQLite allows one writer; a second writer gets SQLITE_BUSY instead of waiting on row locks.', sourceId: 'sqlite-isolation' },
      ],
      scene: deadlockCycleScenes[0],
    },
    {
      id: 'dc-02',
      beat: 'problem',
      label: 'The wait-for cycle forms',
      description:
        'T1 requests row-2 (held by T2) and waits; T2 requests row-1 (held by T1) and waits. The wait-for graph now contains a directed cycle: nobody can proceed.',
      codeRef: { snippetId: 'txns', highlightLines: [4, 10] },
      metrics: { lockWaits: 2 },
      scene: deadlockCycleScenes[1],
    },
    {
      id: 'dc-03',
      beat: 'technique',
      label: 'The detector picks a victim',
      description:
        'The lock manager builds the wait-for graph, detects the cycle, and aborts one transaction to break it. PostgreSQL\u2019s docs are explicit that the victim is not predictable — design your application around that.',
      codeRef: { snippetId: 'detect', highlightLines: [2, 3, 4] },
      engineNotes: [
        { engine: 'postgres', summary: 'PG detects the cycle after deadlock_timeout (default 1s) and aborts one transaction — the victim is not predictable.', sourceId: 'pg-docs-locking' },
        { engine: 'mysql-innodb', summary: 'InnoDB detects immediately (innodb_deadlock_detect=ON) and tries to pick the smallest transaction as victim.', sourceId: 'mysql-docs-deadlocks' },
        { engine: 'sqlite', summary: 'No deadlock detector exists — the single-writer model means one lock queue; busy_timeout governs waits.', sourceId: 'sqlite-isolation' },
      ],
      scene: deadlockCycleScenes[2],
    },
    {
      id: 'dc-04',
      beat: 'technique',
      label: 'Abort, release, proceed',
      description:
        'The victim rolls back: its locks release, the other transaction acquires the contested row and commits. The abort is itself durable — WAL carries the story.',
      codeRef: { snippetId: 'detect', highlightLines: [2] },
      metrics: { walBytes: 256 },
      engineNotes: [
        { engine: 'postgres', summary: 'The aborted xid never commits: its WAL records stay, but readers ignore anything from an aborted transaction.', sourceId: 'pg-docs-mvcc' },
        { engine: 'mysql-innodb', summary: 'InnoDB rollback applies undo records to reverse the victim\u2019s changes; purge cleans versions later.', sourceId: 'mysql-docs-undo' },
        { engine: 'sqlite', summary: 'SQLite ROLLBACK restores the rollback journal (or rewinds the WAL frame chain).', sourceId: 'sqlite-wal' },
      ],
      scene: deadlockCycleScenes[3],
    },
    {
      id: 'dc-05',
      beat: 'insight',
      label: 'Wait-for graphs and the 1-second fine',
      description:
        'Detection is periodic: a waiter sleeps for deadlock_timeout (default 1s) before the engine checks whether its wait-for edge closes a cycle. Deadlocks are rare — the cost is deliberate latency, not constant CPU.',
      codeRef: { snippetId: 'detect', highlightLines: [1] },
      engineNotes: [
        { engine: 'postgres', summary: 'deadlock_timeout defaults to 1000ms; lowering it makes detection more aggressive at CPU cost.', sourceId: 'pg-docs-locks-config' },
        { engine: 'mysql-innodb', summary: 'With detection disabled on hot workloads, innodb_lock_wait_timeout (default 50s) is the fallback.', sourceId: 'mysql-docs-innodbopt' },
        { engine: 'sqlite', summary: 'Wait-for graphs don\u2019t exist here; BEGIN IMMEDIATE takes the write lock up front.', sourceId: 'sqlite-txn' },
      ],
      scene: deadlockCycleScenes[4],
    },
    {
      id: 'dc-06',
      beat: 'insight',
      label: 'Ordering beats detection',
      description:
        'If every writer touches rows in one global order (ORDER BY id FOR UPDATE), the wait-for graph can never close a cycle. Prevention is cheaper than detection — and it makes latency predictable.',
      codeRef: { snippetId: 'order', highlightLines: [3, 4] },
      engineNotes: [
        { engine: 'postgres', summary: 'Locking rows in one global order (ORDER BY id FOR UPDATE) makes a cycle impossible.', sourceId: 'pg-docs-locking' },
        { engine: 'mysql-innodb', summary: 'Locking reads (FOR UPDATE / FOR SHARE) make the intended claim explicit before any write happens.', sourceId: 'mysql-docs-locking' },
        { engine: 'sqlite', summary: 'BEGIN IMMEDIATE serializes writers deterministically — ordering is enforced by the single write lock.', sourceId: 'sqlite-txn' },
      ],
      scene: deadlockCycleScenes[5],
    },
    {
      id: 'dc-07',
      beat: 'case',
      label: 'The retry storm',
      description:
        'A naive retry loop that re-runs immediately after 40P01 re-enters the same acquisition order and deadlocks again — both sides, repeatedly. Retries need jittered backoff, a retry cap, and idempotent transaction bodies.',
      codeRef: { snippetId: 'retry', highlightLines: [0, 1, 2, 3] },
      metrics: { lockWaits: 3 },
      engineNotes: [
        { engine: 'postgres', summary: 'PostgreSQL reports SQLSTATE 40P01 (deadlock_detected); libraries treat it as a retriable error class.', sourceId: 'pg-docs-errcodes' },
        { engine: 'mysql-innodb', summary: 'InnoDB returns ER_LOCK_DEADLOCK (1213) and the docs advise retrying the whole transaction.', sourceId: 'mysql-docs-deadlocks' },
        { engine: 'sqlite', summary: 'Retries here handle SQLITE_BUSY with busy_timeout backoff, not deadlocks.', sourceId: 'sqlite-txn' },
      ],
      scene: deadlockCycleScenes[6],
    },
    {
      id: 'dc-08',
      beat: 'case',
      label: 'Wider locks, wider cycles',
      description:
        'Under REPEATABLE READ, InnoDB\u2019s next-key locks span record + gap, so cycles can involve ranges rather than rows. PostgreSQL SERIALIZABLE (SSI) takes a different trade: conflicts surface as serialization failures instead of lock deadlocks.',
      metrics: { lockWaits: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'Under SERIALIZABLE (SSI), conflicts surface as SQLSTATE 40001 serialization_failure instead of lock deadlocks.', sourceId: 'pg-docs-mvcc' },
        { engine: 'mysql-innodb', summary: 'REPEATABLE READ next-key locks (record + gap) widen the lock footprint — cycles can involve ranges, not just rows.', sourceId: 'mysql-docs-locking' },
        { engine: 'sqlite', summary: 'No gap locks: WAL readers never block the writer and vice versa.', sourceId: 'sqlite-wal' },
      ],
      scene: deadlockCycleScenes[7],
    },
    {
      id: 'dc-09',
      beat: 'recap',
      label: 'Decision rule',
      description:
        'Order lock acquisition; keep transactions short; retry 40P01/1213 with jittered backoff; prefer explicit FOR UPDATE over read-then-write; watch lock waits in pg_locks / data_locks.',
      codeRef: { snippetId: 'order', highlightLines: [1, 2] },
      engineNotes: [
        { engine: 'postgres', summary: 'Monitor pg_locks / pg_stat_activity for waiting queries; keep transactions short.', sourceId: 'pg-docs-locking' },
        { engine: 'mysql-innodb', summary: 'SHOW ENGINE INNODB STATUS prints the latest deadlock graph for post-mortems.', sourceId: 'mysql-docs-deadlocks' },
        { engine: 'sqlite', summary: 'Keep write transactions short so the single-writer queue drains fast.', sourceId: 'sqlite-isolation' },
      ],
      scene: deadlockCycleScenes[8],
    },
    {
      id: 'dc-10',
      beat: 'recap',
      label: 'Check yourself',
      description: 'You can now read a deadlock from both sides: the wait-for graph, the detector\u2019s victim choice, and the retry policy that keeps the app healthy.',
      scene: deadlockCycleScenes[9],
    },
  ],
  sources: [
    SOURCES['pg-docs-locking'],
    SOURCES['pg-docs-locks-config'],
    SOURCES['pg-docs-errcodes'],
    SOURCES['pg-docs-mvcc'],
    SOURCES['mysql-docs-locking'],
    SOURCES['mysql-docs-deadlocks'],
    SOURCES['mysql-docs-innodbopt'],
    SOURCES['mysql-docs-undo'],
    SOURCES['sqlite-isolation'],
    SOURCES['sqlite-txn'],
    SOURCES['sqlite-wal'],
    SOURCES['cmu-445'],
    SOURCES['berenson-critique'],
  ],
  checkpointQuestion: {
    prompt: 'T1 holds row-1 and waits for row-2; T2 holds row-2 and waits for row-1. What happens next in PostgreSQL with default settings?',
    options: [
      'Both wait until the application times out',
      'After deadlock_timeout (~1s) the detector aborts one transaction, releasing its locks',
      'PostgreSQL reorders the queries automatically',
      'The rows stay locked forever until VACUUM runs',
    ],
    correctIndex: 1,
    explanation:
      'PG builds the wait-for graph, detects the cycle, and aborts one transaction after deadlock_timeout (default 1s). The victim is not predictable — which is why applications need retry handling.',
  },
};
