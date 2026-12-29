import { useMemo } from 'react';
import { METRIC_LABELS, METRIC_ORDER } from '../../data/types';
import type { DiagramStep, MetricDelta } from '../../data/types';
import { accumulateMetrics, formatNumber } from '../../lib/metrics';

/**
 * Monospace live metrics: cumulative values through the active step with
 * per-step deltas — `I/O Reads 12 (+4) · WAL Bytes 8,192 (+2,048) …`
 */
export function TelemetryStrip({
  steps,
  index,
}: {
  steps: readonly DiagramStep[];
  index: number;
}) {
  const { values, deltas } = useMemo(() => accumulateMetrics(steps, index), [steps, index]);
  return (
    <div
      className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs"
      aria-label="Simulation telemetry"
    >
      {METRIC_ORDER.map((key) => {
        const meta = METRIC_LABELS[key as keyof MetricDelta];
        const delta = deltas[key];
        return (
          <span key={key} className="text-muted">
            {meta.label}{' '}
            <span className="text-ink">
              {formatNumber(values[key])}
              {meta.suffix ? ` ${meta.suffix}` : ''}
            </span>
            {delta !== undefined && delta !== 0 ? (
              <span className="text-good">
                {' '}({delta >= 0 ? '+' : ''}
                {formatNumber(delta)})
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}
