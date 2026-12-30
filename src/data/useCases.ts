import type { TrackId } from './types';

export interface UseCase { title: string; need: string; approach: string; watch: string; sql: string }

export const useCases: Record<TrackId, UseCase[]> = {
  'schema-design': [
    { title: 'Billing ledger', need: 'Every balance must be explainable.', approach: 'Append balanced debit and credit rows; correct mistakes with reversing entries.', watch: 'A row CHECK cannot prove a transfer sums to zero. Enforce it in the posting function or a deferred constraint trigger.', sql: 'CREATE TABLE entry (\n  transfer_id bigint NOT NULL,\n  account_id bigint NOT NULL,\n  amount numeric(12,2) NOT NULL CHECK (amount <> 0)\n);' },
    { title: 'Online shop orders', need: 'Old invoices must not change when prices do.', approach: 'Copy the unit price onto each order line.', watch: 'This is a historical fact, not careless duplication.', sql: 'CREATE TABLE order_line (\n  order_id bigint,\n  product_id bigint,\n  qty int CHECK (qty > 0),\n  unit_price numeric(12,2) NOT NULL,\n  PRIMARY KEY (order_id, product_id)\n);' },
    { title: 'Reusable email after soft delete', need: 'Deleted accounts must not block new sign-ups.', approach: 'Make uniqueness apply to live rows only.', watch: 'Every query must still filter deleted rows.', sql: 'CREATE UNIQUE INDEX ON users (lower(email))\n  WHERE deleted_at IS NULL;' },
    { title: 'Multi-tenant SaaS', need: 'A row must never point at another tenant’s data.', approach: 'Carry tenant_id in keys and foreign keys.', watch: 'Wider keys; add row-level security for reads.', sql: 'CREATE TABLE project (\n  tenant_id bigint, id bigint,\n  PRIMARY KEY (tenant_id, id)\n);\nCREATE TABLE task (\n  tenant_id bigint, id bigint, project_id bigint NOT NULL,\n  PRIMARY KEY (tenant_id, id),\n  FOREIGN KEY (tenant_id, project_id) REFERENCES project\n);' },
    { title: 'Hotel room booking', need: 'Two guests must never get the same nights.', approach: 'Store the stay as a range with an exclusion constraint.', watch: 'Needs btree_gist; handle the violation as "already booked".', sql: 'CREATE EXTENSION IF NOT EXISTS btree_gist;\nCREATE TABLE stay (\n  room int, nights daterange,\n  EXCLUDE USING gist (room WITH =, nights WITH &&)\n);' },
    { title: 'Comment threads', need: 'Show replies nested under a post.', approach: 'A self-referencing key read with a recursive query.', watch: 'Limit depth for very large threads.', sql: 'WITH RECURSIVE t AS (\n  SELECT * FROM comment WHERE id = $1\n  UNION ALL\n  SELECT c.* FROM comment c JOIN t ON c.parent_id = t.id\n)\nSELECT * FROM t;' },
    { title: 'Product attributes', need: 'Each category has different optional fields.', approach: 'Keep shared fields as columns and the rest in JSONB.', watch: 'Promote a field to a column once you join or constrain it.', sql: "CREATE TABLE item (\n  id bigint PRIMARY KEY,\n  price numeric(12,2) NOT NULL,\n  attrs jsonb NOT NULL DEFAULT '{}'\n);" },
  ],
  'query-mechanics': [
    { title: 'Endless activity feed', need: 'Page 500 should be as fast as page 1.', approach: 'Use keyset pagination with a matching index.', watch: 'Users cannot jump to an arbitrary page number.', sql: 'CREATE INDEX ON event (user_id, created_at DESC, id DESC);\nSELECT * FROM event\nWHERE user_id = $1 AND (created_at, id) < ($2, $3)\nORDER BY created_at DESC, id DESC LIMIT 20;' },
    { title: 'Product search', need: 'Find words inside titles.', approach: 'Full-text search with a GIN expression index.', watch: 'The query expression must match the index.', sql: "CREATE INDEX ON product USING gin (to_tsvector('english', title));\nSELECT * FROM product\nWHERE to_tsvector('english', title) @@ plainto_tsquery('english', $1);" },
    { title: 'Sensor time series', need: 'Query recent ranges and expire old data.', approach: 'Partition by time and use BRIN for ordered timestamps.', watch: 'Create partitions ahead of time.', sql: 'CREATE TABLE reading (at timestamptz NOT NULL, v float8)\n  PARTITION BY RANGE (at);\nCREATE INDEX ON reading USING brin (at);' },
    { title: 'Sales dashboard', need: 'Heavy totals, slight staleness is fine.', approach: 'Precompute with a materialized view.', watch: 'CONCURRENTLY needs a unique index, and you must schedule the refresh.', sql: 'CREATE MATERIALIZED VIEW daily AS\n  SELECT created_at::date AS day, sum(total) AS total\n  FROM orders GROUP BY 1;\nCREATE UNIQUE INDEX ON daily (day);\nREFRESH MATERIALIZED VIEW CONCURRENTLY daily;' },
    { title: 'Open tickets screen', need: 'Few rows are open among millions.', approach: 'Index only the open rows.', watch: 'The query must imply the index condition.', sql: "CREATE INDEX ON ticket (created_at) WHERE status = 'open';" },
    { title: 'Latest reading per device', need: 'One newest row for each device.', approach: 'DISTINCT ON with a matching index.', watch: 'Over very long histories, a lateral lookup per device can be faster.', sql: 'CREATE INDEX ON reading (device_id, at DESC);\nSELECT DISTINCT ON (device_id) *\nFROM reading ORDER BY device_id, at DESC;' },
    { title: 'Contains search', need: 'Find text in the middle of a name.', approach: 'A trigram GIN index.', watch: 'Very short search terms narrow little.', sql: 'CREATE EXTENSION IF NOT EXISTS pg_trgm;\nCREATE INDEX ON customer USING gin (name gin_trgm_ops);\nSELECT * FROM customer WHERE name ILIKE $1;' },
  ],
  'concurrency-reliability': [
    { title: 'Flash sale stock', need: 'Never sell more than you have.', approach: 'Check and decrement in one statement.', watch: 'Zero rows updated means sold out. A very popular row becomes a queue.', sql: 'UPDATE stock SET qty = qty - $1\nWHERE sku = $2 AND qty >= $1;' },
    { title: 'Background job queue', need: 'Many workers, no job claimed twice at once.', approach: 'Skip rows other workers have locked.', watch: 'Jobs can rerun after a crash, so make them idempotent.', sql: "BEGIN;\nSELECT id FROM job WHERE state = 'new'\nORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1;\n-- do short work, mark done\nCOMMIT;" },
    { title: 'Order events for other services', need: 'Do not lose or invent messages.', approach: 'Write the order and an outbox row in one transaction; publish afterwards.', watch: 'Delivery may repeat, so consumers deduplicate.', sql: 'BEGIN;\nINSERT INTO orders (id) VALUES ($1);\nINSERT INTO outbox (event, ref) VALUES (\'order.created\', $1);\nCOMMIT;' },
    { title: 'Two people editing one record', need: 'No silent overwrite while a form is open.', approach: 'Optimistic locking with a version column.', watch: 'On zero rows, show the newer copy and let the user merge.', sql: 'UPDATE doc SET body = $1, version = version + 1\nWHERE id = $2 AND version = $3;' },
    { title: 'Payment webhook delivered twice', need: 'The same event must apply once.', approach: 'Record the event id in the same transaction as the effect.', watch: 'Apply the effect only if the insert returned a row.', sql: 'INSERT INTO seen_event (id) VALUES ($1)\nON CONFLICT DO NOTHING RETURNING id;' },
    { title: 'Seat hold at checkout', need: 'Reserve a seat for ten minutes.', approach: 'Claim it atomically with an expiry time.', watch: 'Confirm only if the same buyer still holds it.', sql: "UPDATE seat SET holder = $1, held_until = now() + interval '10 minutes'\nWHERE id = $2 AND sold_at IS NULL\n  AND (held_until IS NULL OR held_until < now());" },
    { title: 'Large backfill', need: 'Fill a new column without long locks.', approach: 'Update small batches, committing each one.', watch: 'Repeat until no rows change, and watch replica lag.', sql: 'UPDATE users SET email_norm = lower(email)\nWHERE id IN (\n  SELECT id FROM users\n  WHERE email_norm IS NULL AND email IS NOT NULL\n  LIMIT 1000);' },
  ],
};

/** Short "where you would use this" notes, keyed by lesson id. */
export const lessonUses: Record<string, string[]> = {
  'btree-split': ['Choosing between random and time-ordered ids for a busy orders table.', 'Explaining why bulk inserts slow down as indexes are added.'],
  'index-only-scan': ['An account page that lists order dates and totals.', 'Finding why a covering index still reads the table.'],
  'join-spill': ['A monthly report that suddenly takes minutes.', 'Deciding whether to raise work_mem for one batch job.'],
  'deadlock-cycle': ['Money transfers running in opposite directions.', 'Two workers updating the same stock items in different order.'],
  'mvcc-visibility': ['Running a long report while customers keep ordering.', 'Tracing table growth to a forgotten open transaction.'],
  'heap-vs-clustered': ['Moving an application between PostgreSQL and MySQL.', 'Picking a primary key for a write-heavy InnoDB table.'],
  'row-layout': ['A wide table whose rows should be smaller.', 'Deciding where large JSON payloads belong — inline, out-of-line, or another table.'],
  'planner-stats': ['A query that regressed right after a bulk import.', 'Auditing estimated vs actual rows before touching indexes.'],
  'isolation-anomalies': ['Picking a default isolation level for a new service.', 'Writing the retry policy that must accompany it.'],
  'write-skew-ssi': ['An on-call rota, a review gate, any check-then-act invariant.', 'Choosing between SERIALIZABLE retries and explicit premise locks.'],
  'wal-recovery': ['Setting checkpoint_timeout from a recovery-time objective.', 'Explaining why synchronous_commit=off is a data-loss trade, not a corruption risk.'],
  'buffer-pool': ['A monthly report that slows the whole service while it runs.', 'Sizing shared_buffers or innodb_buffer_pool_size from the hot set.'],
};
