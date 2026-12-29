import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Database, Search } from 'lucide-react';
import { AuthGate } from '../../auth/optionalAuth';
import { SearchPalette } from '../features/SearchPalette';
import { ToastHost } from './ToastHost';
import { ThemeToggle } from './ThemeToggle';

export function AppShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [offline, setOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  );
  const location = useLocation();

  useEffect(() => {
    const goOnline = (): void => setOffline(false);
    const goOffline = (): void => setOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close the palette on navigation.
  useEffect(() => {
    setPaletteOpen(false);
  }, [location.pathname, location.search]);

  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:text-canvas"
        >
          Skip to content
        </a>
        {offline ? (
          <div role="status" className="bg-warn/10 px-4 py-1.5 text-center text-xs text-warn">
            Offline — learning content cached (static site).
          </div>
        ) : null}
        <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
            <Link to="/" className="flex items-center gap-2 font-semibold text-ink">
              <Database size={18} className="text-accent" aria-hidden />
              DB Internals
            </Link>
            <nav aria-label="Primary" className="ml-4 flex min-w-0 overflow-x-auto items-center gap-1 text-sm">
              <Link to="/" className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:text-ink">
                Home
              </Link>
              <Link to="/track/query-mechanics" className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:text-ink">
                Tracks
              </Link>
              <Link to="/simulator" className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:text-ink">
                Simulator
              </Link>
              <Link to="/playbook" className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:text-ink">
                Playbook
              </Link>
              <Link to="/sources" className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:text-ink">
                Sources
              </Link>
              <Link to="/about" className="rounded-md px-2.5 py-1.5 text-muted transition-colors hover:text-ink">
                About
              </Link>
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open search (Command K)"
                className="inline-flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-ink"
              >
                <Search size={14} aria-hidden />
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden rounded border border-line px-1 font-mono text-[10px] sm:inline">⌘K</kbd>
              </button>
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main id="main" className="flex-1">
          <Outlet />
        </main>
        <footer className="border-t border-line px-4 py-6 text-xs text-muted sm:px-6">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2">
            <span>DB Internals — see the data move. Static site: no backend, no tracking. MIT.</span>
            <span>
              Deterministic simulations · PostgreSQL 17 / MySQL 8.4 / SQLite 3.45+ ·{' '}
              <Link to="/sources" className="text-accent hover:underline">
                sources
              </Link>
            </span>
          </div>
        </footer>
        <SearchPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
        <ToastHost />
      </div>
    </AuthGate>
  );
}
