import { useCallback, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { catalogCourse, catalogLesson, catalogNeighbors, TRACK_META } from '../../data/catalog';
import type { Lesson } from '../../data/types';
import { useStepPlayer } from '../../hooks/useStepPlayer';
import type { PlaybackSpeed } from '../../hooks/useStepPlayer';
import { progressActions, useProgress } from '../../hooks/useProgress';
import { toast } from '../../lib/toast';
import { cn } from '../../lib/utils';
import { DiagramPlayer } from '../diagram/DiagramPlayer';
import { CheckpointCard } from './CheckpointCard';
import { CodeSyncPane } from './CodeSyncPane';
import { SourceList } from './SourceList';

export interface LessonViewProps {
  lesson: Lesson;
  /** Step to restore (deep link wins over localStorage — resolved by the page). */
  initialStep: number;
  /** URL pointed beyond the final step → clamp + §10 toast. */
  outOfRangeStep: boolean;
}

const DIFF_LABEL: Record<Lesson['difficulty'], string> = {
  foundational: 'Foundational',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/**
 * Lesson surface: player + synced code pane + engine lens (inside the
 * player) + checkpoint quiz + sources + prev/next navigation.
 */
export function LessonView({ lesson, initialStep, outOfRangeStep }: LessonViewProps) {
  const player = useStepPlayer(lesson.steps.length, initialStep);
  const progress = useProgress();
  const warned = useRef(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const meta = catalogLesson(lesson.id);
  const course = meta ? catalogCourse(meta.courseId) : undefined;
  const track = meta ? TRACK_META.find((t) => t.id === meta.trackId) : undefined;
  const neighbors = catalogNeighbors(lesson.id);
  const lessonProgress = progress.lessons[lesson.id];

  useEffect(() => {
    if (outOfRangeStep && !warned.current) {
      warned.current = true;
      toast('Step out of range — showing final step');
    }
  }, [outOfRangeStep]);

  // Persist last-viewed step + mirror it into the router query (?step=n).
  useEffect(() => {
    progressActions.setLastStep(lesson.id, player.index);
  }, [lesson.id, player.index]);

  useEffect(() => {
    const current = searchParams.get('step');
    const next = String(player.index);
    if (current !== next) {
      setSearchParams({ step: next }, { replace: true });
    }
  }, [player.index, searchParams, setSearchParams]);

  const onPlayPause = useCallback(() => player.toggle(), [player]);
  const onStepBy = useCallback((delta: number) => player.stepBy(delta), [player]);
  const onRestart = useCallback(() => player.restart(), [player]);
  const onSeek = useCallback((index: number) => player.goTo(index), [player]);
  const onSpeed = useCallback((s: PlaybackSpeed) => player.setSpeed(s), [player]);

  const isLastStep = player.index === lesson.steps.length - 1;
  const step = lesson.steps[player.index];

  if (!step) return null;

  return (
    <article className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        {track ? (
          <Link to={`/track/${track.id}`} className="hover:text-ink">
            {track.title}
          </Link>
        ) : null}
        {course ? <span> / {course.title}</span> : null}
      </nav>

      <header className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{lesson.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-line px-2 py-0.5 text-muted">
              {lesson.minutes} min
            </span>
            <span className="rounded-full border border-line px-2 py-0.5 text-muted">
              {DIFF_LABEL[lesson.difficulty]}
            </span>
            {lesson.stub ? (
              <span className="rounded-full border border-warn bg-warn/10 px-2 py-0.5 text-warn">
                Compact lesson
              </span>
            ) : null}
            {lessonProgress?.completed ? (
              <span className="rounded-full border border-good bg-good/10 px-2 py-0.5 text-good">
                Completed
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={() => progressActions.toggleBookmark(lesson.id)}
          aria-pressed={lessonProgress?.bookmarked === true}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
            lessonProgress?.bookmarked
              ? 'border-accent bg-accent/10 text-accent'
              : 'border-line text-muted hover:text-ink',
          )}
        >
          {lessonProgress?.bookmarked ? <BookmarkCheck size={15} aria-hidden /> : <Bookmark size={15} aria-hidden />}
          {lessonProgress?.bookmarked ? 'Bookmarked' : 'Bookmark'}
        </button>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <DiagramPlayer
            lesson={lesson}
            stepIndex={player.index}
            playing={player.playing}
            speed={player.speed}
            onPlayPause={onPlayPause}
            onStepBy={onStepBy}
            onRestart={onRestart}
            onSeek={onSeek}
            onSpeed={onSpeed}
          />
          {isLastStep && lesson.checkpointQuestion ? (
            <CheckpointCard
              question={lesson.checkpointQuestion}
              onPass={() => {
                progressActions.setCompleted(lesson.id);
                toast('Lesson completed — nice work.');
              }}
            />
          ) : null}
        </div>

        <aside className="space-y-6 self-start lg:sticky lg:top-20">
          <CodeSyncPane snippets={lesson.snippets} activeRef={step.codeRef} />
          <SourceList sources={lesson.sources} />
        </aside>
      </div>

      <nav aria-label="Lesson navigation" className="mt-8 flex items-center justify-between gap-4 border-t border-line pt-4">
        {neighbors.prev ? (
          <Link
            to={`/lesson/${neighbors.prev.id}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            <ChevronLeft size={16} aria-hidden />
            {neighbors.prev.title}
          </Link>
        ) : (
          <span />
        )}
        {neighbors.next ? (
          <Link
            to={`/lesson/${neighbors.next.id}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            {neighbors.next.title}
            <ChevronRight size={16} aria-hidden />
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
