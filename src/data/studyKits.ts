import type { TrackId } from './types';

interface Task { task: string; answer: string }
export interface StudyKit {
  guide: [what: string, why: string, how: string, when: string];
  cheatsheet: string[];
  quiz: { q: string; options: string[]; correct: number; why: string }[];
  challenge: Task;
  lab: Task;
  deepDive: { title: string; text: string }[];
}

export const studyKits: Record<TrackId, StudyKit> = {
  'schema-design': {
    guide: [
      'Turning real-world rules into tables, keys and constraints (modeling and normalization).',
      'The database is the last guard of integrity. A bad model causes duplicate, contradictory data that code cannot reliably repair.',
      'List entities and relationships, pick keys, add NOT NULL, UNIQUE, FK and CHECK, then normalize to 3NF.',
      'Before the first table, and again when access patterns change. Denormalize only after measuring a slow read.',
    ],
    cheatsheet: [
      '1NF: one value per column. 2NF: no dependency on part of a key.',
      '3NF: no dependency between non-key columns. BCNF: every determinant is a candidate key.',
      'Surrogate key for identity; keep a UNIQUE constraint on the natural key.',
      'NULL means unknown: use IS NULL, never = NULL. CHECK passes when the result is NULL.',
      'JSONB for optional attributes; columns for joins, FKs and reporting.',
      'Avoid EAV and polymorphic associations. Prefer UUIDv7 or bigint over UUIDv4 for index locality.',
      'History: valid time = true in the world; transaction time = when the database learned it.',
    ],
    quiz: [
      { q: 'orders(id, customer_id, customer_email) breaks which form?', options: ['1NF', '2NF', '3NF'], correct: 2, why: 'customer_email depends on customer_id, a non-key column.' },
      { q: 'What does CHECK (price > 0) do with a NULL price?', options: ['Rejects it', 'Accepts it', 'Stores 0'], correct: 1, why: 'The check is unknown, not false. Add NOT NULL too.' },
    ],
    challenge: { task: 'A clinic sheet has columns patient, phone, doctor, doctor_room, visit_time. Normalize it to 3NF.', answer: 'patients(id, name, phone); doctors(id, name, room); visits(id, patient_id FK, doctor_id FK, visit_time). This assumes a doctor keeps one room.' },
    lab: { task: 'In PostgreSQL, make a bookings table that can never hold two overlapping bookings for one room.', answer: 'CREATE EXTENSION btree_gist;\nCREATE TABLE bookings (\n  room_id int NOT NULL,\n  during tstzrange NOT NULL,\n  EXCLUDE USING gist (room_id WITH =, during WITH &&)\n);' },
    deepDive: [
      { title: 'Temporal and audit modeling', text: 'updated_at only says that a row changed, not what it was before. Use append-only history or ledger rows when you must answer "what did we believe on 1 March?". Soft deletes keep every query and unique index aware of dead rows; an archive table avoids that.' },
      { title: 'Intentional denormalization', text: 'Materialized views and read models (CQRS-lite) trade freshness for cheap reads. Decide who refreshes them and how stale they may be.' },
    ],
  },
  'query-mechanics': {
    guide: [
      'How the planner and executor find, join and sort rows using pages and indexes.',
      'The same SQL can read ten pages or ten million. Knowing the plan lets you fix the cause.',
      'Run EXPLAIN (ANALYZE, BUFFERS), compare estimated with actual rows, then change the index or query. ANALYZE really executes the statement.',
      'When a query misses its latency budget. Design indexes from real access patterns, not from every column.',
    ],
    cheatsheet: [
      'Composite index: equality columns first, then the range or sort column.',
      'Partial index: CREATE INDEX ON orders (created_at) WHERE status = \'open\';',
      'Covering: CREATE INDEX ON orders (customer_id) INCLUDE (total);',
      'B-tree for equality, range and order. GIN for JSONB, arrays and full text.',
      'Nested loop: small outer input. Hash join: large equality joins. Merge join: sorted inputs.',
      'Every index adds write cost. Build on live tables with CREATE INDEX CONCURRENTLY.',
    ],
    quiz: [
      { q: 'Best index for WHERE tenant_id = 7 AND created_at > x?', options: ['(created_at, tenant_id)', '(tenant_id, created_at)', 'GIN on both'], correct: 1, why: 'Equality first narrows to one contiguous range.' },
      { q: 'Estimated 10 rows, actual 100000. First thing to check?', options: ['Statistics', 'Disk size', 'Connection pool'], correct: 0, why: 'Stale or insufficient statistics mislead the planner.' },
    ],
    challenge: { task: 'Speed up: SELECT id, total FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20;', answer: 'CREATE INDEX ON orders (customer_id, created_at DESC) INCLUDE (id, total);\nIt filters and returns rows already ordered. Index-only scans also depend on the visibility map.' },
    lab: { task: 'Load 1,000,000 rows with generate_series. Compare a filtered query before and after adding an index, using EXPLAIN (ANALYZE, BUFFERS).', answer: 'CREATE TABLE t AS SELECT g AS id, g % 10000 AS k FROM generate_series(1,1000000) g;\nANALYZE t;\nEXPLAIN (ANALYZE, BUFFERS) SELECT * FROM t WHERE k = 42;\nCREATE INDEX ON t (k);\n-- Run EXPLAIN again and compare buffers.' },
    deepDive: [
      { title: 'Heap and clustered storage', text: 'PostgreSQL tables are heaps with separate indexes. InnoDB stores rows in the primary key B+ tree, so a wide or random primary key makes every secondary index and insert costlier.' },
      { title: 'Spills and memory', text: 'Sorts and hashes that exceed work_mem use temporary files. The limit applies per operation, so raising it globally can exhaust memory.' },
    ],
  },
  'concurrency-reliability': {
    guide: [
      'How transactions stay correct while many run at once, and how data survives crashes and change.',
      'Code that works for one user can oversell, double-charge or deadlock under load.',
      'Choose an isolation level, lock rows in a consistent order, keep transactions short and retry failures.',
      'Whenever a decision depends on data another transaction can change, and before every production migration.',
    ],
    cheatsheet: [
      'PostgreSQL levels: Read Committed (default), Repeatable Read, Serializable.',
      'Retry serialization failures (SQLSTATE 40001) and deadlocks (40P01).',
      'Pessimistic: SELECT ... FOR UPDATE. Optimistic: UPDATE ... WHERE version = $n.',
      'Migrations: expand, backfill in batches, switch reads, contract. Set lock_timeout.',
      'Long transactions stop vacuum from removing dead rows.',
      'Replicas can lag. A backup counts only after a tested restore; PITR needs WAL.',
      'Multi-tenant: row-level security for shared tables; table owners bypass it unless forced.',
    ],
    quiz: [
      { q: 'Which level prevents write skew in PostgreSQL?', options: ['Read Committed', 'Repeatable Read', 'Serializable'], correct: 2, why: 'Repeatable Read is snapshot isolation, which permits write skew.' },
      { q: 'Safest way to rename a column with no downtime?', options: ['RENAME during peak', 'Expand and contract', 'Drop and re-add'], correct: 1, why: 'Old and new application versions both keep working.' },
    ],
    challenge: { task: 'Two on-call doctors each check that another is on call, then both go off. Prevent it.', answer: 'Run both transactions as SERIALIZABLE and retry the one that fails. Or lock all on-call rows with SELECT ... FOR UPDATE before deciding.' },
    lab: { task: 'With two psql sessions, create a deadlock, then fix it.', answer: 'CREATE TABLE a(id int PRIMARY KEY, n int);\nINSERT INTO a VALUES (1,0),(2,0);\nA: BEGIN; UPDATE a SET n=1 WHERE id=1;\nB: BEGIN; UPDATE a SET n=1 WHERE id=2;\nA: UPDATE a SET n=1 WHERE id=2;\nB: UPDATE a SET n=1 WHERE id=1;\nFix: both sessions update id 1 first, then id 2.' },
    deepDive: [
      { title: 'Dialect differences', text: 'InnoDB defaults to Repeatable Read and uses gap and next-key locks on many range operations. SQL Server and Oracle differ too, so test on your engine.' },
      { title: 'Running in production', text: 'Pool connections, watch replica lag, autovacuum and slow queries, and partition only when pruning or retention justifies it. Capstone: design a ticketing schema, load-test it and defend each trade-off with plans.' },
    ],
  },
};
