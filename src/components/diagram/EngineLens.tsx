import { ENGINE_LABELS } from '../../data/engineMatrix';
import type { EngineNote, LensFilter } from '../../data/types';
import { useProgress, progressActions } from '../../hooks/useProgress';
import { sourceById } from '../../data/sources';
import { cn } from '../../lib/utils';

const FILTERS: LensFilter[] = ['all', 'postgres', 'mysql-innodb', 'sqlite'];

/**
 * Engine Lens: filters the active step's engine notes. When the active lens
 * has no note for this step, an explicit placeholder renders (never hidden).
 */
export function EngineLens({ notes }: { notes: EngineNote[] | undefined }) {
  const progress = useProgress();
  const lens = progress.engineLens;
  const visible = lens === 'all' ? (notes ?? []) : (notes ?? []).filter((n) => n.engine === lens);

  return (
    <section aria-label="Engine Lens" className="rounded-xl border border-line bg-surface p-4">
      <div role="group" aria-label="Filter engine notes by database engine" className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={lens === f}
            onClick={() => progressActions.setLens(f)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              lens === f ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink',
            )}
          >
            {ENGINE_LABELS[f]}
          </button>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {visible.length === 0 ? (
          <p className="text-sm text-muted">
            {lens === 'all'
              ? 'No engine divergence notes for this step.'
              : `No material divergence for this engine at this step.`}
          </p>
        ) : (
          visible.map((n, i) => {
            const src = n.sourceId ? sourceById(n.sourceId) : undefined;
            return (
              <div key={`${n.engine}-${i}`} className="rounded-lg border border-line bg-canvas p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">{ENGINE_LABELS[n.engine]}</span>
                  {src ? (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-accent hover:underline"
                    >
                      source ↗
                    </a>
                  ) : null}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-muted">{n.summary}</p>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
