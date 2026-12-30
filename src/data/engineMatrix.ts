/**
 * Engine divergence matrix ("Engine Lens" backdrop) — rendered on the home
 * page and referenced by per-lesson EngineLens notes.
 */
export interface EngineMatrixRow {
  concept: string;
  postgres: string;
  mysql: string;
  sqlite: string;
}

export const ENGINE_MATRIX: EngineMatrixRow[] = [
  {
    concept: 'Table storage',
    postgres: 'Heap-organized + TID',
    mysql: 'Clustered by PK',
    sqlite: 'Rowid B-tree (or WITHOUT ROWID)',
  },
  {
    concept: 'MVCC mechanism',
    postgres: 'Append-only heap + xmin/xmax, VACUUM',
    mysql: 'Undo log + purge thread',
    sqlite: 'Rollback journal / WAL, single-writer',
  },
  {
    concept: 'Index structure',
    postgres: 'B-Tree (Lehman-Yao)',
    mysql: 'B+Tree clustered',
    sqlite: 'B-tree',
  },
  {
    concept: 'Concurrency',
    postgres: 'MVCC + SSI option',
    mysql: 'MVCC + gap locks / next-key',
    sqlite: 'WAL mode, one writer',
  },
  {
    concept: 'Crash recovery',
    postgres: 'WAL + checkpoints',
    mysql: 'Redo log + doublewrite',
    sqlite: 'WAL / rollback journal',
  },
  {
    concept: 'Index-only scan',
    postgres: 'Visibility Map',
    mysql: 'Covering index (secondary)',
    sqlite: 'Covering index',
  },
  {
    concept: 'Default isolation',
    postgres: 'Read Committed',
    mysql: 'Repeatable Read (gap locks on locking reads)',
    sqlite: 'Serializable (single writer)',
  },
  {
    concept: 'Write-ahead log',
    postgres: 'WAL in pg_wal, 16MB segments, LSN per record',
    mysql: 'InnoDB redo log, checkpoint LSN in header',
    sqlite: 'WAL frames / rollback journal',
  },
  {
    concept: 'Torn-page protection',
    postgres: 'Full page images (full_page_writes)',
    mysql: 'Doublewrite buffer',
    sqlite: 'Rollback journal keeps originals',
  },
  {
    concept: 'Buffer pool eviction',
    postgres: 'Clock sweep (shared_buffers)',
    mysql: 'LRU midpoint insertion (new/old sublists)',
    sqlite: 'Per-connection page cache (~2MB default)',
  },
  {
    concept: 'Planner statistics',
    postgres: 'pg_statistic: MCV + histograms, extended stats',
    mysql: 'Persistent stats, 10% auto-recalc',
    sqlite: 'sqlite_stat1 filled by ANALYZE',
  },
  {
    concept: 'Row layout',
    postgres: 'Fixed header + alignment padding + TOAST',
    mysql: 'DYNAMIC row format, off-page overflow',
    sqlite: 'Byte-packed records, no padding',
  },
];

export const ENGINE_LABELS: Record<string, string> = {
  'all': 'All engines',
  'postgres': 'PostgreSQL',
  'mysql-innodb': 'MySQL InnoDB',
  'sqlite': 'SQLite',
};
