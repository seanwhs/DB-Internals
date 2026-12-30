import type { NodeState } from '../types';
import { callout, cell, edge, node, patched, scene, token } from './kit';

/**
 * buffer-pool scenes — why a big scan makes the whole engine slow: the page
 * cache, eviction policies per engine, and the defenses (ring buffers,
 * scan-resistant LRU, per-connection cache sizing). 6 deterministic steps.
 */

const VIEW: [number, number] = [960, 460];

function scanTxn(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'scan', kind: 'txn', label: 'Reporting query',
    sublabel,
    x: 40, y: 40, width: 220, height: 80,
    ...(state !== undefined ? { state } : {}),
  });
}

function appTxn(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'app', kind: 'txn', label: 'App traffic',
    sublabel,
    x: 40, y: 160, width: 220, height: 80,
    ...(state !== undefined ? { state } : {}),
  });
}

function poolNode(sublabel: string, state?: NodeState | undefined, cells?: ReturnType<typeof cell>[]) {
  return node({
    id: 'pool', kind: 'buffer', label: 'Shared buffer pool',
    sublabel,
    x: 330, y: 40, width: 300, height: 200,
    ...(state !== undefined ? { state } : {}),
    ...(cells !== undefined ? { cells } : {}),
  });
}

function diskNode(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'disk', kind: 'disk', label: 'Data files',
    sublabel,
    x: 700, y: 40, width: 220, height: 90,
    ...(state !== undefined ? { state } : {}),
  });
}

function hotPages(sublabel: string, state?: NodeState | undefined) {
  return node({
    id: 'hot', kind: 'page', label: 'Hot pages · idx_accounts',
    sublabel,
    x: 700, y: 160, width: 220, height: 80,
    ...(state !== undefined ? { state } : {}),
  });
}

// ————— Step 1 (problem): one big scan washes out the cache —————
const s1 = scene({
  viewBox: VIEW,
  nodes: [
    scanTxn('full scan · 40,000 pages', 'active'),
    appTxn('hot path · tiny lookups', 'active'),
    poolNode('evicting everything to fit the scan', 'conflict', [
      cell('idx_a', 'evicted', 'spill'),
      cell('idx_b', 'evicted', 'spill'),
      cell('scan p1…p40k', 'flooding', 'conflict'),
    ]),
    diskNode('read storm begins'),
    hotPages('now read from disk every time', 'conflict'),
  ],
  edges: [
    edge({ id: 'e-scan', from: 'scan', to: 'pool', kind: 'pointer', state: 'active', label: 'pins pages' }),
    edge({ id: 'e-app', from: 'app', to: 'pool', kind: 'pointer', state: 'conflict', label: 'misses' }),
    edge({ id: 'e-disk', from: 'pool', to: 'disk', kind: 'spill', state: 'active', label: 'random reads' }),
  ],
  tokens: [token({ id: 'tok-h', label: 'hit rate 30%', x: 500, y: 300, kind: 'read', state: 'blocked' })],
  callout: callout('One scan re-reads every page and evicts the hot set. App lookups that were memory hits become disk reads.', 'warn', 616, 260),
});

// ————— Step 2 (technique): PostgreSQL — shared buffers + clock sweep —————
const s2 = scene({
  viewBox: VIEW,
  nodes: patched(s1.nodes, [
    ['scan', { state: 'idle', sublabel: 'finished · damage done' }],
    ['app', { state: 'active', sublabel: 'reads via shared buffers' }],
    ['pool', { state: 'active', sublabel: 'shared_buffers (default 128MB)', cells: [
      cell('idx_a', 'cached · clock-sweep', 'hit'),
      cell('idx_b', 'cached', 'hit'),
      cell('usage count', 'pins ∖ decay'),
    ] }],
    ['disk', { state: 'idle', sublabel: 'hit = no I/O' }],
    ['hot', { state: 'hit', sublabel: 'EXPLAIN BUFFERS: shared hit' }],
  ]),
  edges: [
    edge({ id: 'e-app', from: 'app', to: 'pool', kind: 'pointer', state: 'active', label: 'hit' }),
    edge({ id: 'e-miss', from: 'pool', to: 'disk', kind: 'pointer', state: 'dashed', label: 'only on miss' }),
  ],
  tokens: [token({ id: 'tok-h', label: 'hit rate 99%', x: 500, y: 300, kind: 'read', state: 'done' })],
  callout: callout('PG keeps one shared cache (shared_buffers) evicted by a clock-sweep: usage counts decay, unpinned low pages go first. Inspect with pg_buffercache.', 'info', 616, 260),
});

// ————— Step 3 (technique): InnoDB — midpoint-insertion LRU —————
const s3 = scene({
  viewBox: VIEW,
  nodes: patched(s2.nodes, [
    ['scan', { state: 'active', sublabel: 'scan starts again', }],
    ['pool', { state: 'active', sublabel: 'young 5/8 · old 3/8', cells: [
      cell('young head', 'hot pages stay', 'hit'),
      cell('midpoint', 'scan enters here', 'conflict'),
      cell('old tail', 'evicted fast', 'spill'),
    ] }],
    ['hot', { state: 'hit', sublabel: 'innodb_old_blocks_time 1000ms protects' }],
  ]),
  edges: [
    edge({ id: 'e-scan', from: 'scan', to: 'pool', kind: 'pointer', state: 'active', label: 'midpoint entry' }),
    edge({ id: 'e-app', from: 'app', to: 'pool', kind: 'pointer', state: 'active', label: 'young hits' }),
  ],
  tokens: [token({ id: 'tok-h', label: 'scan-resistant', x: 500, y: 300, kind: 'read', state: 'moving' })],
  callout: callout('InnoDB inserts new pages at the LRU midpoint: scan pages land in the old sublist and age out unless reused within innodb_old_blocks_time.', 'info', 616, 260),
});

// ————— Step 4 (insight): ring buffers keep bulk work out of the cache —————
const s4 = scene({
  viewBox: VIEW,
  nodes: patched(s3.nodes, [
    ['scan', { state: 'active', sublabel: 'VACUUM / COPY path' }],
    ['pool', { state: 'hit', sublabel: 'hot set untouched', cells: [
      cell('idx_a', 'cached', 'hit'),
      cell('idx_b', 'cached', 'hit'),
      cell('ring', '256kB loop', 'active'),
    ] }],
    ['hot', { state: 'hit', sublabel: 'app latency unchanged' }],
  ]),
  edges: [
    edge({ id: 'e-ring', from: 'scan', to: 'pool', kind: 'pointer', state: 'active', label: 'ring buffer only' }),
    edge({ id: 'e-disk2', from: 'scan', to: 'disk', kind: 'spill', state: 'active', label: 'stream via ring' }),
    edge({ id: 'e-app', from: 'app', to: 'pool', kind: 'pointer', state: 'active', label: 'hit' }),
  ],
  tokens: [token({ id: 'tok-h', label: 'no eviction storm', x: 500, y: 300, kind: 'flush', state: 'done' })],
  callout: callout('PG bulk operations loop through a small ring buffer (vacuum_buffer_usage_limit, default 256kB) so VACUUM and COPY cannot wash the cache.', 'ok', 616, 260),
});

// ————— Step 5 (case): SQLite — one cache per connection —————
const s5 = scene({
  viewBox: VIEW,
  nodes: patched(s4.nodes, [
    ['scan', { state: 'active', sublabel: 'report on connection #7' }],
    ['app', { state: 'active', sublabel: 'app uses its own connections' }],
    ['pool', { state: 'conflict', sublabel: 'cache_size −2000 ≈ 2MB each', cells: [
      cell('conn #7', 'own 2MB cache · full', 'conflict'),
      cell('conn #2', 'own cache · fine', 'hit'),
    ] }],
    ['hot', { state: 'hit', sublabel: 'raise cache_size per connection' }],
  ]),
  edges: [
    edge({ id: 'e-scan', from: 'scan', to: 'pool', kind: 'pointer', state: 'active', label: 'fills its cache' }),
    edge({ id: 'e-app', from: 'app', to: 'pool', kind: 'pointer', state: 'active', label: 'own cache' }),
    edge({ id: 'e-disk', from: 'pool', to: 'disk', kind: 'spill', state: 'dashed', label: 'miss → file read' }),
  ],
  tokens: [token({ id: 'tok-h', label: 'PRAGMA cache_size', x: 500, y: 300, kind: 'read', state: 'moving' })],
  callout: callout('SQLite caches are per connection and tiny by default (−2000 ≈ 2MB). Size cache_size deliberately and remember N connections = N caches.', 'error', 616, 260),
});

// ————— Step 6 (recap): decision rule —————
const s6 = scene({
  viewBox: VIEW,
  nodes: patched(s5.nodes, [
    ['scan', { state: 'hit', sublabel: 'isolated from the hot set' }],
    ['app', { state: 'hit', sublabel: 'latency stable' }],
    ['pool', { state: 'hit', sublabel: 'sized · monitored · protected', cells: [
      cell('size', 'hot set fits'),
      cell('guard', 'scan-resistant'),
      cell('probe', 'BUFFERS / STATUS'),
    ] }],
    ['disk', { state: 'idle', sublabel: 'reads only on miss' }],
    ['hot', { state: 'hit', sublabel: 'hit ratio near 100%' }],
  ]),
  edges: [
    edge({ id: 'e-app', from: 'app', to: 'pool', kind: 'pointer', state: 'active', label: 'hit' }),
    edge({ id: 'e-miss', from: 'pool', to: 'disk', kind: 'pointer', state: 'dashed', label: 'miss only' }),
  ],
  tokens: [],
  callout: callout('Rule: size the cache for the hot set, pick scan-resistant eviction, separate bulk work, and read hit ratios before blaming the disk.', 'ok', 616, 260),
});

export const bufferPoolScenes = [s1, s2, s3, s4, s5, s6] as const;
