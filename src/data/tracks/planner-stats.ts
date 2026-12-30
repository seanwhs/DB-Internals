import type { Lesson } from '../types';
import { SOURCES } from '../sources';
import { plannerStatsScenes } from '../scenes/plannerStats';

/**
 * Lesson: planner-stats — where row estimates come from, how sampling and
 * the independence assumption fail, and what each engine stores
 * (compact lesson, 5-beat arc, 6 steps).
 */
export const plannerStats: Lesson = {
  id: 'planner-stats',
  title: 'Planner Statistics: Where Estimates Come From',
  minutes: 7,
  difficulty: 'intermediate',
  prereqs: ['join-spill'],
  keywords: ['statistics', 'analyze', 'estimate', 'cardinality', 'mcv', 'histogram', 'extended statistics', 'selectivity', 'autovacuum', 'postgres', 'mysql', 'sqlite'],
  snippets: {
    query: {
      lang: 'sql',
      title: 'The query with a 6-orders-of-magnitude lie',
      code: [
        '-- Planner believes: 1 row. Reality: 120,000.',
        'SELECT * FROM orders o JOIN customers c ON c.id = o.customer_id',
        'WHERE o.status = $1;',
        '-- A nested loop planned for one row runs 120,000 times.',
      ].join('\n'),
    },
    diagnose: {
      lang: 'sql',
      title: 'Diagnose and refresh',
      code: [
        'EXPLAIN (ANALYZE, BUFFERS) SELECT …;  -- estimate vs actual rows',
        'ANALYZE orders;                        -- resample now',
        '',
        '-- Correlated columns deserve joint statistics:',
        'CREATE STATISTICS addr_stats (dependencies, ndistinct)',
        '  ON city, postcode FROM addresses;',
        'ANALYZE addresses;',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'ps-01',
      beat: 'problem',
      label: 'Estimate 1, actual 120,000',
      description:
        'The planner chose a nested loop sized for one row because it believes status = $1 matches one order. Six orders of magnitude later, the query is a sitting duck: every wrong estimate cascades into wrong join order, wrong memory grants, wrong everything downstream.',
      codeRef: { snippetId: 'query', highlightLines: [1, 3] },
      metrics: { rowsScanned: 1200000, ioReads: 4200 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG plans from sampled statistics, never from the data itself — a stale or empty stats store produces confident nonsense.', sourceId: 'pg-docs-planner-stats' },
        { engine: 'mysql-innodb', summary: 'InnoDB likewise plans from stored statistics; without them it guesses cardinality from dives into the index.', sourceId: 'mysql-docs-stats' },
        { engine: 'sqlite', summary: 'Without sqlite_stat1 rows the SQLite planner uses fixed guesses; ANALYZE is what gives it real numbers.', sourceId: 'sqlite-analyze' },
      ],
      scene: plannerStatsScenes[0],
    },
    {
      id: 'ps-02',
      beat: 'technique',
      label: 'ANALYZE samples and summarizes',
      description:
        'ANALYZE reads a random sample — 300 × statistics_target rows (30,000 at the default 100) — and stores per-column summaries: most-common values with frequencies, histogram bounds for the tail, correlation with physical order, and distinct-count estimates.',
      codeRef: { snippetId: 'diagnose', highlightLines: [1] },
      metrics: { ioReads: 30000, rowsScanned: 30000 },
      engineNotes: [
        { engine: 'postgres', summary: 'PG samples 300 × default_statistics_target rows per column, building MCV lists and histograms in pg_statistic.', sourceId: 'pg-docs-planner-stats' },
        { engine: 'mysql-innodb', summary: 'InnoDB samples random pages per index — innodb_stats_persistent_sample_pages, default 20 — instead of row sampling.', sourceId: 'mysql-docs-stats' },
        { engine: 'sqlite', summary: 'SQLite\u2019s ANALYZE writes sqlite_stat1: table, index, and average fan-out per distinct key.', sourceId: 'sqlite-analyze' },
      ],
      scene: plannerStatsScenes[1],
    },
    {
      id: 'ps-03',
      beat: 'technique',
      label: 'Correlated columns defeat independence',
      description:
        'For combined predicates the planner multiplies selectivities — city 10% × postcode 2% = 0.2%. But postcodes belong to cities, so the real answer is 10%. Extended statistics (dependencies, ndistinct, mcv kinds) teach the planner the joint distribution.',
      codeRef: { snippetId: 'diagnose', highlightLines: [3, 4, 5, 6] },
      metrics: { rowsScanned: 30000 },
      engineNotes: [
        { engine: 'postgres', summary: 'CREATE STATISTICS with dependencies/ndistinct/mcv captures inter-column relationships that per-column stats miss.', sourceId: 'pg-docs-planner-stats' },
        { engine: 'mysql-innodb', summary: 'InnoDB\u2019s n_diff_pfxNN stats count distinct prefixes per index — a partial joint signal, not a full fix.', sourceId: 'mysql-docs-stats' },
        { engine: 'sqlite', summary: 'sqlite_stat4 (when compiled in) records sample-based joint distributions; sqlite_stat1 stays the workhorse.', sourceId: 'sqlite-analyze' },
      ],
      scene: plannerStatsScenes[2],
    },
    {
      id: 'ps-04',
      beat: 'insight',
      label: 'Statistics go stale exactly when data jumps',
      description:
        'Autovacuum re-analyzes around a 10% change threshold — so a bulk load that doubles the table sails past it, and the planner keeps planning against the old world. Stats are samples, not scans: they are cheap, approximate, and only as fresh as the last run.',
      codeRef: { snippetId: 'diagnose', highlightLines: [0, 1] },
      metrics: { rowsScanned: 30000, ioReads: 30000 },
      engineNotes: [
        { engine: 'postgres', summary: 'Autovacuum triggers ANALYZE at autovacuum_analyze_scale_factor (default 10% of rows changed); bulk loads need a manual ANALYZE.', sourceId: 'pg-docs-planner-stats' },
        { engine: 'mysql-innodb', summary: 'InnoDB auto-recalculates statistics when more than 10% of rows change (innodb_stats_auto_recalc), asynchronously.', sourceId: 'mysql-docs-stats' },
        { engine: 'sqlite', summary: 'SQLite never re-analyzes on its own — run ANALYZE after schema or bulk-data changes.', sourceId: 'sqlite-analyze' },
      ],
      scene: plannerStatsScenes[3],
    },
    {
      id: 'ps-05',
      beat: 'case',
      label: 'Same idea, three different stores — three different surprises',
      description:
        'The cross-engine case that bites: you run ANALYZE on PostgreSQL, assume your MySQL runbook is automatic — but recalc happens asynchronously at 10% change — and SQLite never refreshes at all unless someone scheduled it. Identical-looking SQL, three staleness stories: PG transient in pg_statistic, MySQL persisted in mysql.innodb_*_stats, SQLite in a sqlite_stat1 table only ANALYZE fills.',
      codeRef: { snippetId: 'diagnose', highlightLines: [1] },
      metrics: { ioReads: 20 },
      engineNotes: [
        { engine: 'postgres', summary: 'pg_statistic is populated by ANALYZE and autovacuum; planner reads it, never the table data.', sourceId: 'pg-docs-planner-stats' },
        { engine: 'mysql-innodb', summary: 'Persistent stats live in mysql.innodb_table_stats and mysql.innodb_index_stats, improving plan stability across restarts.', sourceId: 'mysql-docs-stats' },
        { engine: 'sqlite', summary: 'sqlite_stat1/4 are ordinary tables the planner consults; delete them and the planner falls back to guesses.', sourceId: 'sqlite-analyze' },
      ],
      scene: plannerStatsScenes[4],
    },
    {
      id: 'ps-06',
      beat: 'recap',
      label: 'Decision rule: compare, refresh, extend',
      description:
        'Start every "suddenly slow" investigation by comparing estimated and actual rows in EXPLAIN ANALYZE. Refresh statistics after bulk loads and migrations. Add extended statistics where columns move together. The plan is only as good as the numbers underneath it.',
      codeRef: { snippetId: 'diagnose', highlightLines: [0, 1] },
      engineNotes: [
        { engine: 'postgres', summary: 'Estimate-vs-actual drift is the first signal; ANALYZE is the cheapest fix; extended statistics are the durable one.', sourceId: 'pg-docs-planner-stats' },
        { engine: 'mysql-innodb', summary: 'Run ANALYZE TABLE for synchronous refresh; raise innodb_stats_persistent_sample_pages for stubborn estimates.', sourceId: 'mysql-docs-stats' },
        { engine: 'sqlite', summary: 'Keep ANALYZE in the deployment routine for SQLite apps — nothing else refreshes the planner\u2019s view.', sourceId: 'sqlite-analyze' },
      ],
      scene: plannerStatsScenes[5],
    },
  ],
  sources: [
    SOURCES['pg-docs-planner-stats'],
    SOURCES['pg-docs-explain'],
    SOURCES['mysql-docs-stats'],
    SOURCES['sqlite-analyze'],
    SOURCES['sqlite-planner'],
    SOURCES['cmu-445'],
  ],
  checkpointQuestion: {
    prompt: 'After a bulk load that triples a table, estimates are wildly wrong and plans regress. What is the first move?',
    options: [
      'Raise work_mem so the plan has more memory',
      'Run ANALYZE (the statistics predate the load — autovacuum\u2019s 10% trigger was passed in one jump)',
      'Rebuild all indexes',
      'Restart the server to clear cached plans',
    ],
    correctIndex: 1,
    explanation:
      'Planners plan from stored samples. A bulk load invalidates them instantly; autovacuum\u2019s threshold-based trigger may lag or miss. A manual ANALYZE refreshes the sample and usually restores the plan.',
  },
};
