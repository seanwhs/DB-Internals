import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { walRecoveryScenes } from '../scenes/walRecovery';

/**
 * Lesson: wal-recovery — write-ahead logging and crash recovery
 * (exemplar, 5-beat arc, 12 steps). All engine claims map to sources in
 * this file's `sources` list.
 */
export const walRecovery: Lesson = {
  id: 'wal-recovery',
  title: 'Write-Ahead Log: Commit, Crash, Recovery',
  minutes: 14,
  difficulty: 'advanced',
  prereqs: ['mvcc-visibility'],
  keywords: ['wal', 'redo', 'undo', 'lsn', 'checkpoint', 'fsync', 'torn page', 'full page image', 'aries', 'recovery', 'doublewrite', 'durability', 'postgres', 'mysql', 'sqlite'],
  snippets: {
    commit: {
      lang: 'sql',
      title: 'The transaction this lesson follows',
      code: [
        '-- One money movement. Everything below happens at commit time.',
        'BEGIN;',
        'UPDATE orders SET total = 128 WHERE id = 7;',
        'COMMIT;   -- returns only after the WAL commit record is flushed',
      ].join('\n'),
    },
    wal: {
      lang: 'text',
      title: 'What WAL records look like, in order',
      code: [
        '-- WAL = an append-only sequence of records, each with an LSN.',
        'LSN 0/1180  FPI        full page image of page 1 (first touch',
        '                        after the last checkpoint — torn-page guard)',
        'LSN 0/1201  UPD r7     the row-level change (delta record)',
        'LSN 0/1210  COMMIT A   commit record — flushing THIS is durability',
        '',
        '-- Rule: the WAL record is durable before the data page is.',
      ].join('\n'),
    },
    ckpt: {
      lang: 'text',
      title: 'Checkpoint: drawing the redo horizon',
      code: [
        '-- Checkpoint = flush dirty buffers, then log the horizon.',
        '1. write all dirty buffers to their data files',
        '2. write a CHECKPOINT record containing the redo point',
        '3. store the redo point in pg_control / redo log header',
        '',
        '-- Recovery starts at the redo point. Everything before it is',
        '-- already on disk; everything after must be replayed.',
      ].join('\n'),
    },
    recover: {
      lang: 'text',
      title: 'Recovery: analysis → redo → undo',
      code: [
        '-- ARIES-shaped recovery (PostgreSQL, InnoDB differ in detail):',
        '--   analysis  find the checkpoint record, rebuild the state of',
        '--             in-flight transactions and dirty pages at the crash',
        '--   redo      repeat history: reapply every logged change from',
        '--             the redo point, committed or not',
        '--   undo      roll back transactions that never committed,',
        '--             writing compensation records (CLRs) as you go',
      ].join('\n'),
    },
    tune: {
      lang: 'sql',
      title: 'Checkpoint tuning and the recovery budget',
      code: [
        '-- PostgreSQL: checkpoint every 5 min or 1 GB of WAL (defaults),',
        '-- spread over 90% of the interval so flush I/O stays flat.',
        'checkpoint_timeout = 5min',
        'max_wal_size = 1GB',
        'checkpoint_completion_target = 0.9',
        '',
        '-- InnoDB sizes the same trade via redo capacity (default 100MB):',
        'SET GLOBAL innodb_redo_log_capacity = 1073741824;  -- 1GB',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'wr-01',
      beat: 'problem',
      label: 'A committed change that lives only in RAM',
      description:
        'Txn A updates row 7 and commits. The change sits in the buffer pool; the data page will not be flushed for minutes. COMMIT returning does not mean the disk has the row — only that the log, if one exists, does.',
      codeRef: { snippetId: 'commit', highlightLines: [3] },
      metrics: { ioReads: 0, walBytes: 128 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG buffers changes in shared_buffers and flushes data pages long after commit — durability must come from somewhere else.', sourceId: 'pg-docs-wal-reliability' },
        { engine: 'mysql-innodb', summary: 'InnoDB buffer pool is the same idea: modified pages stay in memory until the flush list catches up.', sourceId: 'mysql-docs-bufpool' },
        { engine: 'sqlite', summary: 'SQLite keeps changed pages private in user space until commit; the file is untouched until later in the sequence.', sourceId: 'sqlite-atomiccommit' },
      ],
      scene: walRecoveryScenes[0],
    },
    {
      id: 'wr-02',
      beat: 'problem',
      label: 'Power loss between COMMIT and page flush',
      description:
        'The OS crashes. RAM is gone, the page on disk is stale — and the client already saw COMMIT. Worse: a page being written at that instant may be torn, half old sectors, half new. In-place updates alone cannot promise durability.',
      codeRef: { snippetId: 'commit', highlightLines: [2, 3] },
      metrics: { ioReads: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'Disk writes of 8kB pages can stop mid-page on power loss — torn pages mix old and new 512-byte sectors.', sourceId: 'pg-docs-wal-reliability' },
        { engine: 'mysql-innodb', summary: 'InnoDB faces the same hazard; its answer (doublewrite) comes later in this lesson.', sourceId: 'mysql-docs-doublewrite' },
        { engine: 'sqlite', summary: 'SQLite\u2019s rollback journal exists precisely to make a mid-commit crash roll back to a consistent state.', sourceId: 'sqlite-atomiccommit' },
      ],
      scene: walRecoveryScenes[1],
    },
    {
      id: 'wr-03',
      beat: 'technique',
      label: 'Log first, page later',
      description:
        'Before the buffer pool may modify a page, the engine appends a WAL record describing the change. Records carry a monotonically increasing LSN. The log is sequential I/O; the data pages can flush whenever it is convenient.',
      codeRef: { snippetId: 'wal', highlightLines: [3, 4] },
      metrics: { walBytes: 128 },
      engineNotes: [
        { engine: 'postgres', summary: 'WAL records are appended with an LSN — a byte offset into the WAL that increases monotonically.', sourceId: 'pg-docs-wal-internals' },
        { engine: 'mysql-innodb', summary: 'InnoDB\u2019s redo log encodes change requests as redo; data passes through it as an ever-increasing LSN.', sourceId: 'mysql-docs-redo' },
        { engine: 'sqlite', summary: 'In WAL mode SQLite appends checksummed frames to the -wal file; the commit frame marks the transaction.', sourceId: 'sqlite-wal' },
      ],
      scene: walRecoveryScenes[2],
    },
    {
      id: 'wr-04',
      beat: 'technique',
      label: 'Commit = flush the commit record',
      description:
        'COMMIT does not flush data pages. It flushes the log up to the commit record — one sequential fsync — and only then acknowledges. With synchronous_commit=off the ack comes early: a crash may lose recent commits, cleanly, as if aborted.',
      codeRef: { snippetId: 'wal', highlightLines: [4] },
      metrics: { walBytes: 256 },
      engineNotes: [
        { engine: 'postgres', summary: 'synchronous_commit=on (default) waits for the WAL flush; off risks losing recent commits without corrupting anything.', sourceId: 'pg-docs-wal-guc' },
        { engine: 'mysql-innodb', summary: 'innodb_flush_log_at_trx_commit=1 (default) flushes and syncs the redo log at each commit; 2 writes to the OS cache only.', sourceId: 'mysql-docs-redo' },
        { engine: 'sqlite', summary: 'synchronous=FULL (default in rollback mode) fsyncs the journal before the database pages — the step most of commit time goes to.', sourceId: 'sqlite-atomiccommit' },
      ],
      scene: walRecoveryScenes[3],
    },
    {
      id: 'wr-05',
      beat: 'technique',
      label: 'Full page images stop torn pages',
      description:
        'On the first modification of a page after a checkpoint, PostgreSQL writes the entire page image to WAL, not just the delta. Recovery rebuilds torn pages from the image. InnoDB instead writes pages first to the doublewrite buffer; SQLite\u2019s journal keeps the old content.',
      codeRef: { snippetId: 'wal', highlightLines: [3, 4] },
      metrics: { walBytes: 8192, ioReads: 1 },
      engineNotes: [
        { engine: 'postgres', summary: 'full_page_writes=on (default) logs a full page image on first touch after each checkpoint; recovery restores partially-written pages from it.', sourceId: 'pg-docs-wal-guc' },
        { engine: 'mysql-innodb', summary: 'The doublewrite buffer stages flushed pages in one sequential fsync before their final positions — recovery finds a good copy there.', sourceId: 'mysql-docs-doublewrite' },
        { engine: 'sqlite', summary: 'The rollback journal holds the original page content, so an interrupted write rolls back instead of being rebuilt.', sourceId: 'sqlite-atomiccommit' },
      ],
      scene: walRecoveryScenes[4],
    },
    {
      id: 'wr-06',
      beat: 'insight',
      label: 'The checkpoint draws the redo horizon',
      description:
        'A checkpoint flushes all dirty buffers to their data files and writes a checkpoint record whose redo point marks where recovery must start. Everything before the redo point is safe on disk; WAL before it can be recycled.',
      codeRef: { snippetId: 'ckpt', highlightLines: [2, 3, 4, 5] },
      metrics: { ioReads: 3, walBytes: 64 },
      engineNotes: [
        { engine: 'postgres', summary: 'At checkpoint time all dirty data pages are flushed and a checkpoint record is written; recovery looks at the latest one to find the redo record.', sourceId: 'pg-docs-wal-config' },
        { engine: 'mysql-innodb', summary: 'InnoDB stores the checkpoint LSN in the redo log file header; recovery starts at the latest checkpoint LSN.', sourceId: 'mysql-docs-redo' },
        { engine: 'sqlite', summary: 'WAL mode checkpoints copy frames from the -wal file back into the database, letting the WAL restart from the beginning.', sourceId: 'sqlite-wal' },
      ],
      scene: walRecoveryScenes[5],
    },
    {
      id: 'wr-07',
      beat: 'insight',
      label: 'Recovery repeats history',
      description:
        'Crash again. Recovery reads pg_control, loads the checkpoint record, and scans forward: every logged change is reapplied — committed or not. This "repeat history" redo pass, ARIES\u2019s core idea, restores the exact state at the crash before any decisions are made.',
      codeRef: { snippetId: 'recover', highlightLines: [4, 5, 6] },
      metrics: { ioReads: 4, walBytes: 512 },
      engineNotes: [
        { engine: 'postgres', summary: 'Recovery starts by reading pg_control, then the checkpoint record, then performs REDO scanning forward from the redo point.', sourceId: 'pg-docs-wal-internals' },
        { engine: 'mysql-innodb', summary: 'InnoDB checks all redo logs and starts at the latest checkpoint LSN, replaying modifications that never reached the data files.', sourceId: 'mysql-docs-redo' },
        { engine: 'sqlite', summary: 'SQLite\u2019s WAL recovery commits whatever is protected by a valid commit frame and ignores the rest — the frame boundary is the atomicity line.', sourceId: 'sqlite-wal' },
      ],
      scene: walRecoveryScenes[6],
    },
    {
      id: 'wr-08',
      beat: 'insight',
      label: 'Undo the losers',
      description:
        'After redo, transactions that never committed are rolled back. ARIES writes compensation log records (CLRs) so the undo itself is logged and restartable. InnoDB rolls back via undo logs; SQLite simply deletes the hot journal — the original pages were never the problem.',
      codeRef: { snippetId: 'recover', highlightLines: [5, 6] },
      metrics: { walBytes: 128, lockWaits: 0 },
      engineNotes: [
        { engine: 'postgres', summary: 'Uncommitted changes are undone during recovery; PG keeps commit status in pg_xact so losers are known precisely.', sourceId: 'aries-paper' },
        { engine: 'mysql-innodb', summary: 'InnoDB rolls back via its undo logs, and the purge thread later reclaims the history MVCC readers no longer need.', sourceId: 'mysql-docs-undo' },
        { engine: 'sqlite', summary: 'The next process that touches the database finds a hot journal, rolls the original pages back, and deletes the journal.', sourceId: 'sqlite-atomiccommit' },
      ],
      scene: walRecoveryScenes[7],
    },
    {
      id: 'wr-09',
      beat: 'case',
      label: 'Recovery drill: replaying a torn page',
      description:
        'Put it together on the worst page: recovery restores the full page image (a correct base), reapplies the delta record, skips the loser\u2019s change. The torn sectors never win because the image, not the disk, is the source of truth during replay.',
      codeRef: { snippetId: 'recover', highlightLines: [3, 4, 5, 6] },
      metrics: { ioReads: 6, walBytes: 8192 },
      engineNotes: [
        { engine: 'postgres', summary: 'Each WAL record is protected by CRC-32C; a torn page is rebuilt from its full page image, then updated by replaying deltas.', sourceId: 'pg-docs-wal-reliability' },
        { engine: 'mysql-innodb', summary: 'During crash recovery InnoDB finds the intact copy of the damaged page in the doublewrite buffer and repairs the file page.', sourceId: 'mysql-docs-doublewrite' },
        { engine: 'sqlite', summary: 'Rollback mode restores original page bytes from the journal — the damaged new content is simply overwritten.', sourceId: 'sqlite-atomiccommit' },
      ],
      scene: walRecoveryScenes[8],
    },
    {
      id: 'wr-10',
      beat: 'case',
      label: 'The checkpoint trade-off',
      description:
        'Rare checkpoints mean fast steady state but a long redo queue after a crash; frequent ones bound recovery but pay constant flush I/O. PostgreSQL spreads checkpoints over 90% of the interval; InnoDB slows user queries when redo capacity fills and a checkpoint must catch up.',
      codeRef: { snippetId: 'tune', highlightLines: [3, 4, 6, 7] },
      metrics: { ioReads: 12, walBytes: 1024 },
      engineNotes: [
        { engine: 'postgres', summary: 'Fewer checkpoints → faster normal running but more redo after a crash; the defaults are timeout 5min, max_wal_size 1GB, completion_target 0.9.', sourceId: 'pg-docs-wal-config' },
        { engine: 'mysql-innodb', summary: 'innodb_redo_log_capacity (default 100MB) bounds checkpoint age; when redo space is short, dirty pages are flushed more aggressively.', sourceId: 'mysql-docs-redo' },
        { engine: 'sqlite', summary: 'SQLite auto-checkpoints when the WAL reaches ~1000 pages (wal_autocheckpoint), keeping recovery and reader cost small.', sourceId: 'sqlite-wal' },
      ],
      scene: walRecoveryScenes[9],
    },
    {
      id: 'wr-11',
      beat: 'recap',
      label: 'Decision rule: budget the recovery, not just the commit',
      description:
        'Keep fsync and torn-page protection on. Size checkpoints for a recovery-time budget, not for peak throughput. Watch WAL age and checkpoint duration as first-class SLIs. And rehearse restores: a backup you have never restored is a rumor, not a backup.',
      codeRef: { snippetId: 'tune', highlightLines: [0, 1, 2, 3, 4, 5] },
      engineNotes: [
        { engine: 'postgres', summary: 'fsync=on and full_page_writes=on are the durability floor; raising checkpoint timeouts trades crash recovery for steady I/O.', sourceId: 'pg-docs-wal-guc' },
        { engine: 'mysql-innodb', summary: 'Keep innodb_flush_log_at_trx_commit=1 and the doublewrite buffer on unless you can rebuild the data from scratch.', sourceId: 'mysql-docs-redo' },
        { engine: 'sqlite', summary: 'WAL mode + synchronous=NORMAL trades a small window for speed; FULL keeps the journal double-fsync of the default.', sourceId: 'sqlite-atomiccommit' },
      ],
      scene: walRecoveryScenes[10],
    },
    {
      id: 'wr-12',
      beat: 'recap',
      label: 'Check yourself',
      description:
        'You can now narrate a commit from SQL to LSN, a crash from power loss to redo, and explain why a torn page cannot win — and why checkpoint tuning is a recovery-budget decision.',
      scene: walRecoveryScenes[11],
    },
  ],
  sources: [
    SOURCES['pg-docs-wal-reliability'],
    SOURCES['pg-docs-wal-config'],
    SOURCES['pg-docs-wal-internals'],
    SOURCES['pg-docs-wal-guc'],
    SOURCES['mysql-docs-redo'],
    SOURCES['mysql-docs-doublewrite'],
    SOURCES['mysql-docs-undo'],
    SOURCES['mysql-docs-bufpool'],
    SOURCES['sqlite-atomiccommit'],
    SOURCES['sqlite-wal'],
    SOURCES['aries-paper'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'A crash happens seconds after COMMIT returned (synchronous_commit=on). What makes the committed row survive?',
    options: [
      'The data page was flushed before the client was acked',
      'The commit record and the change record were already flushed to WAL; recovery redoes them from the redo point',
      'The operating system page cache preserves the page across crashes',
      'Nothing survives unless the checkpoint ran first',
    ],
    correctIndex: 1,
    explanation:
      'Commit waits only for the WAL flush, not the page flush. Recovery starts at the checkpoint\u2019s redo point and reapplies the logged changes — full page images make even torn pages reconstructible.',
  },
};
