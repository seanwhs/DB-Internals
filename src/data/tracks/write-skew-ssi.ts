import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { writeSkewScenes } from '../scenes/writeSkew';

/**
 * Lesson: write-skew-ssi — the write-skew anomaly under snapshot isolation
 * and Serializable Snapshot Isolation as the fix (exemplar, 5-beat arc,
 * 10 steps). All engine claims map to sources in this file's `sources` list.
 */
export const writeSkewSsi: Lesson = {
  id: 'write-skew-ssi',
  title: 'Write Skew & Serializable Snapshot Isolation',
  minutes: 13,
  difficulty: 'advanced',
  prereqs: ['mvcc-visibility', 'deadlock-cycle'],
  keywords: ['write skew', 'ssi', 'serializable', 'snapshot isolation', 'predicate lock', 'siread', 'rw conflict', '40001', 'repeatable read', 'postgres', 'mysql', 'sqlite'],
  snippets: {
    skew: {
      lang: 'sql',
      title: 'The on-call rota: the invariant and the collision',
      code: [
        '-- Invariant: at least one doctor is on call at all times.',
        '-- Session A (Dr. Ana):',
        'BEGIN ISOLATION LEVEL REPEATABLE READ;',
        "SELECT count(*) FROM doctor WHERE on_call;   -- 2 → safe to leave",
        "UPDATE doctor SET on_call = false WHERE name = 'Ana';",
        'COMMIT;',
        '',
        '-- Session B (Dr. Ben) runs the same two steps concurrently:',
        '-- both see count = 2, both commit → nobody is on call.',
      ].join('\n'),
    },
    ssi: {
      lang: 'sql',
      title: 'The fix: SERIALIZABLE + retry',
      code: [
        '-- PostgreSQL: SERIALIZABLE is snapshot isolation plus SSI.',
        'BEGIN ISOLATION LEVEL SERIALIZABLE;',
        "SELECT count(*) FROM doctor WHERE on_call;",
        "UPDATE doctor SET on_call = false WHERE name = 'Ana';",
        'COMMIT;',
        '-- ERROR: could not serialize access due to read/write',
        '--        dependencies among transactions   (SQLSTATE 40001)',
        '-- → abort and retry the WHOLE transaction.',
      ].join('\n'),
    },
    locks: {
      lang: 'sql',
      title: 'Alternative: pin the premise explicitly',
      code: [
        '-- Lock every row the premise depends on, then decide:',
        'BEGIN;',
        "SELECT name FROM doctor WHERE on_call FOR UPDATE;  -- locks them all",
        "UPDATE doctor SET on_call = false WHERE name = 'Ana';",
        'COMMIT;',
        '-- Session B now blocks on the SELECT instead of deciding on',
        '-- stale data — prevention instead of detection.',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'ws-01',
      beat: 'problem',
      label: 'Two safe-looking reads, one shared snapshot',
      description:
        'Ana and Ben both open Repeatable Read transactions, count the on-call doctors, and see 2. Each snapshot was taken at their first statement — and both snapshots agree, so both conclude: safe to leave.',
      codeRef: { snippetId: 'skew', highlightLines: [3, 4] },
      metrics: { lockWaits: 0, rowsScanned: 2 },
      engineNotes: [
        { engine: 'postgres', summary: 'Repeatable Read takes its snapshot at the first non-control statement; successive statements see the same data.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB consistent reads within one transaction read the snapshot established by the first read.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'SQLite readers get a stable snapshot without blocking the single writer — the same blind spot is possible in WAL mode.', sourceId: 'sqlite-isolation' },
      ],
      scene: writeSkewScenes[0],
    },
    {
      id: 'ws-02',
      beat: 'problem',
      label: 'Both commit: the invariant is gone',
      description:
        'Ana updates her row, Ben updates his. Neither wrote a row the other wrote — no write-write conflict — so snapshot isolation happily commits both. The rota now shows zero doctors on call. This is write skew (Berenson et al., 1995).',
      codeRef: { snippetId: 'skew', highlightLines: [5, 8] },
      metrics: { lockWaits: 0, rowsScanned: 2 },
      engineNotes: [
        { engine: 'postgres', summary: 'Snapshot isolation has no conflict for disjoint writes after shared reads — the documented write-skew hole.', sourceId: 'berenson-critique' },
        { engine: 'mysql-innodb', summary: 'InnoDB RR plain SELECTs are consistent non-locking reads; the same check-then-act pattern commits both sessions.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'WAL mode allows a reader and writer to proceed in parallel; the danger shows when the reader later becomes a writer.', sourceId: 'sqlite-wal' },
      ],
      scene: writeSkewScenes[1],
    },
    {
      id: 'ws-03',
      beat: 'technique',
      label: 'SERIALIZABLE = snapshot isolation + SSI',
      description:
        'PostgreSQL\u2019s SERIALIZABLE reads exactly like Repeatable Read, but registers every read as a predicate lock (SIReadLock) recording what was read. These SIREAD locks never block anyone — they exist to be compared later.',
      codeRef: { snippetId: 'ssi', highlightLines: [1, 2, 3] },
      metrics: { lockWaits: 0 },
      engineNotes: [
        { engine: 'postgres', summary: 'Serializable adds rw-conflict monitoring on top of RR; predicate locks appear in pg_locks as SIReadLock and never block.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'PostgreSQL-style SSI is not what MySQL\u2019s SERIALIZABLE does — see the Case beat for InnoDB\u2019s blocking approach.', sourceId: 'cmu-445' },
        { engine: 'sqlite', summary: 'SQLite has no SSI analog; its serialization story is the single-writer discipline itself.', sourceId: 'sqlite-isolation' },
      ],
      scene: writeSkewScenes[2],
    },
    {
      id: 'ws-04',
      beat: 'technique',
      label: 'The rw-antidependency cycle',
      description:
        'SSI tracks read-write (rw) dependencies: Ana read rows Ben is about to write, and Ben read rows Ana is about to write. Two rw edges pointing at each other form a cycle in the serialization graph — the "dangerous structure" that makes some serial order impossible.',
      codeRef: { snippetId: 'ssi', highlightLines: [6, 7] },
      metrics: { lockWaits: 0 },
      engineNotes: [
        { engine: 'postgres', summary: 'SSI detects when a concurrent set of serializable transactions would behave inconsistently with any serial execution — via rw-dependency cycles.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'The theory: two rw-antidependencies out of a snapshot mean no serial history is equivalent — the serialization graph has a dangerous structure.', sourceId: 'ssi-cahill' },
        { engine: 'sqlite', summary: 'No SSI machinery: SQLite would have prevented the overlap earlier, at write time.', sourceId: 'sqlite-isolation' },
      ],
      scene: writeSkewScenes[3],
    },
    {
      id: 'ws-05',
      beat: 'insight',
      label: 'Detection at commit, not prevention during',
      description:
        'Readers never blocked, writers never waited — yet at COMMIT one session gets SQLSTATE 40001 and must retry the whole transaction. SSI converts lock contention into abort probability: concurrency stays high, correctness comes from the retry loop.',
      codeRef: { snippetId: 'ssi', highlightLines: [6, 7] },
      metrics: { lockWaits: 0 },
      engineNotes: [
        { engine: 'postgres', summary: 'Serialization failures always return SQLSTATE 40001; applications must be prepared to retry transactions.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'Same contract as RR retries: on serialization failure, abort and restart the whole transaction from BEGIN.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'sqlite', summary: 'SQLite\u2019s analogue is SQLITE_BUSY handling — the busy_timeout retry loop, not 40001.', sourceId: 'sqlite-isolation' },
      ],
      scene: writeSkewScenes[4],
    },
    {
      id: 'ws-06',
      beat: 'insight',
      label: 'Predicate locks coarsen under pressure',
      description:
        'A predicate lock per row is too much memory, so locks coarsen row → page → relation when they exceed max_pred_locks_*. A sequential scan locks the whole relation — correct, but it lifts the chance of rw conflicts. Index your serializable queries.',
      codeRef: { snippetId: 'ssi', highlightLines: [2] },
      metrics: { lockWaits: 0, rowsScanned: 1200000 },
      engineNotes: [
        { engine: 'postgres', summary: 'Finer predicate locks may be combined into coarser ones to avoid memory exhaustion; a seq scan takes a relation-level lock.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB\u2019s gap locks have the same shape problem: range scans over big gaps lock wide ranges.', sourceId: 'mysql-docs-locking' },
        { engine: 'sqlite', summary: 'No predicate-lock table to grow: SQLite\u2019s cost model is different — one writer at a time, full stop.', sourceId: 'sqlite-isolation' },
      ],
      scene: writeSkewScenes[5],
    },
    {
      id: 'ws-07',
      beat: 'case',
      label: 'The retry discipline (and how to keep it cheap)',
      description:
        'The retry loop is the contract: on 40001, restart from BEGIN, because every read the transaction made is now suspect. Keep serializable transactions short, mark read-only ones READ ONLY (they never conflict), and consider SERIALIZABLE READ ONLY DEFERRABLE, which waits for a safe point instead of aborting.',
      codeRef: { snippetId: 'ssi', highlightLines: [1, 7] },
      metrics: { lockWaits: 0 },
      engineNotes: [
        { engine: 'postgres', summary: 'Keep transactions small, avoid idle-in-transaction; READ ONLY serializable txns can release predicate locks early; DEFERRABLE waits instead of failing.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'The same retry advice applies to InnoDB deadlock and lock-wait-timeout errors: retry the transaction, not the statement.', sourceId: 'mysql-docs-deadlocks' },
        { engine: 'sqlite', summary: 'busy_timeout gives SQLite sessions the same "retry patiently" contract for SQLITE_BUSY.', sourceId: 'sqlite-pragma' },
      ],
      scene: writeSkewScenes[6],
    },
    {
      id: 'ws-08',
      beat: 'case',
      label: 'What the other engines do instead',
      description:
        'MySQL\u2019s REPEATABLE READ still allows write skew — its gap and next-key locks only guard locking reads. MySQL\u2019s SERIALIZABLE converts plain SELECTs into SELECT … FOR SHARE: readers block writers instead of aborting. SQLite\u2019s WAL mode refuses a write from a stale snapshot with SQLITE_BUSY_SNAPSHOT.',
      codeRef: { snippetId: 'locks', highlightLines: [2, 3, 4, 5] },
      metrics: { lockWaits: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG chose detection (SSI); MySQL chose blocking (2PL-style shared locks); both are valid serializations with different contention profiles.', sourceId: 'cmu-445' },
        { engine: 'mysql-innodb', summary: 'At SERIALIZABLE, InnoDB implicitly converts plain SELECTs to SELECT … FOR SHARE when autocommit is disabled.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'A WAL reader whose snapshot predates a newer commit gets SQLITE_BUSY_SNAPSHOT when it tries to write — the stale view cannot win.', sourceId: 'sqlite-wal' },
      ],
      scene: writeSkewScenes[7],
    },
    {
      id: 'ws-09',
      beat: 'recap',
      label: 'Decision rule: check-then-act needs a strategy',
      description:
        'Any "read a rule, then write" invariant — rotas, balance floors, review gates — is write-skew territory. Prefer one atomic statement where possible; otherwise SERIALIZABLE with 40001 retries (PG) or explicit FOR UPDATE pinning (any engine); on SQLite, trust the single-writer model and handle BUSY_SNAPSHOT.',
      codeRef: { snippetId: 'locks', highlightLines: [2, 3, 4] },
      engineNotes: [
        { engine: 'postgres', summary: 'SERIALIZABLE + retry is the general answer; FOR UPDATE is the targeted one — both keep the invariant.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB: lock the premise rows FOR UPDATE or FOR SHARE so the decision cannot be made on stale data.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'SQLite: the write lock serializes decisions; retry on BUSY, and the stale-snapshot upgrade error stops old reads from winning.', sourceId: 'sqlite-isolation' },
      ],
      scene: writeSkewScenes[8],
    },
    {
      id: 'ws-10',
      beat: 'recap',
      label: 'Check yourself',
      description:
        'You can now spot write skew on sight, name the two rw edges SSI needs to abort one session, and pick between detection (SSI) and prevention (locking) per engine.',
      scene: writeSkewScenes[9],
    },
  ],
  sources: [
    SOURCES['pg-docs-txn-iso'],
    SOURCES['pg-docs-mvcc'],
    SOURCES['mysql-docs-iso'],
    SOURCES['mysql-docs-locking'],
    SOURCES['mysql-docs-deadlocks'],
    SOURCES['sqlite-isolation'],
    SOURCES['sqlite-wal'],
    SOURCES['sqlite-pragma'],
    SOURCES['berenson-critique'],
    SOURCES['ssi-cahill'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'Two SERIALIZABLE transactions read the same rule rows, then update disjoint rows. What does SSI do that snapshot isolation does not?',
    options: [
      'Blocks the second reader until the first commits',
      'Tracks the read-write dependencies and aborts one transaction with 40001 at commit',
      'Escalates both to exclusive table locks immediately',
      'Makes the reads dirty so both see each other\u2019s writes',
    ],
    correctIndex: 1,
    explanation:
      'SSI never blocks reads (SIREAD locks are non-blocking). It watches for rw-antidependency cycles and, at commit, fails one side with SQLSTATE 40001 so the app can retry the whole transaction.',
  },
};
