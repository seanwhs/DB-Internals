import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Link, Route, Routes, useLocation, useNavigate, useParams, useRouteError } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { catalogLesson } from './data/catalog';
import { getProgressSnapshot, progressActions } from './hooks/useProgress';
import { hashString } from './lib/utils';
import { NotFound } from './pages/NotFound';

// Route-level code splitting: each page (and the track data it pulls) is its own chunk.
const Home = lazy(() => import('./pages/Home'));
const TrackPage = lazy(() => import('./pages/TrackPage'));
const CoursePage = lazy(() => import('./pages/CoursePage'));
const LessonPage = lazy(() => import('./pages/LessonPage'));
const PlaybookPage = lazy(() => import('./pages/PlaybookPage'));
const SimulatorPage = lazy(() => import('./pages/SimulatorPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const SourcesPage = lazy(() => import('./pages/SourcesPage'));

function RouteFallback() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6" role="status">
      <p className="text-sm text-muted">Loading…</p>
    </div>
  );
}

/** Lesson-level error boundary contract (§4.2). */
function LessonErrorBoundary() {
  const error = useRouteError();
  const params = useParams<{ lessonId: string }>();
  const message = error instanceof Error ? error.message : 'Unexpected render error';
  const lessonId = params.lessonId ?? '';
  const errorId = `err-${hashString(`${lessonId}:${message}`)}`;
  const title = lessonId ? (catalogLesson(lessonId)?.title ?? 'Lesson') : 'Lesson';
  const hasProgress = lessonId in getProgressSnapshot().lessons;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <div className="rounded-xl border border-danger bg-surface p-6">
        <h1 className="text-xl font-semibold text-ink">{title} — render error</h1>
        <p className="mt-2 font-mono text-xs text-muted">error id: {errorId}</p>
        <p className="mt-2 text-sm text-muted">{message}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {lessonId && hasProgress ? (
            <button
              type="button"
              onClick={() => {
                progressActions.resetLesson(lessonId);
                window.location.reload();
              }}
              className="rounded-lg border border-line px-3 py-2 text-sm text-ink hover:bg-canvas"
            >
              Reset progress for this lesson
            </button>
          ) : null}
          <Link to="/sources" className="rounded-lg border border-line px-3 py-2 text-sm text-ink hover:bg-canvas">
            View sources
          </Link>
          <Link to="/" className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-canvas">
            Back to catalog
          </Link>
        </div>
      </div>
    </div>
  );
}

function RootErrorBoundary() {
  const error = useRouteError();
  const message = error instanceof Error ? error.message : 'Unexpected application error';
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <div className="rounded-xl border border-danger bg-surface p-6">
        <h1 className="text-xl font-semibold text-ink">Something went wrong</h1>
        <p className="mt-2 font-mono text-xs text-muted">error id: err-{hashString(message)}</p>
        <p className="mt-2 text-sm text-muted">{message}</p>
        <Link to="/" className="mt-4 inline-block rounded-lg bg-accent px-3 py-2 text-sm font-medium text-canvas">
          Back to home
        </Link>
      </div>
    </div>
  );
}

/**
 * Supports the spec's root-level deep link format `?lesson=<id>&step=<n>`:
 * if the plain query carries a lesson param while the hash route is empty,
 * redirect into the HashRouter route once on mount.
 */
function DeepLinkRedirect() {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lesson = params.get('lesson');
    if (lesson && !window.location.hash.startsWith('#/lesson/')) {
      const step = params.get('step');
      navigate(`/lesson/${lesson}${step ? `?step=${step}` : ''}`, { replace: true });
    }
  }, [navigate, location.pathname]);
  return null;
}

export default function App() {
  return (
    <HashRouter>
      <DeepLinkRedirect />
      <Routes>
        <Route element={<AppShell />} errorElement={<RootErrorBoundary />}>
          <Route
            path="/about"
            element={
              <Suspense fallback={<RouteFallback />}>
                <AboutPage />
              </Suspense>
            }
          />
          <Route
            path="/simulator"
            element={
              <Suspense fallback={<RouteFallback />}>
                <SimulatorPage />
              </Suspense>
            }
          />
          <Route
            path="/playbook"
            element={
              <Suspense fallback={<RouteFallback />}>
                <PlaybookPage />
              </Suspense>
            }
          />
          <Route
            index
            element={
              <Suspense fallback={<RouteFallback />}>
                <Home />
              </Suspense>
            }
          />
          <Route
            path="track/:trackId"
            element={
              <Suspense fallback={<RouteFallback />}>
                <TrackPage />
              </Suspense>
            }
          />
          <Route
            path="course/:courseId"
            element={
              <Suspense fallback={<RouteFallback />}>
                <CoursePage />
              </Suspense>
            }
          />
          <Route
            path="lesson/:lessonId"
            errorElement={<LessonErrorBoundary />}
            element={
              <Suspense fallback={<RouteFallback />}>
                <LessonPage />
              </Suspense>
            }
          />
          <Route
            path="sources"
            element={
              <Suspense fallback={<RouteFallback />}>
                <SourcesPage />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
