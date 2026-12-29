import { useState } from 'react';
import { references } from '../../data/references';
import { useCases } from '../../data/useCases';
import { studyKits } from '../../data/studyKits';
import type { TrackId } from '../../data/types';
import { buildPdf } from '../../lib/pdf';

const card = 'rounded-xl border border-line bg-surface p-4';
const h2 = 'text-xl font-semibold text-ink';

export function StudyKitView({ trackId, title }: { trackId: TrackId; title: string }) {
  const kit = studyKits[trackId];
  const ref = references[trackId];
  const [picked, setPicked] = useState<Record<number, number>>({});

  const [query, setQuery] = useState('');
  const [openAll, setOpenAll] = useState(false);
  const [copied, setCopied] = useState('');
  const sheets = ref.cheatsheet
    .map(([h, lines]) => [h, lines.filter((l) => `${h} ${l}`.toLowerCase().includes(query.toLowerCase()))] as const)
    .filter(([, lines]) => lines.length > 0);
  const download = () => {
    const pdf = buildPdf(`${title}: cheatsheet`, ref.cheatsheet.flatMap(([h, lines]) => [h, ...lines.map((l) => `- ${l}`), '']));
    const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${trackId}-cheatsheet.pdf` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mt-10 space-y-8 text-ink">
      <dl id="guide" className="grid scroll-mt-32 gap-3 sm:grid-cols-2">
        {['What', 'Why', 'How', 'When'].map((label, i) => (
          <div key={label} className={card}>
            <dt className="font-semibold">{label}</dt>
            <dd className="text-muted">{kit.guide[i]}</dd>
          </div>
        ))}
      </dl>

      <section id="use-cases" className="scroll-mt-32 space-y-3">
        <h2 className={h2}>Use cases</h2>
        {useCases[trackId].map((u) => (
          <details key={u.title} className={card}>
            <summary className="cursor-pointer"><span className="font-medium">{u.title}.</span> <span className="text-muted">{u.need}</span></summary>
            <p className="mt-2"><strong>Approach:</strong> {u.approach}</p>
            <p className="mt-1"><strong>Watch out:</strong> {u.watch}</p>
            <pre className="mt-2 overflow-x-auto text-sm">{u.sql}</pre>
          </details>
        ))}
      </section>

      <section id="cheatsheet" className="scroll-mt-32 space-y-3">
        <h2 className={h2}>Cheatsheet</h2>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search this cheatsheet" aria-label="Search this cheatsheet" className={`${card} w-full`} />
        {sheets.length === 0 ? <p className="text-muted">No matches. Try a shorter word.</p> : null}
        <div className="grid gap-3 md:grid-cols-2">
          {sheets.map(([h, lines]) => (
            <div key={h} className={card}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-accent">{h}</h3>
                <button type="button" aria-label={`Copy ${h}`} className="text-sm underline" onClick={() => { void navigator.clipboard?.writeText(lines.join('\n')).then(() => setCopied(h)); }}>
                  {copied === h ? 'Copied' : 'Copy'}
                </button>
              </div>
              <ul className="mt-2 list-outside list-disc space-y-1 pl-4 text-sm">
                {lines.map((l) => <li key={l} className="break-words">{l}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <button type="button" onClick={download} className="rounded-lg border border-accent px-4 py-2 font-medium">
          Download PDF
        </button>
      </section>

      <section id="quiz" className="scroll-mt-32 space-y-3">
        <h2 className={h2}>Quiz</h2>
        {kit.quiz.map((item, i) => (
          <fieldset key={item.q} className={card}>
            <legend className="font-medium">{item.q}</legend>
            {item.options.map((o, j) => (
              <label key={o} className="mt-1 flex gap-2">
                <input type="radio" name={`${trackId}-${i}`} checked={picked[i] === j} onChange={() => setPicked({ ...picked, [i]: j })} />
                {o}
              </label>
            ))}
            <p role="status" className="mt-2 text-muted">
              {picked[i] === undefined ? '' : `${picked[i] === item.correct ? 'Correct.' : 'Try again.'} ${picked[i] === item.correct ? item.why : ''}`}
            </p>
          </fieldset>
        ))}
      </section>

      {([['Challenge', kit.challenge], ['Lab', kit.lab]] as const).map(([name, t]) => (
        <section key={name} id={name.toLowerCase()} className="scroll-mt-32 space-y-3">
          <h2 className={h2}>{name}</h2>
          <p>{t.task}</p>
          <details className={card}>
            <summary className="cursor-pointer">Show solution</summary>
            <pre className="mt-2 whitespace-pre-wrap text-sm">{t.answer}</pre>
          </details>
        </section>
      ))}

      <section id="deep-dive" className="scroll-mt-32 space-y-3">
        <h2 className={h2}>Deep dive</h2>
        <button type="button" className="text-sm underline" onClick={() => setOpenAll(!openAll)}>
          {openAll ? 'Close all' : 'Open all'}
        </button>
        {ref.deepDive.map((x) => (
          <details key={x.title} open={openAll} className={card}>
            <summary className="cursor-pointer font-medium">{x.title}</summary>
            <p className="mt-2 max-w-prose text-muted">{x.text}</p>
            {x.code ? <pre className="mt-2 overflow-x-auto text-sm">{x.code}</pre> : null}
            <a href={x.doc} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline">
              PostgreSQL documentation
            </a>
          </details>
        ))}
      </section>
    </div>
  );
}
