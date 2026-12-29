import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { mvccScenes } from '../scenes/mvcc';

/**
 * Lesson: mvcc-visibility — snapshot isolation across concurrent
 * transactions (compact stub lesson for Track 3, valid 5-beat arc, 5 steps).
 */
export const mvccVisibility: Lesson = {
  id: 'mvcc-visibility',
  title: 'MVCC Snapshot Visibility (xmin/xmax)',
  minutes: 6,
  difficulty: 'intermediate',
  stub: true,
  prereqs: ['deadlock-cycle'],
  keywords: ['mvcc', 'xmin', 'xmax', 'snapshot', 'vacuum', 'bloat', 'visibility', 'read view'],
  snippets: {
    snapshot: {
      lang: 'sql',
      title: 'A repeatable-read reader',
      code: [
        'BEGIN ISOLATION LEVEL REPEATABLE READ;  -- snapshot at first read',
        'SELECT count(*) FROM orders;            -- sees committed rows ≤ xid 204',
        '-- Concurrent writer commits xid 205 rows: still invisible here.',
      ].join('\n'),
    },
    update: {
      lang: 'sql',
      title: 'The writer\u2019s side of the deal',
      code: [
        'UPDATE orders SET status = \'shipped\' WHERE id = 501;',
        '-- PostgreSQL: new row version (xmin 205), old version keeps xmax 205',
        '-- No lock taken against the reader\u2019s snapshot — versions coexist.',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'mv-01',
      beat: 'problem',
      label: 'Lock-based storage blocks readers',
      description:
        'In a lock-based design, every reader queues behind the writer\u2019s exclusive lock. One UPDATE turns a dashboard refresh into a pile-up — the database is idle and everything waits anyway.',
      metrics: { lockWaits: 1 },
      scene: mvccScenes[0],
    },
    {
      id: 'mv-02',
      beat: 'technique',
      label: 'MVCC: new version, no locks',
      description:
        'Multiversion concurrency control keeps both rows: the writer chains a new version (xmin 205) and marks the old one (xmax 205). Readers with an older snapshot simply keep reading v1 — nobody blocks anybody.',
      codeRef: { snippetId: 'update', highlightLines: [0, 1, 2] },
      metrics: { walBytes: 256 },
      engineNotes: [
        { engine: 'postgres', summary: 'Each row version carries xmin (creating xid) and xmax (deleting xid); readers pick the version visible to their snapshot.', sourceId: 'pg-docs-mvcc' },
        { engine: 'mysql-innodb', summary: 'InnoDB builds older versions from undo logs on demand; the read view filters by transaction ids.', sourceId: 'mysql-docs-undo' },
        { engine: 'sqlite', summary: 'WAL mode gives every reader a stable snapshot of the last committed frame — no version chains needed.', sourceId: 'sqlite-wal' },
      ],
      scene: mvccScenes[1],
    },
    {
      id: 'mv-03',
      beat: 'insight',
      label: 'The visibility rule',
      description:
        'A row version is visible to a snapshot when its creator (xmin) committed before the snapshot was taken and its deleter (xmax) did not commit before it. That single rule implements every isolation level\u2019s read behavior.',
      codeRef: { snippetId: 'snapshot', highlightLines: [0, 1, 2] },
      metrics: { rowsScanned: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'Visible = xmin committed before the snapshot AND xmax missing, aborted, or committed after it.', sourceId: 'pg-docs-mvcc' },
        { engine: 'mysql-innodb', summary: 'Same outcome via read views: versions newer than the view are reconstructed from undo.', sourceId: 'mysql-docs-undo' },
        { engine: 'sqlite', summary: 'WAL readers see a single committed database state; uncommitted frames are ignored.', sourceId: 'sqlite-wal' },
      ],
      scene: mvccScenes[2],
    },
    {
      id: 'mv-04',
      beat: 'case',
      label: 'Long readers pin dead versions',
      description:
        'The writer commits — but the reader\u2019s transaction is still open, holding snapshot 204. VACUUM cannot remove v1 because that snapshot may still need it. Idle-in-transaction sessions are how tables bloat.',
      codeRef: { snippetId: 'snapshot', highlightLines: [0] },
      engineNotes: [
        { engine: 'postgres', summary: 'VACUUM cannot remove versions still needed by the oldest snapshot — long transactions cause bloat.', sourceId: 'pg-docs-vacuum' },
        { engine: 'mysql-innodb', summary: 'Purge lags the oldest read view; long-running transactions grow undo history instead.', sourceId: 'mysql-docs-undo' },
        { engine: 'sqlite', summary: 'No vacuum pressure: WAL checkpoints only need the oldest reader\u2019s frame position.', sourceId: 'sqlite-wal' },
      ],
      scene: mvccScenes[3],
    },
    {
      id: 'mv-05',
      beat: 'recap',
      label: 'Snapshot hygiene',
      description:
        'Keep readers short, monitor the oldest running xid / read view, and let VACUUM (or purge, or checkpoints) keep up. Snapshot isolation\u2019s price is version storage — hygiene is the payment plan.',
      engineNotes: [
        { engine: 'postgres', summary: 'READ COMMITTED takes a snapshot per statement; REPEATABLE READ pins one per transaction.', sourceId: 'pg-docs-mvcc' },
        { engine: 'mysql-innodb', summary: 'InnoDB REPEATABLE READ behaves as snapshot isolation; write-skew anomalies remain possible.', sourceId: 'berenson-critique' },
        { engine: 'sqlite', summary: 'Single-writer WAL makes snapshot isolation trivial: readers never block the writer.', sourceId: 'sqlite-wal' },
      ],
      scene: mvccScenes[4],
    },
  ],
  sources: [
    SOURCES['pg-docs-mvcc'],
    SOURCES['pg-docs-vacuum'],
    SOURCES['mysql-docs-undo'],
    SOURCES['sqlite-wal'],
    SOURCES['berenson-critique'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'A REPEATABLE READ transaction opened an hour ago is still idle. What is the most likely consequence?',
    options: [
      'Its locks force writers to queue behind it',
      'Dead versions it could see cannot be cleaned yet, so the table bloats',
      'Its snapshot is refreshed automatically on each new statement',
      'Nothing — idle transactions are invisible to VACUUM',
    ],
    correctIndex: 1,
    explanation:
      'VACUUM (PG), purge (InnoDB) and checkpointing (SQLite WAL) must preserve versions/frames the oldest open snapshot might still read. An idle-in-transaction session pins that boundary.',
  },
};
