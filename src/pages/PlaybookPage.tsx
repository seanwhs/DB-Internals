import { useState } from 'react';
import { glossary, problems } from '../data/playbook';

const box = 'rounded-xl border border-line bg-surface p-4';

export default function PlaybookPage() {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('All');
  const has = (parts: string[]) => parts.join(' ').toLowerCase().includes(query.toLowerCase());
  const found = problems.filter((p) => (level === 'All' || p[0] === level) && has(p));
  const terms = glossary.filter(has);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 text-ink sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Troubleshooting playbook</h1>
      <p className="mt-2 text-muted">Start from the symptom. Examples use PostgreSQL.</p>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search problems and terms" placeholder="Search, such as slow, lock or NULL" className={`${box} mt-4 w-full`} />
      <div className="mt-3 flex flex-wrap gap-2">
        {['All', 'Beginner', 'Intermediate', 'Expert'].map((l) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)} className={`rounded-full border px-3 py-1 text-sm ${level === l ? 'border-accent bg-accent text-canvas' : 'border-line bg-surface'}`}>
            {l}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-3">
        {found.length === 0 ? <p className="text-muted">No matching problem. Try a shorter word or choose All.</p> : null}
        {found.map(([lv, symptom, cause, check, fix]) => (
          <details key={symptom} className={box}>
            <summary className="cursor-pointer font-medium">{symptom} <span className="text-sm font-normal text-muted">({lv})</span></summary>
            <p className="mt-2"><strong>Likely cause:</strong> {cause}</p>
            <p className="mt-1"><strong>Check:</strong> {check}</p>
            <p className="mt-1"><strong>Fix:</strong> {fix}</p>
          </details>
        ))}
      </div>

      <h2 className="mt-10 text-xl font-semibold">Glossary</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {terms.map(([term, meaning]) => (
          <div key={term} className={box}>
            <dt className="font-semibold text-accent">{term}</dt>
            <dd className="text-muted">{meaning}</dd>
          </div>
        ))}
      </dl>
      {terms.length === 0 ? <p className="text-muted">No matching term.</p> : null}
    </div>
  );
}
