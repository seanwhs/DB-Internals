import { useEffect, useMemo } from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { BEAT_META } from '../../data/types';
import type { Beat, DiagramStep, Lesson } from '../../data/types';
import type { PlaybackSpeed } from '../../hooks/useStepPlayer';
import { cn } from '../../lib/utils';
import { BeatBadge } from './BeatBadge';
import { EngineLens } from './EngineLens';
import { SceneRenderer } from './SceneRenderer';
import { TelemetryStrip } from './TelemetryStrip';

const SPEEDS: PlaybackSpeed[] = [0.5, 1, 2];

export const BEAT_COLOR: Record<Beat, string> = {
  problem: 'var(--c-warn)',
  technique: 'var(--c-accent)',
  insight: 'var(--c-good)',
  case: 'var(--c-danger)',
  recap: 'var(--c-good)',
};

export interface DiagramPlayerProps {
  lesson: Lesson;
  stepIndex: number;
  playing: boolean;
  speed: PlaybackSpeed;
  onPlayPause: () => void;
  onStepBy: (delta: number) => void;
  onRestart: () => void;
  onSeek: (index: number) => void;
  onSpeed: (speed: PlaybackSpeed) => void;
  onEscape?: () => void;
}

interface BeatRange {
  beat: Beat;
  start: number;
  end: number;
}

function beatRanges(steps: readonly DiagramStep[]): BeatRange[] {
  const ranges: BeatRange[] = [];
  steps.forEach((s, i) => {
    const last = ranges[ranges.length - 1];
    if (last && last.beat === s.beat) {
      last.end = i;
    } else {
      ranges.push({ beat: s.beat, start: i, end: i });
    }
  });
  return ranges;
}

const CONTROL =
  'inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-canvas disabled:opacity-40 disabled:hover:bg-surface';

/**
 * Diagram player: scene, telemetry, controls (play/pause/step/restart/speed),
 * beat-marked scrubber, keyboard shortcuts and an aria-live narration region.
 */
export function DiagramPlayer({
  lesson,
  stepIndex,
  playing,
  speed,
  onPlayPause,
  onStepBy,
  onRestart,
  onSeek,
  onSpeed,
  onEscape,
}: DiagramPlayerProps) {
  const total = lesson.steps.length;
  const step = lesson.steps[stepIndex];

  const ranges = useMemo(() => beatRanges(lesson.steps), [lesson.steps]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case ' ':
          e.preventDefault();
          onPlayPause();
          break;
        case 'ArrowRight':
          e.preventDefault();
          onStepBy(1);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          onStepBy(-1);
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          onRestart();
          break;
        case 'Escape':
          onEscape?.();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPlayPause, onStepBy, onRestart, onEscape]);

  if (!step) return null;
  const beatMeta = BEAT_META[step.beat];

  const liveText = `Step ${stepIndex + 1} of ${total} — ${beatMeta.label}: ${step.label}. ${step.description}`;

  return (
    <section aria-label="Lesson diagram player" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BeatBadge beat={step.beat} />
        <span className="font-mono text-xs text-muted">
          Step {stepIndex + 1}/{total}
        </span>
      </div>

      <SceneRenderer scene={step.scene} title={`Step ${stepIndex + 1}: ${step.label}`} />

      <TelemetryStrip steps={lesson.steps} index={stepIndex} />

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={CONTROL} aria-label="Restart lesson" onClick={onRestart}>
          <RotateCcw size={16} aria-hidden />
        </button>
        <button
          type="button"
          className={CONTROL}
          aria-label="Step back"
          disabled={stepIndex === 0}
          onClick={() => onStepBy(-1)}
        >
          <SkipBack size={16} aria-hidden />
        </button>
        <button
          type="button"
          className={cn(CONTROL, 'w-24 gap-1.5')}
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={onPlayPause}
        >
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          <span className="text-xs font-medium">{playing ? 'Pause' : 'Play'}</span>
        </button>
        <button
          type="button"
          className={CONTROL}
          aria-label="Step forward"
          disabled={stepIndex === total - 1}
          onClick={() => onStepBy(1)}
        >
          <SkipForward size={16} aria-hidden />
        </button>
        <div role="group" aria-label="Playback speed" className="ml-auto flex items-center gap-1">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => onSpeed(s)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                speed === s ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink',
              )}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      <div className="relative pt-2">
        <div className="pointer-events-none absolute inset-x-0 top-2 h-1.5" aria-hidden>
          {ranges.map((r) => (
            <div
              key={`${r.beat}-${r.start}`}
              className="absolute top-0 h-1.5 rounded-full"
              style={{
                left: `${(r.start / total) * 100}%`,
                width: `${((r.end - r.start + 1) / total) * 100}%`,
                backgroundColor: BEAT_COLOR[r.beat],
                opacity: 0.35,
              }}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={total - 1}
          step={1}
          value={stepIndex}
          onChange={(e) => onSeek(Number.parseInt(e.target.value, 10))}
          aria-label="Timeline scrubber"
          aria-valuetext={`Step ${stepIndex + 1} of ${total}: ${step.label}`}
          className="relative w-full accent-accent"
        />
      </div>

      <div className="rounded-xl border border-line bg-surface p-4" style={{ borderLeft: `4px solid ${BEAT_COLOR[step.beat]}` }}>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: BEAT_COLOR[step.beat] }}>
            {beatMeta.label}
          </span>
          <h3 className="text-base font-semibold text-ink">{step.label}</h3>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.description}</p>
      </div>

      <EngineLens notes={step.engineNotes} />

      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveText}
      </div>
    </section>
  );
}
