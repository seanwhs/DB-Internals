import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * planner-stats scenes — where the row estimate comes from, how it goes
 * wrong (sampling, independence assumption, staleness), and the per-engine
 * statistics machinery. 6 deterministic steps.
 */

const VIEW: [number, number] = [960, 460];

function plannerNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'planner', kind: 'txn', label: 'Planner',
    sublabel,
    x: 40, y: 40, width: 200, height: 90,
    ...(state !== undefined ? { state } : {}),
  });
}

function statsNode(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'stats', kind: 'buffer', label: 'Statistics store',
    sublabel,
    x: 300, y: 40, width: 300, height: 150,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function tableNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'table', kind: 'page', label: 'orders · 1.2M rows',
    sublabel,
    x: 300, y: 230, width: 300, height: 100,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('k = 42', '120,000 rows')],
  });
}

function estNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'est', kind: 'row', label: 'Estimate',
    sublabel,
    x: 660, y: 40, width: 260, height: 90,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('rows', '1', 'conflict')],
  });
}

function actNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'act', kind: 'row', label: 'Actual',
    sublabel,
    x: 660, y: 160, width: 260, height: 90,
    ...(state !== undefined ? { state } : {}),
    cells: [cell('rows', '120,000', 'hit')],
  });
}

// ————— Step 1 (problem): estimate 1, actual 120,000 —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    plannerNode('picks nested loop on 1 row', 'conflict'),
    statsNode('no useful statistics', 'conflict'),
    tableNode('the truth the planner cannot see'),
    estNode('estimate: 1 row', 'conflict'),
    actNode('actual: 120,000 rows', 'hit'),
  ],
  edges: [
    edge({ id: 'e-plan', from: 'planner', to: 'est', kind: 'pointer', state: 'active', label: 'believes' }),
    edge({ id: 'e-real', from: 'table', to: 'act', kind: 'pointer', state: 'active', label: 'reality' }),
    edge({ id: 'e-empty', from: 'stats', to: 'planner', kind: 'pointer', state: 'dashed', label: 'no data' }),
  ],
  tokens: [token({ id: 'tok-q', label: '30s query', x: 170, y: 300, kind: 'query', state: 'blocked' })],
  callout: callout('A plan built on a wrong row count multiplies the error: one row estimated means one nested-loop pass planned — 120,000 executed.', 'error', 616, 300),
});

// ————— Step 2 (technique): ANALYZE samples and summarizes —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['planner', { state: 'active', sublabel: 'selectivities from stats' }],
    ['stats', { state: 'active', sublabel: 'PG: 300 × statistics_target sampled rows', cells: [
      cell('MCV list', 'top values + freqs', 'active'),
      cell('histogram', 'spread of the rest', 'active'),
      cell('correlation', 'physical order match', 'hit'),
    ] }],
    ['est', { state: 'hit', sublabel: 'estimate: 118k rows', cells: [cell('rows', '118k', 'hit')] }],
  ]),
  edges: [
    edge({ id: 'e-plan', from: 'planner', to: 'est', kind: 'pointer', state: 'active', label: 'believes' }),
    edge({ id: 'e-real', from: 'table', to: 'act', kind: 'pointer', state: 'active', label: 'reality' }),
    edge({ id: 'e-samp', from: 'table', to: 'stats', kind: 'pointer', state: 'active', label: 'random sample' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'ANALYZE', x: 170, y: 300, kind: 'flush', state: 'moving' })],
  callout: callout('ANALYZE samples ~30,000 rows (300 × default_statistics_target 100) and stores MCVs, histograms, correlation and n_distinct.', 'info', 616, 300),
});

// ————— Step 3 (technique): correlated columns fool independence —————
const s3 = scene({
  viewBox: VIEW,
  nodes: patched(s2.nodes, [
    ['planner', { state: 'conflict', sublabel: 'multiplies selectivities' }],
    ['stats', { state: 'active', sublabel: 'independence assumption', cells: [
      cell('city', 'sel 0.10'),
      cell('postcode', 'sel 0.02'),
      cell('combined', '0.002 — wrong', 'conflict'),
    ] }],
    ['est', { state: 'conflict', sublabel: 'estimate: 240 rows', cells: [cell('rows', '240', 'conflict')] }],
    ['act', { state: 'hit', sublabel: 'actual: 118k (city ⇄ postcode)', cells: [cell('rows', '118k', 'hit')] }],
  ]),
  edges: [
    edge({ id: 'e-plan', from: 'planner', to: 'est', kind: 'pointer', state: 'active', label: 'believes' }),
    edge({ id: 'e-ext', from: 'stats', to: 'planner', kind: 'pointer', state: 'active', label: 'CREATE STATISTICS' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'extended stats', x: 170, y: 300, kind: 'read', state: 'moving' })],
  callout: callout('Per-column stats are combined as if independent. Correlated filters need extended statistics (dependencies / ndistinct / mcv).', 'warn', 616, 300),
});

// ————— Step 4 (insight): statistics go stale —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['planner', { state: 'active', sublabel: 'keeps using old numbers' }],
    ['stats', { state: 'conflict', sublabel: 'sampled before the bulk load', cells: [
      cell('MCV list', 'pre-load values', 'conflict'),
      cell('n_rows', '1.2M → 8M', 'conflict'),
    ] }],
    ['table', { state: 'active', sublabel: 'bulk load just finished' }],
    ['est', { state: 'conflict', sublabel: 'wrong again', cells: [cell('rows', '900', 'conflict')] }],
  ]),
  edges: [
    edge({ id: 'e-stale', from: 'table', to: 'stats', kind: 'pointer', state: 'conflict', label: 'changed, not re-sampled' }),
    edge({ id: 'e-plan', from: 'planner', to: 'est', kind: 'pointer', state: 'active', label: 'believes' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'ANALYZE (manual)', x: 170, y: 300, kind: 'flush', state: 'blocked' })],
  callout: callout('Autovacuum re-analyzes around a 10% change threshold — bulk loads leap past it. Run ANALYZE after loads and big migrations.', 'info', 616, 300),
});

// ————— Step 5 (insight): each engine keeps its own statistics —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['planner', { state: 'hit', sublabel: 'same idea, three stores' }],
    ['stats', { state: 'hit', sublabel: 'mysql.innodb_*_stats · sqlite_stat1', cells: [
      cell('PG', 'pg_statistic'),
      cell('MySQL', '20 sample pages, auto at 10%', 'hit'),
      cell('SQLite', 'sqlite_stat1 rows', 'hit'),
    ] }],
    ['est', { state: 'hit', sublabel: 'estimates converge', cells: [cell('rows', '118k', 'hit')] }],
  ]),
  edges: [
    edge({ id: 'e-plan', from: 'planner', to: 'est', kind: 'pointer', state: 'active', label: 'believes' }),
    edge({ id: 'e-samp', from: 'table', to: 'stats', kind: 'pointer', state: 'active', label: 'sample or scan' }),
  ],
  tokens: [token({ id: 'tok-q', label: 'per-engine stores', x: 170, y: 300, kind: 'read', state: 'done' })],
  callout: callout('MySQL persists stats in mysql.innodb_table_stats with 10% auto-recalc; SQLite reads sqlite_stat1 written by ANALYZE.', 'info', 616, 300),
});

// ————— Step 6 (recap): decision rule —————
const s6 = scene({
  viewBox: VIEW,
  nodes: patched(s5.nodes, [
    ['planner', { state: 'hit', sublabel: 'trust, but verify' }],
    ['stats', { state: 'hit', sublabel: 'fresh + extended where needed' }],
    ['table', { state: 'hit', sublabel: 'ANALYZE after loads' }],
    ['est', { state: 'hit', sublabel: '≈ actual', cells: [cell('rows', '118k', 'hit')] }],
    ['act', { state: 'hit', sublabel: 'EXPLAIN ANALYZE to compare', cells: [cell('rows', '118k', 'hit')] }],
  ]),
  edges: [
    edge({ id: 'e-plan', from: 'planner', to: 'est', kind: 'pointer', state: 'active', label: 'believes' }),
    edge({ id: 'e-real', from: 'table', to: 'act', kind: 'pointer', state: 'active', label: 'reality' }),
  ],
  tokens: [],
  callout: callout('Rule: compare estimated vs actual rows first, ANALYZE after bulk change, add extended statistics for correlated columns.', 'ok', 616, 300),
});

export const plannerStatsScenes = [s1, s2, s3, s4, s5, s6] as const;
