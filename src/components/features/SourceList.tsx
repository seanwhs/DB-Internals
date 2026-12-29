import { ExternalLink } from 'lucide-react';
import type { SourceLink } from '../../data/types';

/** Source-grounded content: primary references with access dates. */
export function SourceList({ sources }: { sources: SourceLink[] }) {
  return (
    <section id="sources" aria-label="Sources" className="rounded-xl border border-line bg-surface p-4">
      <h3 className="text-sm font-semibold text-ink">Sources</h3>
      <ul className="mt-3 space-y-3">
        {sources.map((s) => (
          <li key={s.id} className="text-sm">
            <a
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-start gap-1.5 font-medium text-accent hover:underline"
            >
              <ExternalLink size={14} className="mt-0.5 shrink-0" aria-hidden />
              <span>{s.title}</span>
            </a>
            <div className="mt-0.5 text-xs text-muted">
              {s.authorOrOrg}
              {s.pagesOrSection ? ` · ${s.pagesOrSection}` : ''} · accessed {s.accessedAt}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
