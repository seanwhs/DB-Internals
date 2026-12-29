import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { StudyKitView } from '../components/features/StudyKitView';
import { lessonsOf } from '../data/tracks';
import type { Track } from '../data/types';
import { useProgress } from '../hooks/useProgress';
import { NotFound } from './NotFound';

export default function TrackPage() {
  const { trackId } = useParams<{ trackId: string }>();
  const [track, setTrack] = useState<Track | null>(null);
  const [missing, setMissing] = useState(false);
  const progress = useProgress();

  useEffect(() => {
    let on = true;
    setTrack(null);
    setMissing(false);
    const valid = trackId === 'schema-design' || trackId === 'query-mechanics' || trackId === 'concurrency-reliability';
    if (!valid) {
      setMissing(true);
      return;
    }
    import('../data/tracks').then((m) => m.getTrack(trackId)).then((t) => {
      if (on) setTrack(t);
    }).catch(() => {
      if (on) setMissing(true);
    });
    return () => {
      on = false;
    };
  }, [trackId]);

  if (missing || !trackId) return <NotFound />;
  if (!track) return <LoadingSkeleton label="Loading track…" />;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-ink">{track.title}</h1>
        <p className="mt-2 max-w-2xl text-muted">{track.summary}</p>
      </header>
      <nav aria-label="On this page" className="sticky top-14 z-30 -mx-4 mt-6 flex gap-2 overflow-x-auto border-b border-line bg-canvas/95 px-4 py-2 backdrop-blur">
        {['Lessons', 'Guide', 'Use cases', 'Cheatsheet', 'Quiz', 'Challenge', 'Lab', 'Deep dive'].map((n) => (
          <button
            key={n}
            type="button"
            className="shrink-0 rounded-full border border-line bg-surface px-3 py-1 text-sm hover:border-accent"
            onClick={() => document.getElementById(n.toLowerCase().replace(' ', '-'))?.scrollIntoView()}
          >
            {n}
          </button>
        ))}
      </nav>
      <div id="lessons" className="mt-8 scroll-mt-32 space-y-8">
        {track.courses.map((course) => (
          <section key={course.id} aria-labelledby={`course-${course.id}`}>
            <h2 id={`course-${course.id}`} className="text-xl font-semibold text-ink">
              {course.title}
            </h2>
            <p className="mt-1 text-sm text-muted">{course.blurb}</p>
            {course.chapters.map((chapter) => (
              <div key={chapter.id} className="mt-4">
                <h3 className="font-mono text-xs uppercase tracking-wide text-muted">{chapter.title}</h3>
                <ul className="mt-2 space-y-2">
                  {chapter.lessons.map((lesson) => {
                    const done = progress.lessons[lesson.id]?.completed;
                    return (
                      <li key={lesson.id}>
                        <Link
                          to={`/lesson/${lesson.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-accent"
                        >
                          <span className="flex items-center gap-2 font-medium text-ink">
                            {done ? <CheckCircle2 size={16} className="text-good" aria-hidden /> : null}
                            {lesson.title}
                            {lesson.stub ? (
                              <span className="rounded-full border border-warn bg-warn/10 px-2 py-0.5 text-[10px] text-warn">
                                Compact
                              </span>
                            ) : null}
                          </span>
                          <span className="font-mono text-xs text-muted">
                            {lesson.minutes} min · {lesson.difficulty}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <p className="mt-3 text-xs text-muted">
              {lessonsOf(track).length > 0 ? null : 'Lessons coming soon.'}
            </p>
          </section>
        ))}
      </div>
      <StudyKitView key={track.id} trackId={track.id} title={track.title} />
    </div>
  );
}

export function LoadingSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6" role="status" aria-live="polite">
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}
