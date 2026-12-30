import type { TrackId } from './types';

export interface Reference {
  cheatsheet: [heading: string, lines: string[]][];
  deepDive: { title: string; text: string; code?: string; doc: string }[];
}
const d = 'https://www.postgresql.org/docs/current/';

export const references: Record<TrackId, Reference> = {
  'schema-design': {
    cheatsheet: [
      ['Starter DDL', ['id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY', 'email text NOT NULL UNIQUE', 'total numeric(12,2) NOT NULL CHECK (total >= 0)', 'user_id bigint NOT NULL REFERENCES users ON DELETE RESTRICT', 'created_at timestamptz NOT NULL DEFAULT now()']],
      ['Keys and types', ['bigint GENERATED ALWAYS AS IDENTITY for internal ids.', 'uuidv7() (PostgreSQL 18+) for ids created across systems; it reveals creation time.', 'timestamptz for instants, numeric for money, text plus CHECK for bounded strings.']],
      ['Constraints', ['UNIQUE allows many NULLs unless NULLS NOT DISTINCT (15+).', 'Foreign key columns are not indexed automatically.', 'NOT IN (subquery) returns no rows if the subquery yields a NULL: use NOT EXISTS.', 'No overlaps (18+): PRIMARY KEY (room_id, during WITHOUT OVERLAPS), with btree_gist.']],
      ['Modeling choices', ['One-to-many: FK on the many side. Many-to-many: junction table.', 'Snapshot values that must not change later, such as the price on an order line.', 'Lookup table when values carry data; enum only for a very stable set.']],
      ['Design review', ['Can any fact be stored twice?', 'Which invalid row could still be inserted?', 'What happens on delete: restrict, cascade or keep history?']],
    ],
    deepDive: [
      { title: 'EAV and polymorphic associations', text: 'An entity-attribute-value table loses types, NOT NULL and foreign keys, and needs a join per attribute. A (type, id) pair cannot be a real foreign key. Prefer one nullable FK per target with a CHECK that exactly one is set.', code: 'CHECK (num_nonnulls(post_id, photo_id) = 1)', doc: `${d}ddl-constraints.html` },
      { title: 'Functional dependencies and BCNF', text: 'X -> Y means equal X values force equal Y values. Suppose each teacher teaches one course, and each student has one teacher per course. Then (student, course) -> teacher and teacher -> course. This is in 3NF but not BCNF, because teacher is not a key. Splitting into (teacher, course) and (student, teacher) removes the repetition, but the rule "one teacher per student per course" can no longer be a simple key. That loss is the trade-off.', doc: `${d}ddl-constraints.html` },
      { title: 'Bitemporal history', text: 'Valid time answers when a fact held in the world. Transaction time answers when the database held it. A correction closes the old row and inserts a new one, so past reports stay reproducible.', code: 'CREATE TABLE price (\n  sku text,\n  amount numeric,\n  valid_during daterange,\n  recorded_during tstzrange\n);', doc: `${d}rangetypes.html` },
      { title: 'JSONB boundaries', text: 'Keep a field in a column if you join on it, constrain it, or report on it. JSONB suits sparse attributes and raw payloads. Changing one key rewrites the whole value, and planner estimates inside documents are weak.', code: "CREATE INDEX ON product USING gin (attrs);\nSELECT * FROM product WHERE attrs @> '{\"color\":\"red\"}';", doc: `${d}datatype-json.html` },
      { title: 'Get or create without races', text: 'Checking first and inserting second lets two sessions both insert. Put a UNIQUE constraint in place and use ON CONFLICT. PostgreSQL 19 adds DO SELECT, which returns the existing row in the same statement.', code: '-- PostgreSQL 19+\nINSERT INTO users (email) VALUES ($1)\nON CONFLICT (email) DO SELECT\nRETURNING id;', doc: `${d}sql-insert.html` },
      { title: 'TOAST: the four storage strategies', text: 'PLAIN forbids compression and out-of-line storage; EXTENDED (the default) compresses first, then moves out-of-line; EXTERNAL moves without compressing, which makes substring reads on wide text faster; MAIN compresses but only moves as a last resort. The threshold where TOAST kicks in is a row wider than about 2kB.', doc: `${d}storage-toast.html` },
      { title: 'Overflow rules in InnoDB', text: 'DYNAMIC (the default row format) stores long variable-length values fully off-page behind a 20-byte pointer; COMPACT keeps a 768-byte prefix inline. Row format is chosen per table with ROW_FORMAT and survives only if you set it explicitly — table-rebuilding ALTERs can silently reset it to the default.', doc: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-row-format.html' },
    ],
  },
  'query-mechanics': {
    cheatsheet: [
      ['Diagnostic SQL', ['EXPLAIN (ANALYZE, BUFFERS) SELECT ...;', 'ANALYZE orders;', 'SELECT indexrelname, idx_scan FROM pg_stat_user_indexes ORDER BY idx_scan;', 'With pg_stat_statements: SELECT query, calls, total_exec_time FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;']],
      ['Reading a plan', ['Start at the most indented nodes.', 'Multiply actual time and rows by loops.', 'Large "Rows Removed by Filter": an index may help.', 'shared hit = found in cache; read = fetched from outside it.', '"external merge Disk" means a sort spilled.']],
      ['Index choice', ['BRIN: huge tables whose values follow physical order.', 'Expression: CREATE INDEX ON users (lower(email));', 'PostgreSQL 18 can skip-scan some B-trees without a leading-column condition; do not rely on it for hot queries.']],
      ['Common index blockers', ['A function on the column without a matching expression index.', 'LIKE with a leading % (consider pg_trgm with GIN).', 'Low selectivity: a sequential scan can be cheaper.']],
      ['Query patterns', ['Keyset paging: WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 20.', 'EXISTS to test for presence; avoid N+1 query loops.']],
    ],
    deepDive: [
      { title: 'Choosing a join', text: 'A nested loop repeats the inner side for each outer row, so a low row estimate can make it disastrous. A hash join builds a table from one input and spills in batches when memory runs short. A merge join walks two sorted inputs and benefits from indexes that already provide the order.', doc: `${d}using-explain.html` },
      { title: 'Why estimates go wrong', text: 'The planner works from sampled statistics and often assumes columns are independent. City and postcode are not, so combining their filters can badly underestimate rows. Extended statistics teach it the link.', code: 'CREATE STATISTICS addr_stats (dependencies)\n  ON city, postcode FROM addresses;\nANALYZE addresses;', doc: `${d}planner-stats.html` },
      { title: 'B+ tree cost and write amplification', text: 'A lookup walks a few levels from root to leaf, then may visit the heap. Each insert also updates every index. An update can avoid new index entries (a HOT update) when no indexed column changes, ignoring summarizing indexes such as BRIN, and the page has room.', doc: `${d}storage-hot.html` },
      { title: 'Index-only scans', text: 'The index must hold every column needed, and the visibility map must show the page as all-visible. High "Heap Fetches" in a plan means vacuum has not caught up.', doc: `${d}indexes-index-only-scans.html` },
      { title: 'Plan stability and table rewrites in PostgreSQL 19', text: 'The pg_plan_advice extension lets you guide or stabilise plans; fix statistics and indexes first. REPACK reclaims bloat, and its CONCURRENTLY option allows reads and writes during most of the work.', doc: `${d}release-19.html` },
      { title: 'Where row estimates come from', text: 'ANALYZE samples 300 × statistics_target rows per column and records most-common values with frequencies, histogram bounds for the tail, correlation with physical order, and distinct counts. The planner combines these per-column numbers; it never samples your query\u2019s data at run time.', doc: `${d}planner-stats.html` },
      { title: 'Extended statistics: the kinds', text: 'dependencies records that two columns are functionally linked; ndistinct estimates distinct combinations; mcv stores frequent value pairs. Add them for columns that move together (city and postcode), then ANALYZE so they populate.', doc: `${d}planner-stats.html` },
      { title: 'Row size you can measure', text: 'pg_column_size(row(…)) shows what a tuple body costs including padding; pg_total_relation_size adds index and TOAST. Compare column orders before a big build — padding is a schema decision, not an accident.', doc: `${d}functions-admin.html` },
    ],
  },
  'concurrency-reliability': {
    cheatsheet: [
      ['Incident SQL', ['SELECT pid, state, xact_start, query FROM pg_stat_activity ORDER BY xact_start;', 'SELECT pid, pg_blocking_pids(pid) FROM pg_stat_activity;', 'SELECT pg_cancel_backend(pid); -- try before pg_terminate_backend', 'SELECT relname, n_dead_tup, last_autovacuum FROM pg_stat_user_tables ORDER BY n_dead_tup DESC;']],
      ['Anomalies', ['Lost update: two read-modify-writes, one vanishes. Use SET n = n + 1 or lock first.', 'Write skew: two transactions read the same rule, then change different rows.', 'Phantom: a repeated search finds new rows.']],
      ['Locking patterns', ['Job queue: SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1.', 'Fail fast: FOR UPDATE NOWAIT.', 'Find blockers: pg_blocking_pids(pid).']],
      ['Safe migrations', ['CREATE INDEX CONCURRENTLY runs outside a transaction; drop any INVALID index left by a failure.', 'Add foreign keys and checks as NOT VALID, then VALIDATE CONSTRAINT.', "SET lock_timeout = '2s'; and retry."]],
      ['Operations', ['Watch: oldest transaction, dead rows, replica lag, connections.', 'RPO = data you can lose; RTO = time to recover.', 'Read your own writes on a standby (19+): WAIT FOR LSN.']],
    ],
    deepDive: [
      { title: 'Expand and contract, step by step', text: 'To replace a column: add the new one, write both, backfill in small batches, verify, switch reads, stop old writes, then drop the old column in a later release. Each step must work with the previous application version so you can roll back.', doc: `${d}sql-altertable.html` },
      { title: 'How MVCC decides what you see', text: 'An update creates a new row version. A snapshot determines which versions are visible, so plain reads do not block writes. Read Committed takes a snapshot per statement; Repeatable Read keeps one for the transaction. Vacuum removes versions no snapshot needs.', doc: `${d}mvcc.html` },
      { title: 'Idempotent retries', text: 'A commit can succeed while the reply is lost. Retrying blindly may charge twice. Store a unique request key in the same transaction as the effect.', code: 'INSERT INTO requests (key) VALUES ($1)\nON CONFLICT DO NOTHING;\n-- 0 rows inserted: already handled', doc: `${d}transaction-iso.html` },
      { title: 'Row-level security for tenants', text: 'Set the tenant inside each transaction so pooled connections do not leak it to the next request. Superusers and BYPASSRLS roles skip policies.', code: "ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;\nALTER TABLE invoice FORCE ROW LEVEL SECURITY;\nCREATE POLICY tenant ON invoice\n  USING (tenant_id = current_setting('app.tenant')::bigint);\n-- per transaction:\nSELECT set_config('app.tenant', '42', true);", doc: `${d}ddl-rowsecurity.html` },
      { title: 'WAL, commit and recovery', text: 'Changes are logged before data pages are written. With default synchronous commit, success is reported after the commit record is flushed locally. Recovery replays the log from a checkpoint; point-in-time recovery replays archived WAL over a base backup.', doc: `${d}wal-intro.html` },
      { title: 'How SSI catches write skew', text: 'Serializable reads exactly like Repeatable Read but records every read as a predicate (SIREAD) lock. When read-write dependencies form a cycle — each transaction read rows the other is about to write — one transaction is aborted at commit with 40001, and the application retries the whole transaction.', doc: `${d}transaction-iso.html` },
      { title: 'The commit path and its knobs', text: 'full_page_writes (on) logs a full page image on the first touch of a page after each checkpoint, making torn pages recoverable. synchronous_commit (on) waits for the WAL flush before acking; off trades a small window of clean data loss for latency. wal_buffers defaults to 1/32 of shared_buffers.', doc: `${d}runtime-config-wal.html` },
      { title: 'Recovery passes, ARIES-shaped', text: 'PostgreSQL reads pg_control, loads the latest checkpoint record, and redoes from its redo point — repeating history including uncommitted work — then undoes the losers. InnoDB replays from the checkpoint LSN in the redo log header; SQLite\u2019s next reader rolls back a hot journal before first use.', doc: 'https://www.postgresql.org/docs/17/wal-internals.html' },
      { title: 'Scan-resistant caching', text: 'InnoDB splits its LRU into young and old sublists and inserts new pages at the midpoint; one-touch scan pages age out without evicting the young end. PostgreSQL instead confines bulk operations such as VACUUM to a small ring buffer (vacuum_buffer_usage_limit, default 256kB).', doc: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-buffer-pool.html' },
    ],
  },
};
