import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { catalogCourse } from '../data/catalog';
import type { Track } from '../data/types';
import { LoadingSkeleton } from './TrackPage';
import { NotFound } from './NotFound';

export default function CoursePage() {
  const { courseId } = useParams<{ courseId: string }>();
  const [state, setState] = useState<{ track: Track; courseId: string } | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let on = true;
    setState(null);
    setMissing(false);
    const meta = courseId ? catalogCourse(courseId) : undefined;
    if (!meta) {
      setMissing(true);
      return;
    }
    import('../data/tracks')
      .then((m) => m.getTrack(meta.trackId))
      .then((track) => {
        if (on) setState({ track, courseId: courseId ?? '' });
      })
      .catch(() => {
        if (on) setMissing(true);
      });
    return () => {
      on = false;
    };
  }, [courseId]);

  if (missing) return <NotFound />;
  if (!state) return <LoadingSkeleton label="Loading course…" />;

  const meta = catalogCourse(state.courseId);
  const course = state.track.courses.find((c) => c.id === state.courseId);
  if (!meta || !course) return <NotFound />;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <Link to={`/track/${state.track.id}`} className="hover:text-ink">
          {state.track.title}
        </Link>
      </nav>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">{course.title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{course.blurb}</p>
      <div className="mt-8 space-y-8">
        {course.chapters.map((chapter) => (
          <section key={chapter.id} aria-labelledby={`chapter-${chapter.id}`}>
            <h2 id={`chapter-${chapter.id}`} className="text-lg font-semibold text-ink">
              {chapter.title}
            </h2>
            <ul className="mt-3 space-y-2">
              {chapter.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    to={`/lesson/${lesson.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-accent"
                  >
                    <span className="font-medium text-ink">{lesson.title}</span>
                    <span className="font-mono text-xs text-muted">
                      {lesson.minutes} min · {lesson.difficulty}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
