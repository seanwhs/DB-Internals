import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { isolationAnomalyScenes } from '../scenes/isolationAnomalies';

/**
 * Lesson: isolation-anomalies — the anomaly ladder from lost update to
 * write skew, mapped onto isolation levels and engine defaults
 * (compact lesson, 5-beat arc, 6 steps).
 */
export const isolationAnomalies: Lesson = {
  id: 'isolation-anomalies',
  title: 'The Anomaly Ladder: Levels and Defaults',
  minutes: 7,
  difficulty: 'intermediate',
  prereqs: ['mvcc-visibility'],
  keywords: ['isolation', 'lost update', 'phantom', 'non-repeatable read', 'write skew', 'read committed', 'repeatable read', 'serializable', '40001', 'postgres', 'mysql', 'sqlite'],
  snippets: {
    lost: {
      lang: 'sql',
      title: 'The lost update: read-modify-write in app code',
      code: [
        '-- Both sessions do this at READ COMMITTED:',
        'BEGIN;',
        'SELECT qty FROM stock WHERE sku = $1;   -- both read 1',
        'UPDATE stock SET qty = $computed - 1 WHERE sku = $1;',
        'COMMIT;   -- two sales, one item: one decrement vanished',
        '',
        '-- Fix the shape first: one atomic statement.',
        'UPDATE stock SET qty = qty - 1 WHERE sku = $1 AND qty >= 1;',
      ].join('\n'),
    },
    levels: {
      lang: 'sql',
      title: 'Choosing a level deliberately',
      code: [
        '-- PostgreSQL (default READ COMMITTED):',
        'BEGIN ISOLATION LEVEL REPEATABLE READ;',
        'BEGIN ISOLATION LEVEL SERIALIZABLE;',
        '',
        '-- MySQL (default REPEATABLE READ):',
        'SET TRANSACTION ISOLATION LEVEL READ COMMITTED;',
        '',
        '-- On 40001 / serialization failure: retry the whole txn.',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'ia-01',
      beat: 'problem',
      label: 'The lost update',
      description:
        'Two sessions read qty=1, compute 0 in application code, and both write. The second write overwrites the first — one sale vanishes. No engine at Read Committed will stop this, because both statements are individually correct.',
      codeRef: { snippetId: 'lost', highlightLines: [2, 3, 4, 5] },
      metrics: { lockWaits: 0, rowsScanned: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'At Read Committed each statement gets a fresh snapshot; the pattern reads one snapshot and writes on another.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB consistent reads behave the same for plain SELECT; the app-level race is not an engine bug.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'Even SQLite\u2019s serializable single-writer model cannot fix logic that decides from a stale read.', sourceId: 'sqlite-isolation' },
      ],
      scene: isolationAnomalyScenes[0],
    },
    {
      id: 'ia-02',
      beat: 'problem',
      label: 'Non-repeatable reads and phantoms',
      description:
        'The same SELECT run twice returns different values; a range query finds new rows that appeared mid-transaction. Read Committed takes a new snapshot per statement — correct for reports, wrong for multi-statement reasoning.',
      codeRef: { snippetId: 'lost', highlightLines: [3] },
      metrics: { rowsScanned: 11 },
      engineNotes: [
        { engine: 'postgres', summary: 'Read Committed starts each command with a new snapshot including all transactions committed so far.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB READ COMMITTED also sets a fresh snapshot per consistent read and drops gap locking.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'A SQLite read transaction keeps one snapshot for its lifetime — this anomaly does not occur mid-transaction.', sourceId: 'sqlite-isolation' },
      ],
      scene: isolationAnomalyScenes[1],
    },
    {
      id: 'ia-03',
      beat: 'technique',
      label: 'Repeatable Read: one snapshot plus update guards',
      description:
        'Repeatable Read freezes the snapshot at the first statement and refuses stale writes: updating a row someone else changed raises 40001 and the transaction must restart. The lost update also dies when the change becomes one atomic UPDATE — the engine rechecks the predicate on the current version.',
      codeRef: { snippetId: 'lost', highlightLines: [6, 7] },
      metrics: { lockWaits: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'RR: concurrent update of the same row → "could not serialize access due to concurrent update" (40001); retry the whole transaction.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB RR: locking reads take next-key locks so ranges are protected against inserts; plain reads stay snapshot-based.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'SQLite transactions already behave like RR: reads stay consistent within one transaction.', sourceId: 'sqlite-isolation' },
      ],
      scene: isolationAnomalyScenes[2],
    },
    {
      id: 'ia-04',
      beat: 'technique',
      label: 'Write skew survives RR — SERIALIZABLE ends it',
      description:
        'Two transactions that read a shared rule and update disjoint rows still commit under RR. Serializable tracks the read-write cycle and aborts one side (SQLSTATE 40001). The full mechanics are the next lesson; here, know the boundary: RR protects rows you wrote, SERIALIZABLE protects conclusions you read.',
      codeRef: { snippetId: 'levels', highlightLines: [2, 3] },
      metrics: { lockWaits: 0 },
      engineNotes: [
        { engine: 'postgres', summary: 'Serializable = SSI: monitors rw dependencies; failures return 40001.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB SERIALIZABLE converts plain SELECTs to FOR SHARE (autocommit off) — blocking rather than detecting.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'SQLite has no RW-monitoring layer; single-writer serialization is its whole story.', sourceId: 'sqlite-isolation' },
      ],
      scene: isolationAnomalyScenes[3],
    },
    {
      id: 'ia-05',
      beat: 'insight',
      label: 'The defaults differ, the ladder does not',
      description:
        'PostgreSQL defaults to Read Committed; MySQL InnoDB to Repeatable Read with next-key locks guarding locking reads; SQLite to a serializable single-writer world. The anomaly names stay the same everywhere — only the default rung and the enforcement style change.',
      codeRef: { snippetId: 'levels', highlightLines: [1, 2, 5] },
      metrics: { lockWaits: 0 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG implements three distinct levels: Read Committed, Repeatable Read, Serializable (Read Uncommitted behaves as RC).', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'InnoDB\u2019s default is REPEATABLE READ; RC releases nonmatching row locks early and skips gap locks.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'SQLite is serializable: one writer at a time, snapshots for readers — the whole ladder collapses to its top rung.', sourceId: 'sqlite-isolation' },
      ],
      scene: isolationAnomalyScenes[4],
    },
    {
      id: 'ia-06',
      beat: 'case',
      label: 'The migration case: defaults are not portable',
      description:
        'An app written against MySQL\u2019s Repeatable Read default moves to PostgreSQL — whose default is Read Committed — and the lost update and phantoms return, with zero code changes. The ladder lives per engine: a level you never set is a level you do not have.',
      codeRef: { snippetId: 'levels', highlightLines: [1, 5] },
      metrics: { lockWaits: 0, rowsScanned: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG\u2019s default is Read Committed; behavior only matches MySQL RR after explicitly setting Repeatable Read.', sourceId: 'pg-docs-txn-iso' },
        { engine: 'mysql-innodb', summary: 'MySQL\u2019s default is REPEATABLE READ for every connection unless overridden per session or server-wide.', sourceId: 'mysql-docs-iso' },
        { engine: 'sqlite', summary: 'SQLite needs no portability caveat: it is serializable for every connection, always.', sourceId: 'sqlite-isolation' },
      ],
      scene: isolationAnomalyScenes[5],
    },
    {
      id: 'ia-07',
      beat: 'recap',
      label: 'Decision rule: statement > level > hope',
      description:
        'Express the change as one atomic statement first (UPDATE … WHERE qty >= 1). If the invariant spans statements, raise the level explicitly and pair it with a whole-transaction retry on 40001. Never rely on "it usually works" — every anomaly above is an interleaving of correct-looking code.',
      codeRef: { snippetId: 'levels', highlightLines: [7] },
      engineNotes: [
        { engine: 'postgres', summary: 'Retry on 40001 and on deadlock (40P01): restart the transaction, not the statement.', sourceId: 'pg-docs-errcodes' },
        { engine: 'mysql-innodb', summary: 'Retry guidance applies to lock waits and deadlocks too (ER_LOCK_DEADLOCK 1213).', sourceId: 'mysql-docs-deadlocks' },
        { engine: 'sqlite', summary: 'Set busy_timeout and retry on SQLITE_BUSY — the same contract in a single-writer world.', sourceId: 'sqlite-pragma' },
      ],
      scene: isolationAnomalyScenes[6],
    },
  ],
  sources: [
    SOURCES['pg-docs-txn-iso'],
    SOURCES['pg-docs-errcodes'],
    SOURCES['mysql-docs-iso'],
    SOURCES['mysql-docs-deadlocks'],
    SOURCES['sqlite-isolation'],
    SOURCES['sqlite-pragma'],
    SOURCES['berenson-critique'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'At Read Committed, both sessions run SELECT then UPDATE stock SET qty = $computed. Why does the update still lose a sale at Repeatable Read unless the SQL shape changes?',
    options: [
      'RR blocks the second session\u2019s read',
      'RR only refuses stale writes; the sessions computed from the same snapshot, so the fix is one atomic UPDATE (or SERIALIZABLE)',
      'RR converts all SELECTs to FOR SHARE automatically',
      'RR disables snapshots entirely',
    ],
    correctIndex: 1,
    explanation:
      'RR freezes the snapshot and aborts writes to rows changed by others (40001) — but both sessions here computed from the same snapshot and wrote different evaluation results. An atomic UPDATE rechecks qty on the live row; otherwise you need SERIALIZABLE with retries.',
  },
};
