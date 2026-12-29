import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { catalogLesson } from '../data/catalog';
import type { Lesson } from '../data/types';
import { getProgressSnapshot } from '../hooks/useProgress';
import { parseStepParam, readStepSearch } from '../hooks/useUrlSync';
import { LessonView } from '../components/features/LessonView';
import { LoadingSkeleton } from './TrackPage';
import { NotFound } from './NotFound';

export default function LessonPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [missing, setMissing] = useState(false);
  const [initial, setInitial] = useState<{ step: number; outOfRange: boolean } | null>(null);

  useEffect(() => {
    let on = true;
    setLesson(null);
    setMissing(false);
    setInitial(null);
    const known = lessonId ? catalogLesson(lessonId) : undefined;
    if (!known) {
      setMissing(true);
      return;
    }
    import('../data/tracks')
      .then((m) => m.getLesson(lessonId ?? ''))
      .then((l) => {
        if (!on) return;
        if (!l) {
          setMissing(true);
          return;
        }
        const parsed = parseStepParam(readStepSearch(), l.steps.length);
        if (parsed.raw !== null) {
          setInitial({ step: parsed.value, outOfRange: parsed.outOfRange });
        } else {
          const saved = getProgressSnapshot().lessons[l.id]?.lastStep;
          setInitial({ step: typeof saved === 'number' ? saved : 0, outOfRange: false });
        }
        setLesson(l);
      })
      .catch(() => {
        if (on) setMissing(true);
      });
    return () => {
      on = false;
    };
  }, [lessonId]);

  if (missing || !lessonId) return <NotFound />;
  if (!lesson || !initial) return <LoadingSkeleton label="Loading lesson…" />;

  return <LessonView key={lesson.id} lesson={lesson} initialStep={initial.step} outOfRangeStep={initial.outOfRange} />;
}
