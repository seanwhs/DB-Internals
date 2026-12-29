type Level = 'Beginner' | 'Intermediate' | 'Expert';
export type Problem = [level: Level, symptom: string, cause: string, check: string, fix: string];

export const problems: Problem[] = [
  ['Beginner', 'Duplicate rows keep appearing', 'No unique constraint, or a check-then-insert race.', 'GROUP BY the business key HAVING count(*) > 1', 'Clean up, add UNIQUE, insert with ON CONFLICT.'],
  ['Beginner', 'A filter misses rows with empty values', 'NULL is unknown, so <> and NOT IN do not match it.', 'Count rows WHERE col IS NULL', 'Use IS DISTINCT FROM or NOT EXISTS.'],
  ['Beginner', 'Totals are too high after a join', 'A one-to-many join repeats rows before summing.', 'Compare count(*) with count(DISTINCT id)', 'Aggregate the many side first, then join.'],
  ['Beginner', 'Times shift by some hours', 'Local times stored without a zone.', 'Check the column type and SHOW timezone', 'Store instants as timestamptz; convert old data with its known zone.'],
  ['Intermediate', 'A query became slow as data grew', 'Missing index, stale statistics or a changed plan.', 'EXPLAIN (ANALYZE, BUFFERS) on a safe copy', 'Fix the largest estimate error or unnecessary read first.'],
  ['Intermediate', 'The app runs hundreds of queries per page', 'N+1 loading from a loop.', 'Look for high calls in pg_stat_statements', 'Join or fetch by a list of ids.'],
  ['Intermediate', 'Too many connections', 'Each app instance holds a large pool.', 'Count rows in pg_stat_activity by state', 'Cap pools and add a connection pooler.'],
  ['Intermediate', 'Users do not see what they just saved', 'The read went to a lagging replica.', 'Compare replay lag in pg_stat_replication', 'Read from the primary after writes, or WAIT FOR LSN (19+).'],
  ['Expert', 'A table keeps growing though rows do not', 'Dead row versions cannot be removed or reused quickly enough.', 'n_dead_tup, old transactions, replication slots', 'Remove what holds vacuum back, then tune autovacuum.'],
  ['Expert', 'A migration froze the application', 'DDL waited for a strong lock and others queued behind it.', 'pg_blocking_pids for waiting sessions', 'Set lock_timeout, retry, and use expand and contract.'],
  ['Expert', 'Random deadlock errors', 'Transactions lock the same rows in different orders.', 'Read the deadlock detail in the server log', 'Use one lock order and retry the transaction.'],
  ['Expert', 'The disk is filling with WAL', 'A failed archive or an abandoned replication slot retains it.', 'pg_replication_slots and pg_stat_archiver', 'Repair the consumer or archive. Never delete WAL files by hand.'],
];

export const glossary: [term: string, meaning: string][] = [
  ['ACID', 'Atomicity, consistency, isolation, durability.'],
  ['B+ tree', 'Balanced index with sorted keys and linked leaf pages.'],
  ['Bloat', 'Space in a table or index that holds no useful data.'],
  ['Cardinality', 'Number of rows, or distinct values, depending on context.'],
  ['CTE', 'A named subquery introduced by WITH.'],
  ['Deadlock', 'Transactions waiting on each other in a cycle.'],
  ['Idempotent', 'Safe to repeat: the effect happens once.'],
  ['MVCC', 'Keeping row versions so readers see a consistent snapshot.'],
  ['Page', 'Fixed-size block the engine reads and writes; 8 kB by default in PostgreSQL.'],
  ['PITR', 'Point-in-time recovery from a base backup plus archived WAL.'],
  ['Selectivity', 'Fraction of rows that a condition keeps.'],
  ['WAL', 'Write-ahead log, written before the data pages it describes.'],
];
