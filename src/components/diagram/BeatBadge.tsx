import { BEAT_META, BEAT_ORDER } from '../../data/types';
import type { Beat, Callout } from '../../data/types';
import { cn } from '../../lib/utils';

const TONE_ACTIVE: Record<Callout['tone'], string> = {
  info: 'border-accent bg-accent/15 text-accent',
  warn: 'border-warn bg-warn/15 text-warn',
  error: 'border-danger bg-danger/15 text-danger',
  ok: 'border-good bg-good/15 text-good',
};

const TONE_PAST: Record<Callout['tone'], string> = {
  info: 'border-accent/40 text-accent/80',
  warn: 'border-warn/40 text-warn/80',
  error: 'border-danger/40 text-danger/80',
  ok: 'border-good/40 text-good/80',
};

/** Five-beat arc indicator: Problem → Technique → Insight → Case → Recap. */
export function BeatBadge({ beat, compact = false }: { beat: Beat; compact?: boolean }) {
  const currentIdx = BEAT_ORDER.indexOf(beat);
  return (
    <ol className={cn('flex flex-wrap items-center gap-1')} aria-label="Five-beat lesson arc">
      {BEAT_ORDER.map((b, i) => {
        const meta = BEAT_META[b];
        const isCurrent = i === currentIdx;
        const isPast = i < currentIdx;
        return (
          <li key={b} aria-current={isCurrent ? 'step' : undefined}>
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
                isCurrent ? TONE_ACTIVE[meta.tone] : isPast ? TONE_PAST[meta.tone] : 'border-line text-muted',
              )}
            >
              {meta.label}
              {compact ? null : isPast ? ' ✓' : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
