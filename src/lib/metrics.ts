import { METRIC_ORDER } from '../data/types';
import type { DiagramStep, MetricDelta } from '../data/types';

const formatter = new Intl.NumberFormat('en-US');

export interface MetricSnapshot {
  values: Record<keyof MetricDelta, number>;
  deltas: Partial<Record<keyof MetricDelta, number>>;
}

/** Cumulative telemetry through `throughIndex`, plus the current step's deltas. */
export function accumulateMetrics(steps: readonly DiagramStep[], throughIndex: number): MetricSnapshot {
  const values: Record<keyof MetricDelta, number> = {
    ioReads: 0,
    pageSplits: 0,
    rowsScanned: 0,
    lockWaits: 0,
    walBytes: 0,
    tempSpillMb: 0,
  };
  const last = Math.min(throughIndex, steps.length - 1);
  for (let i = 0; i <= last; i += 1) {
    const m = steps[i]?.metrics;
    if (!m) continue;
    for (const key of METRIC_ORDER) {
      const v = m[key];
      if (v !== undefined) values[key] += v;
    }
  }
  const deltas: Partial<Record<keyof MetricDelta, number>> = {};
  const m = steps[last]?.metrics;
  if (m) {
    for (const key of METRIC_ORDER) {
      const v = m[key];
      if (v !== undefined) deltas[key] = v;
    }
  }
  return { values, deltas };
}

export function formatNumber(n: number): string {
  return formatter.format(n);
}
