/**
 * Deep-link helpers: `?lesson=<id>&step=<n>` (root-level, §0.5) and
 * `#/lesson/<id>?step=<n>` (router-level). URL wins over localStorage on
 * load; invalid steps clamp to the final step with a toast (§10).
 */
export interface ParsedStep {
  /** Raw value from the URL, or null when absent. */
  raw: number | null;
  /** Clamped, valid index (only meaningful when raw !== null). */
  value: number;
  /** True when the URL pointed beyond the lesson (needs the §10 toast). */
  outOfRange: boolean;
}

/**
 * The step may live in the root query (`?step=2`) or inside the HashRouter
 * hash (`#/lesson/x?step=2`). Combine both; the hash (router) value wins.
 */
export function readStepSearch(): string {
  if (typeof window === 'undefined') return '';
  const root = window.location.search.replace(/^\?/, '');
  const hash = window.location.hash;
  const qIndex = hash.indexOf('?');
  const inner = qIndex >= 0 ? hash.slice(qIndex + 1) : '';
  return inner ? `${root}${root ? '&' : ''}${inner}` : root;
}

export function parseStepParam(search: string, totalSteps: number): ParsedStep {
  const raw = new URLSearchParams(search).get('step');
  if (raw === null) return { raw: null, value: 0, outOfRange: false };
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) return { raw: null, value: 0, outOfRange: false };
  if (totalSteps <= 0) return { raw: n, value: 0, outOfRange: n > 0 };
  const value = Math.min(totalSteps - 1, Math.max(0, n));
  return { raw: n, value, outOfRange: n > totalSteps - 1 || n < 0 };
}
