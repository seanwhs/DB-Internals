import type { TrackId } from './types';

interface Task { task: string; answer: string }
export interface StudyKit {
  guide: [what: string, why: string, how: string, when: string];
  quiz: { q: string; options: string[]; correct: number; why: string }[];
  challenge: Task;
  lab: Task;
}

export const studyKits: Record<TrackId, StudyKit> = {
  'schema-design': {
    guide: [
      'Turning real-world rules into tables, keys and constraints (modeling and normalization).',
      'The database is the last guard of integrity. A bad model causes duplicate, contradictory data that code cannot reliably repair.',
      'List entities and relationships, pick keys, add NOT NULL, UNIQUE, FK and CHECK, then normalize to 3NF.',
      'Before the first table, and again when access patterns change. Denormalize only after measuring a slow read.',
    ],
    quiz: [
      { q: 'orders(id, customer_id, customer_email) breaks which form?', options: ['1NF', '2NF', '3NF'], correct: 2, why: 'customer_email depends on customer_id, a non-key column.' },
      { q: 'What does CHECK (price > 0) do with a NULL price?', options: ['Rejects it', 'Accepts it', 'Stores 0'], correct: 1, why: 'The check is unknown, not false. Add NOT NULL too.' },
      { q: 'Which models many-to-many?', options: ['A junction table', 'A comma-separated column', 'A FK on one side'], correct: 0, why: 'Each pair gets its own row with two foreign keys.' },
      { q: 'Best type for money?', options: ['float8', 'numeric', 'text'], correct: 1, why: 'numeric is exact for decimal values.' },
      { q: 'Are foreign key columns indexed automatically?', options: ['Yes', 'No'], correct: 1, why: 'Add the index yourself when joins or parent deletes need it.' },
      { q: 'Which column order minimizes padding in a PostgreSQL row?', options: ['8-byte fields first, then 4, 2, 1', 'Narrow fields first', 'Alphabetical'], correct: 0, why: 'Each field aligns to its natural boundary; wide-first leaves no interior gaps.' },
      { q: 'A 5000-byte text value in a PostgreSQL row…', options: ['is rejected', 'spans two heap pages', 'is compressed/chunked out-of-line behind an 18-byte pointer'], correct: 2, why: 'Rows never span pages; TOAST moves wide values to a shadow table in ~2000-byte chunks.' },
    ],
    challenge: { task: 'A clinic sheet has columns patient, phone, doctor, doctor_room, visit_time. Normalize it to 3NF.', answer: 'patients(id, name, phone); doctors(id, name, room); visits(id, patient_id FK, doctor_id FK, visit_time). This assumes a doctor keeps one room.' },
    lab: { task: 'In PostgreSQL, make a bookings table that can never hold two overlapping bookings for one room.', answer: 'CREATE EXTENSION btree_gist;\nCREATE TABLE bookings (\n  room_id int NOT NULL,\n  during tstzrange NOT NULL,\n  EXCLUDE USING gist (room_id WITH =, during WITH &&)\n);' },
  },
  'query-mechanics': {
    guide: [
      'How the planner and executor find, join and sort rows using pages and indexes.',
      'The same SQL can read ten pages or ten million. Knowing the plan lets you fix the cause.',
      'Run EXPLAIN (ANALYZE, BUFFERS), compare estimated with actual rows, then change the index or query. ANALYZE really executes the statement.',
      'When a query misses its latency budget. Design indexes from real access patterns, not from every column.',
    ],
    quiz: [
      { q: 'Best index for WHERE tenant_id = 7 AND created_at > x?', options: ['(created_at, tenant_id)', '(tenant_id, created_at)', 'GIN on both'], correct: 1, why: 'Equality first narrows to one contiguous range.' },
      { q: 'Estimated 10 rows, actual 100000. First thing to check?', options: ['Statistics', 'Disk size', 'Connection pool'], correct: 0, why: 'Stale or insufficient statistics mislead the planner.' },
      { q: 'When can a sequential scan win?', options: ['Most rows match', 'One row matches', 'Never'], correct: 0, why: 'Reading pages in order beats many random visits.' },
      { q: 'What does INCLUDE add?', options: ['Sort keys', 'Non-key payload columns', 'A constraint on payload'], correct: 1, why: 'They can help an index-only scan without changing key order.' },
      { q: 'EXPLAIN ANALYZE on a DELETE will', options: ['only estimate', 'really delete'], correct: 1, why: 'It executes the statement. Wrap it in a transaction and roll back.' },
      { q: 'What does CREATE STATISTICS (dependencies) capture?', options: ['Correlation between two columns', 'Row counts per partition', 'Index fragmentation'], correct: 0, why: 'Functional dependencies teach the planner that columns move together.' },
      { q: 'How many rows does ANALYZE sample at default_statistics_target = 100?', options: ['100', '3,000', '30,000'], correct: 2, why: '300 × statistics_target — enough for stable MCV lists and histograms.' },
    ],
    challenge: { task: 'Speed up: SELECT id, total FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 20;', answer: 'CREATE INDEX ON orders (customer_id, created_at DESC) INCLUDE (id, total);\nIt filters and returns rows already ordered. Index-only scans also depend on the visibility map.' },
    lab: { task: 'Load 1,000,000 rows with generate_series. Compare a filtered query before and after adding an index, using EXPLAIN (ANALYZE, BUFFERS).', answer: 'CREATE TABLE t AS SELECT g AS id, g % 10000 AS k FROM generate_series(1,1000000) g;\nANALYZE t;\nEXPLAIN (ANALYZE, BUFFERS) SELECT * FROM t WHERE k = 42;\nCREATE INDEX ON t (k);\n-- Run EXPLAIN again and compare buffers.' },
  },
  'concurrency-reliability': {
    guide: [
      'How transactions stay correct while many run at once, and how data survives crashes and change.',
      'Code that works for one user can oversell, double-charge or deadlock under load.',
      'Choose an isolation level, lock rows in a consistent order, keep transactions short and retry failures.',
      'Whenever a decision depends on data another transaction can change, and before every production migration.',
    ],
    quiz: [
      { q: 'Which level prevents write skew in PostgreSQL?', options: ['Read Committed', 'Repeatable Read', 'Serializable'], correct: 2, why: 'Repeatable Read is snapshot isolation, which permits write skew.' },
      { q: 'Safest way to rename a column with no downtime?', options: ['RENAME during peak', 'Expand and contract', 'Drop and re-add'], correct: 1, why: 'Old and new application versions both keep working.' },
      { q: 'What should follow a 40001 error?', options: ['Retry the statement only', 'Retry the whole transaction', 'Ignore it'], correct: 1, why: 'Earlier reads may no longer be valid.' },
      { q: 'What prevents most deadlocks?', options: ['Consistent lock order', 'Bigger server', 'Longer transactions'], correct: 0, why: 'It removes the cycle of waits.' },
      { q: 'Does a replica replace backups?', options: ['Yes', 'No'], correct: 1, why: 'A mistaken delete is replicated too.' },
      { q: 'What bounds crash-recovery replay time?', options: ['The oldest transaction', 'The last checkpoint\u2019s redo point', 'The size of the data directory'], correct: 1, why: 'Recovery replays WAL from the checkpoint redo point; everything before is already on disk.' },
      { q: 'Which InnoDB mechanism rebuilds a torn page?', options: ['The doublewrite buffer', 'The change buffer', 'The purge thread'], correct: 0, why: 'Flushed pages are staged in the doublewrite buffer first; recovery finds a good copy there.' },
    ],
    challenge: { task: 'Two on-call doctors each check that another is on call, then both go off. Prevent it.', answer: 'Run both transactions as SERIALIZABLE and retry the one that fails. Or lock all on-call rows with SELECT ... FOR UPDATE before deciding.' },
    lab: { task: 'With two psql sessions, create a deadlock, then fix it.', answer: 'CREATE TABLE a(id int PRIMARY KEY, n int);\nINSERT INTO a VALUES (1,0),(2,0);\nA: BEGIN; UPDATE a SET n=1 WHERE id=1;\nB: BEGIN; UPDATE a SET n=1 WHERE id=2;\nA: UPDATE a SET n=1 WHERE id=2;\nB: UPDATE a SET n=1 WHERE id=1;\nFix: both sessions update id 1 first, then id 2.' },
  },
};
