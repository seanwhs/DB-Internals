#!/usr/bin/env node
/**
 * Gate V8 — bundle budgets (§2.1), enforced post-build:
 *   - Initial JS (entry chunk + its static import closure), gzipped: <= 250 KB
 *   - Any route/data chunk (src/pages/**, src/data/**), gzipped:  <= 60 KB
 * Vendor chunks reached only via dynamic import (e.g. shiki) are not
 * "lesson chunks" and are exempt from the per-lesson budget; the total
 * initial JS they add is still 0 because they are lazy-loaded.
 */
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const dist = 'dist';
const manifestPath = path.join(dist, '.vite', 'manifest.json');
const INITIAL_BUDGET = 250 * 1024;
const CHUNK_BUDGET = 60 * 1024;

function gzipSize(file) {
  return gzipSync(readFileSync(file)).length;
}

function kb(n) {
  return `${(n / 1024).toFixed(1)} KB`;
}

if (!existsSync(manifestPath)) {
  console.error(`✗ ${manifestPath} missing — run "vite build" first (build.manifest is on).`);
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const entries = Object.entries(manifest);
const entryKey = entries.find(([, c]) => c.isEntry)?.[0];
if (!entryKey) {
  console.error('✗ no entry chunk found in manifest');
  process.exit(1);
}

// Initial JS = entry chunk + transitive *static* imports (JS only).
const staticKeys = new Set();
(function collect(key) {
  if (staticKeys.has(key)) return;
  staticKeys.add(key);
  for (const imp of manifest[key].imports ?? []) collect(imp);
})(entryKey);

let initialBytes = 0;
const initialFiles = [];
for (const key of staticKeys) {
  const file = manifest[key].file;
  if (!file.endsWith('.js')) continue;
  initialFiles.push(file);
  initialBytes += gzipSize(path.join(dist, file));
}

// Per-lesson chunks: dynamic entries originating from pages or data modules.
const lessonChunks = entries.filter(
  ([, c]) => c.isDynamicEntry && /^src\/(pages|data)\//.test(c.src ?? ''),
);

const violations = [];

console.log('── Initial JS (entry + static closure) ──');
for (const f of initialFiles) {
  console.log(`  ${f}  ${kb(gzipSize(path.join(dist, f)))}`);
}
console.log(`  TOTAL: ${kb(initialBytes)} / budget ${kb(INITIAL_BUDGET)}`);
if (initialBytes > INITIAL_BUDGET) {
  violations.push(`initial JS ${kb(initialBytes)} exceeds ${kb(INITIAL_BUDGET)}`);
}

console.log('── Route/data chunks (per-lesson budget) ──');
for (const [key, c] of lessonChunks) {
  const file = c.file;
  if (!file.endsWith('.js')) continue;
  const size = gzipSize(path.join(dist, file));
  console.log(`  ${file} (${c.src ?? key})  ${kb(size)} / budget ${kb(CHUNK_BUDGET)}`);
  if (size > CHUNK_BUDGET) {
    violations.push(`chunk ${file} (${c.src ?? key}) ${kb(size)} exceeds ${kb(CHUNK_BUDGET)}`);
  }
}

if (violations.length > 0) {
  console.error('\n✗ Bundle budget violations:');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log('\n✓ Bundle budgets met.');
