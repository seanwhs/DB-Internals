import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { catalogCourse, CATALOG, TRACK_META } from '../../data/catalog';

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  href: string;
  haystack: string;
}

const BASE_ITEMS: PaletteItem[] = [
  ...CATALOG.map((l) => {
    const course = catalogCourse(l.courseId);
    return {
      id: `lesson-${l.id}`,
      label: l.title,
      hint: `Lesson · ${course?.title ?? ''}`,
      href: `/lesson/${l.id}`,
      haystack: `${l.title} ${l.keywords.join(' ')} ${course?.title ?? ''}`.toLowerCase(),
    };
  }),
  ...TRACK_META.map((t) => ({
    id: `track-${t.id}`,
    label: t.title,
    hint: 'Track',
    href: `/track/${t.id}`,
    haystack: `${t.title} ${t.summary}`.toLowerCase(),
  })),
  {
    id: 'sources',
    label: 'Sources & further reading',
    hint: 'Reference',
    href: '/sources',
    haystack: 'sources references papers docs citations',
  },
];

/**
 * ⌘K / Ctrl+K command palette. Filtering runs inside useTransition so typing
 * stays instant even as the catalog grows (React 19).
 */
export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [deferredQuery, setDeferredQuery] = useState('');
  const [isPending, startTransition] = useTransition();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setDeferredQuery('');
      setActive(0);
      inputRef.current?.focus();
    }
  }, [open]);

  const results = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return BASE_ITEMS;
    return BASE_ITEMS.filter((item) => item.haystack.includes(q));
  }, [deferredQuery]);

  if (!open) return null;

  const commit = (index: number): void => {
    const item = results[index];
    if (!item) return;
    onClose();
    navigate(item.href);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search lessons"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={16} className="text-muted" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="dbi-palette-list"
            aria-activedescendant={results[active] ? `opt-${results[active].id}` : undefined}
            aria-label="Search lessons, tracks and sources"
            value={query}
            placeholder="Search lessons, engines, mechanisms…"
            className="w-full bg-transparent py-3 text-sm text-ink outline-none placeholder:text-muted"
            onChange={(e) => {
              const v = e.target.value;
              setQuery(v);
              startTransition(() => setDeferredQuery(v));
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(results.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                commit(active);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
          />
        </div>
        {results.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted">
            No matches. Try “spill”, “deadlock”, “fillfactor”.
          </p>
        ) : (
          <ul id="dbi-palette-list" role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto p-2">
            {results.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={i === active}
                id={`opt-${item.id}`}
                onClick={() => commit(i)}
                onMouseEnter={() => setActive(i)}
                className={`block w-full rounded-lg px-3 py-2 text-left ${i === active ? 'bg-accent/10' : ''}`}
              >
                <span className="block text-sm font-medium text-ink">{item.label}</span>
                <span className="block text-xs text-muted">{item.hint}</span>
              </button>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-line px-3 py-2 text-[11px] text-muted">
          <span>↑↓ navigate · ↵ open · esc close</span>
          <span aria-hidden className={isPending ? 'opacity-60' : 'opacity-100'}>{isPending ? 'filtering…' : '⌘K'}</span>
        </div>
      </div>
    </div>
  );
}
