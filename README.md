# DB Internals — See the Data Move

A free, zero-login learning hub where every database concept is taught by watching the storage
engine, optimizer, or lock manager execute **step by step, deterministically, reproducibly**.
Pure-SVG animated diagrams (no canvas/WebGL), synced SQL/EXPLAIN panes, an Engine Lens across
PostgreSQL 17 / MySQL 8.4 InnoDB / SQLite, and strict verification gates in CI.

## Quickstart

```bash
npm install
npm run dev        # local dev server
npm run verify     # typecheck → lint → tests → build → bundle-size (all gates)
```

Deploy targets GitHub Pages — see [DEPLOY.md](./DEPLOY.md). Deep link any step:
`?lesson=btree-split&step=4` (root query) or `#/lesson/btree-split?step=4` (router).

## The five-beat arc

Every lesson follows **Problem → Technique → Insight → Case → Recap**, in order, enforced by
tests. Each step is a deterministic `SceneSpec` (pure data — no `Math.random`, no clocks), so a
given `(lessonId, stepIndex)` renders byte-identically everywhere; snapshots are committed and
diffed in CI.

## Verification gates (CI-enforced)

| Gate | Check | Where |
|---|---|---|
| V1 | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) | CI |
| V2 | `eslint . --max-warnings 0` | CI |
| V3 | Scene invariants I1–I6 (`tests/scene-invariants.test.ts`) | CI |
| V4 | ≥1 step per beat, in order; exemplars ≥10 steps (`tests/content-integrity.test.ts`) | CI |
| V5 | axe-core: no critical/serious violations on player/lesson/palette (`tests/a11y.test.tsx`) | CI |
| V6 | Byte-identical SceneSpec snapshots per (lesson, step) (`tests/scene-snapshots.test.ts`) | CI |
| V7 | ≥2 sources incl. official docs; every engine note grounded (`tests/source-grounding.test.ts`) | CI |
| V8 | Initial JS ≤ 250 KB gz; route/data chunks ≤ 60 KB gz (`scripts/check-bundle-size.mjs`) | CI |
| V9 | `vite build` | CI |
| V10 | Reduced motion collapses to 0 ms (`tests/reduced-motion.test.tsx` + CSS media query) | CI |

Run everything locally: `npm run verify`.

## Shipped catalog

| Lesson | Beats | Steps | Track |
|---|---|---|---|
| **B+Tree Leaf Page Split** (exemplar) | 5 | 11 | Query Mechanics |
| **Hash Join Spill: work_mem Exhaustion** (exemplar) | 5 | 10 | Query Mechanics |
| **Two-Transaction Deadlock Cycle** (exemplar) | 5 | 10 | Concurrency & Reliability |
| **Write-Ahead Log: Commit, Crash, Recovery** (exemplar) | 5 | 12 | Concurrency & Reliability |
| **Write Skew & Serializable Snapshot Isolation** (exemplar) | 5 | 10 | Concurrency & Reliability |
| The Anomaly Ladder: Levels and Defaults | 5 | 7 | Concurrency & Reliability |
| The Buffer Pool: Why One Scan Makes Everything Slow | 5 | 6 | Concurrency & Reliability |
| Planner Statistics: Where Estimates Come From | 5 | 6 | Query Mechanics |
| Row Layout: Headers, Padding & TOAST | 5 | 6 | Schema Design |
| Index-Only Scan & the Visibility Map | 5 | 6 | Query Mechanics |
| MVCC Snapshot Visibility (xmin/xmax) (compact) | 5 | 5 | Concurrency & Reliability |
| Heap vs Clustered Storage (compact) | 5 | 5 | Schema Design |

Player: play/pause/step/restart, 0.5x·1x·2x speed, beat-marked scrubber, keyboard shortcuts
(`Space`, `←/→`, `R`, `Esc`), `aria-live` step narration, pan/zoom with reset, monospace
telemetry strip with per-step deltas, Engine Lens with explicit "no material divergence"
placeholders, synced SQL/EXPLAIN highlighting, checkpoint quiz, versioned `localStorage`
progress with quota eviction and in-memory degradation, and full deep-link support.

## Content Enrichment Log

**[Attached Foundation]** — No curriculum outline file was attached to the brief (the
`[PASTE CURRICULUM OUTLINES HERE]` placeholder in the master prompt was empty), so no
attached-foundation content could be separated out. The shipped lessons were authored against
the master prompt's own exemplar table (§0.1) and the primary sources in
`src/data/sources.ts`.

**[Researched Expansion]** — content added beyond the exemplar table, each grounded in the
cited sources (access dates: 2026-12-29):

- B+Tree: per-level doubly-linked page lists, default deduplication, fillfactor 90 storage
  parameter (PostgreSQL 17, Ch. 64 + CREATE INDEX); InnoDB mini-transaction atomicity and
  clustered-index right-most pressure (MySQL 8.4, InnoDB Index Types); median/separator theory
  and Lehman–Yao high keys (Graefe, *Modern B-Tree Techniques*).
- Hash join: hybrid batching mechanics and skew "virtual batches" (CMU 15-445); `work_mem`
  being per-operation-per-connection (PG runtime config); MySQL hash join capped by
  `join_buffer_size` and spilling to on-disk files (MySQL 8.4 §10.2.1.4); SQLite's
  nested-loop-only planner with automatic indexes (SQLite Query Planner).
- Deadlocks: PG victim selection documented as *not predictable* (PG 17 §13.3.4),
  `deadlock_timeout` default 1s (server config), SQLSTATE 40P01 / 40001 (Appendix A);
  InnoDB victim heuristics + ER_LOCK_DEADLOCK 1213 + retry guidance (InnoDB Deadlocks);
  next-key/gap lock footprints (InnoDB Locking); SQLite single-writer `SQLITE_BUSY` model
  (Isolation In SQLite); retry-policy pattern grounded in Berenson et al. (SIGMOD 1995).
- Engine Lens matrix (storage/MVCC/index/concurrency/recovery/index-only rows) rendered on the
  home page from `src/data/engineMatrix.ts`.
- Compact lessons: visibility-map/heap-fetch behavior (PG 17 §11.9 + Routine Vacuuming),
  undo-log read views and purge lag (InnoDB Undo Logs), WITHOUT ROWID clustering (SQLite).

**[Researched Expansion, Round 2 — 2026-12-30]** — six new lessons grounded in freshly consulted
official documentation (access dates: 2026-12-30), all URLs verified live:

- **wal-recovery** (exemplar, 12 steps): WAL discipline, LSNs, commit-record flush
  (synchronous_commit defaults per engine), full page images vs torn pages
  (PG 17 §28.1 + runtime-config-wal; InnoDB doublewrite; SQLite rollback-journal fsync sequence
  and hot-journal recovery from *Atomic Commit*), checkpoint mechanics and defaults
  (§28.5: 5min/1GB/0.9; redo-log checkpoint LSN; wal_autocheckpoint), ARIES-shaped
  analysis→redo→undo (Mohan et al. 1992), redo-log capacity default 100MB
  (MySQL 8.4 Redo Log).
- **write-skew-ssi** (exemplar, 10 steps): write skew under snapshot isolation
  (Berenson et al. 1995), SSI via SIREAD predicate locks and rw-antidependency cycles,
  40001 retry discipline, lock coarsening and max_pred_locks_* (PG 17 §13.2 *Transaction
  Isolation*), Cahill/Röhm/Fekete 2008, MySQL SERIALIZABLE converting plain SELECTs to
  FOR SHARE, SQLite SQLITE_BUSY_SNAPSHOT stale-snapshot refusal.
- **isolation-anomalies** (compact, 7 steps): lost update, non-repeatable read, phantom,
  write skew mapped to levels and per-engine defaults (PG Read Committed, MySQL Repeatable
  Read, SQLite serializable single-writer).
- **buffer-pool** (compact, 6 steps): shared_buffers + clock sweep, pg_buffercache and
  BUFFERS telemetry (PG 17), InnoDB midpoint-insertion LRU with old-sublist 3/8 and
  innodb_old_blocks_time 1000ms (MySQL 8.4 Buffer Pool), ring buffers for bulk work
  (vacuum_buffer_usage_limit 256kB), SQLite per-connection cache_size default ≈2MB
  (PRAGMA doc).
- **planner-stats** (compact, 6 steps): 300 × statistics_target sampling, MCV/histogram/
  correlation summaries, independence assumption vs extended statistics (dependencies/
  ndistinct/mcv), autovacuum 10% analyze trigger (PG 17 Ch. 14), InnoDB persistent stats
  (auto-recalc 10%, 20 sample pages, mysql.innodb_*_stats), SQLite ANALYZE → sqlite_stat1.
- **row-layout** (compact, 6 steps): 23-byte tuple headers, alignment padding and column
  ordering (pg_column_size), TOAST threshold ~2kB with ~2000B chunks and 18-byte pointers
  (PG 17 *TOAST*), InnoDB DYNAMIC vs COMPACT row formats (20-byte pointer vs 768-byte prefix),
  SQLite byte-packed record format with no alignment.
- Enrichment across the platform: engine matrix gains 6 new rows (default isolation, WAL,
  torn-page protection, buffer eviction, planner statistics, row layout); 2 new simulations
  (SSI retry loop; crash-between-commit-and-ack recovery drill); 4 new playbook problems and
  11 glossary entries; 7 new reference deep-dives; 6 new study-kit quiz items; `lessonUses`
  notes for all six lessons.

## How to add a lesson

1. **Draft the 5 beats** as prose (Problem → Technique → Insight → Case → Recap); each beat
   becomes ≥1 `DiagramStep`.
2. **Build scenes** in `src/data/scenes/<lesson>.ts` as explicit literals using the helpers in
   `src/data/scenes/kit.ts` (`node`, `edge`, `token`, `cell`, `callout`, `patched`). Keep node
   ids stable across steps (I6); declare `removedNodes` for structural removals. No
   `Math.random`/clock APIs (I7 — a test scans the sources).
3. **Write the lesson** in `src/data/tracks/<lesson>.ts`: snippets with exact line arrays,
   `codeRef` per step (0-based `highlightLines`), non-negative `MetricDelta`s, `engineNotes`
   with `sourceId`s pointing into your `sources` list, and a checkpoint question.
4. **Register it**: add the lesson to a chapter in the track file, and add a matching entry to
   `CATALOG` in `src/data/catalog.ts` (a test asserts catalog ⇔ track consistency).
5. **Verify**: `npm run verify`, then commit the regenerated Vite/scene snapshots
   (`tests/__snapshots__/`) in the same PR.

## Dependency & license table

Runtime dependencies (all MIT unless noted):

| Package | Version | License | Justification |
|---|---|---|---|
| react / react-dom | ^19.3 | MIT | Core UI (allowlist) |
| react-router-dom | ^7.18 | MIT | HashRouter routing (allowlist) |
| shiki | ^4.8 | MIT | SQL/EXPLAIN highlighting, lazy core + JS engine (allowlist) |
| lucide-react | ^1.96 | ISC | Icons (allowlist) |
| clsx | ^2.1 | MIT | Class composition (allowlist) |
| tailwind-merge | ^3.7 | MIT | Class dedup (allowlist) |
| tailwindcss + @tailwindcss/vite | ^4.3 | MIT | Styling (allowlist, build-time) |

Dev dependencies: vite ^8, typescript ^5.9, vitest ^5, jsdom, @testing-library/react,
axe-core (MPL-2.0, dev-only), eslint ^10 + typescript-eslint + eslint-plugin-react-hooks,
@types/*. No runtime dependency outside the §2.2 allowlist.

## Deviations from the master spec (all deliberate, none silent)

1. **No attached curriculum**: the brief's `[PASTE CURRICULUM OUTLINES HERE]` placeholder was
   empty; all content is `[Researched Expansion]` (see log above). Screenshots/URL reference
   was likewise not provided; visual design follows §1.1 tokens exactly.
2. **Exemplar set vs. canonical six**: §6's three exemplars ship at full depth (11/10/10
   steps) and round 2 added two more (`wal-recovery` 12 steps, `write-skew-ssi` 10 steps).
   Of §0.1's canonical set, `index-only-scan` ships as a complete compact lesson (6 steps)
   and `mvcc-visibility` ships as a compact lesson (5 steps). Every shipped lesson is a valid
   5-beat arc with synced snippets, engine notes and ≥2 sources — no partial exemplars.
3. **shadcn/ui (Radix) and cmdk were not used**: hand-rolled accessible primitives (buttons,
   dialogs, listbox palette) keep the runtime dependency surface at exactly the allowlist
   minimum and the initial bundle ~97 KB gz — justified under §7.7 bundle discipline.
4. **Type-model additions required by the spec's own gates**: `SourceLink.engines` +
   `EngineNote.sourceId` (V7 grounding), `SceneSpec.removedNodes` (invariant I6 structural
   transitions), `Lesson.stub/keywords` (explicit stub marking + palette search).
5. **CI uses npm** (`npm ci` + `package-lock.json`) rather than the spec sketch's pnpm — the
   repo ships an npm lockfile; the workflow comments explain the one-line swap to pnpm.
6. **Scrubber beat markers** render as beat-colored segments under the range input rather than
   five discrete tick glyphs — same affordance (five visible beat groups), better proportioning
   for multi-step beats.
7. **Edge endpoints snap between steps** while nodes/tokens/cells glide: SVG line endpoints are
   attributes (not CSS-transitionable); everything keyed by stable ids animates via
   `transform`/`opacity` only, per the motion-token contract.
8. **Clerk auth ships disabled** (zero auth code in the bundle). `src/auth/optionalAuth.tsx`
   renders an anonymous-mode banner if enabled without the optional dependency; full
   enablement steps live in DEPLOY.md. 100% of learning content stays public either way.

## Roadmap

- ~~`wal-recovery` at exemplar depth~~ **shipped** (ARIES redo/undo phases — Mohan et al. 1992).
- ~~Full-depth expansion of `mvcc-visibility` (write skew / SSI)~~ **shipped** as
  `write-skew-ssi`; ~~Track 1 alignment padding~~ **shipped** as `row-layout`.
- Track 1 continuation: normalization in depth (1NF–BCNF), surrogate vs natural keys.
- Replication and failover (lag semantics, read-your-writes, split brain).
- Optional PWA offline caching (the offline banner is already wired).

## License

MIT — see [LICENSE](./LICENSE).
