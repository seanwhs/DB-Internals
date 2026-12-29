import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { SOURCES } from '../data/sources';
import { allTracks, lessonsOf } from '../data/tracks';
import type { Track } from '../data/types';

export default function SourcesPage() {
  const [citations, setCitations] = useState<Record<string, string[]>>({});

  useEffect(() => {
    let on = true;
    allTracks()
      .then((tracks: Track[]) => {
        if (!on) return;
        const map: Record<string, string[]> = {};
        for (const track of tracks) {
          for (const lesson of lessonsOf(track)) {
            for (const s of lesson.sources) {
              map[s.id] = [...(map[s.id] ?? []), lesson.title];
            }
          }
        }
        setCitations(map);
      })
      .catch(() => {
        /* registry still renders without citation map */
      });
    return () => {
      on = false;
    };
  }, []);

  const entries = Object.values(SOURCES).sort((a, b) => a.authorOrOrg.localeCompare(b.authorOrOrg));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-ink">Sources & further reading</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Every lesson cites primary sources with section references and access dates. Engine-specific
        claims map to the official documentation; mechanism claims to the academic literature.
      </p>
      <ul className="mt-8 space-y-3">
        {entries.map((s) => {
          const cited = citations[s.id] ?? [];
          return (
            <li key={s.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1.5 font-medium text-accent hover:underline">
                  <ExternalLink size={14} className="mt-0.5 shrink-0" aria-hidden />
                  <span>{s.title}</span>
                </a>
                <span className="font-mono text-xs text-muted">{s.accessedAt}</span>
              </div>
              <div className="mt-1 text-xs text-muted">
                {s.authorOrOrg}
                {s.pagesOrSection ? ` · ${s.pagesOrSection}` : ''}
              </div>
              {cited.length > 0 ? (
                <div className="mt-2 text-xs text-muted">
                  Cited by: {cited.join(' · ')}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
