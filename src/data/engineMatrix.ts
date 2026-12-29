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
];

export const ENGINE_LABELS: Record<string, string> = {
  'all': 'All engines',
  'postgres': 'PostgreSQL',
  'mysql-innodb': 'MySQL InnoDB',
  'sqlite': 'SQLite',
};
