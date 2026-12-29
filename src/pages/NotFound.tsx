import { Link } from 'react-router-dom';

/** §10 failure mode: unknown lesson/route → catalog link. */
export function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-start px-4 py-20 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-ink">Not found</h1>
      <p className="mt-2 text-muted">
        That lesson or page doesn\u2019t exist (yet). The catalog below lists everything that does.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-canvas"
      >
        Browse the catalog
      </Link>
    </div>
  );
}
