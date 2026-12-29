import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CATALOG, COURSE_META, TRACK_META } from '../data/catalog';
import { ENGINE_MATRIX } from '../data/engineMatrix';
import { useCases } from '../data/useCases';
import { BeatBadge } from '../components/diagram/BeatBadge';

export default function Home() {
  const [query, setQuery] = useState('');
  const cases = TRACK_META.flatMap((t) => useCases[t.id].map((u) => ({ ...u, trackId: t.id }))).filter((u) =>
    `${u.title} ${u.need} ${u.approach}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <section className="rounded-3xl border border-line bg-gradient-to-br from-accent/15 to-surface p-6 sm:p-10">
        <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl">
          See the data move.
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">
          Free, zero-login lessons where every database concept is taught by watching the storage
          engine, optimizer or lock manager execute — step by step, deterministically,
          reproducibly.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/lesson/btree-split"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-canvas"
          >
            Start: B+Tree split <ArrowRight size={16} aria-hidden />
          </Link>
          <Link
            to="/track/concurrency-reliability"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface"
          >
            Concurrency & recovery
          </Link>
        </div>
        <p className="mt-3 font-mono text-xs text-muted">
          Deep link any step: <code>?lesson=btree-split&amp;step=4</code>
        </p>
      </section>

      <section aria-labelledby="path-heading" className="mt-14">
        <h2 id="path-heading" className="text-xl font-semibold text-ink">Choose where to start</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {([
            ['Beginner', 'Model data and keep it correct.', 'schema-design'],
            ['Intermediate', 'Read query plans and design indexes.', 'query-mechanics'],
            ['Expert', 'Handle concurrency, migrations and recovery.', 'concurrency-reliability'],
          ] as const).map(([level, text, id]) => (
            <li key={id}>
              <Link to={`/track/${id}`} className="block h-full rounded-xl border border-l-4 border-line border-l-accent bg-surface p-5 hover:border-accent">
                <h3 className="font-semibold text-ink">{level}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="cases-heading" className="mt-14">
        <h2 id="cases-heading" className="text-xl font-semibold text-ink">What are you building?</h2>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search use cases" placeholder="Search use cases, such as booking or search" className="mt-3 w-full max-w-md rounded-lg border border-line bg-surface px-3 py-2 text-sm" />
        <p role="status" className="mt-2 text-sm text-muted">{cases.length === 0 ? 'No matching use case. Try a shorter word.' : ''}</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cases.map((u) => (
            <li key={u.title}>
              <Link to={`/track/${u.trackId}`} className="block h-full rounded-xl border border-line bg-surface p-4 hover:border-accent">
                <h3 className="font-medium text-ink">{u.title}</h3>
                <p className="mt-1 text-sm text-muted">{u.need}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="beats-heading" className="mt-14">
        <h2 id="beats-heading" className="text-xl font-semibold text-ink">
          Every lesson follows the same five beats
        </h2>
        <div className="mt-4 rounded-xl border border-line bg-surface p-4">
          <BeatBadge beat="problem" />
          <ul className="mt-3 grid gap-2 text-sm text-muted sm:grid-cols-2">
            <li><strong className="text-ink">Problem</strong> — why does this query take 10 seconds?</li>
            <li><strong className="text-ink">Technique</strong> — the fix, and what materializes.</li>
            <li><strong className="text-ink">Insight</strong> — internal mechanics, revealed.</li>
            <li><strong className="text-ink">Case</strong> — the edge case that breaks the plan.</li>
            <li><strong className="text-ink">Recap</strong> — decision rule + checklist.</li>
          </ul>
        </div>
      </section>

      <section aria-labelledby="tracks-heading" className="mt-14">
        <h2 id="tracks-heading" className="text-xl font-semibold text-ink">
          Tracks
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {TRACK_META.map((track) => {
            const courses = COURSE_META.filter((c) => c.trackId === track.id);
            const lessons = CATALOG.filter((l) => l.trackId === track.id);
            return (
              <Link
                key={track.id}
                to={`/track/${track.id}`}
                className="group rounded-xl border border-line bg-surface p-5 transition-colors hover:border-accent"
              >
                <h3 className="font-semibold text-ink group-hover:text-accent">{track.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{track.summary}</p>
                <p className="mt-3 font-mono text-xs text-muted">
                  {courses.length} course{s_ending(courses.length)} · {lessons.length} lesson
                  {s_ending(lessons.length)}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="engines-heading" className="mt-14">
        <h2 id="engines-heading" className="text-xl font-semibold text-ink">
          One concept, three engines
        </h2>
        <p className="mt-1 text-sm text-muted">
          Where PostgreSQL, MySQL InnoDB and SQLite diverge, lessons show the difference via the
          Engine Lens instead of blurring implementations.
        </p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[640px] border-collapse bg-surface text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="px-4 py-2.5 font-medium text-muted">Concept</th>
                <th scope="col" className="px-4 py-2.5 font-medium text-muted">PostgreSQL</th>
                <th scope="col" className="px-4 py-2.5 font-medium text-muted">MySQL InnoDB</th>
                <th scope="col" className="px-4 py-2.5 font-medium text-muted">SQLite</th>
              </tr>
            </thead>
            <tbody>
              {ENGINE_MATRIX.map((row) => (
                <tr key={row.concept} className="border-b border-line last:border-0">
                  <th scope="row" className="px-4 py-2.5 text-left font-medium text-ink">{row.concept}</th>
                  <td className="px-4 py-2.5 text-muted">{row.postgres}</td>
                  <td className="px-4 py-2.5 text-muted">{row.mysql}</td>
                  <td className="px-4 py-2.5 text-muted">{row.sqlite}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function s_ending(n: number): string {
  return n === 1 ? '' : 's';
}
