import { useState } from 'react';
import { studyKits } from '../../data/studyKits';
import type { TrackId } from '../../data/types';
import { buildPdf } from '../../lib/pdf';

const card = 'rounded-xl border border-line bg-surface p-4';
const h2 = 'text-xl font-semibold text-ink';

export function StudyKitView({ trackId, title }: { trackId: TrackId; title: string }) {
  const kit = studyKits[trackId];
  const [picked, setPicked] = useState<Record<number, number>>({});

  const download = () => {
    const pdf = buildPdf(`${title}: cheatsheet`, kit.cheatsheet.map((l) => `- ${l}`));
    const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${trackId}-cheatsheet.pdf` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="mt-10 space-y-8 text-ink">
      <dl className={`${card} space-y-2`}>
        {['What', 'Why', 'How', 'When'].map((label, i) => (
          <div key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd className="text-muted">{kit.guide[i]}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3">
        <h2 className={h2}>Cheatsheet</h2>
        <ul className={`${card} list-inside list-disc space-y-1`}>
          {kit.cheatsheet.map((l) => <li key={l}>{l}</li>)}
        </ul>
        <button type="button" onClick={download} className="rounded-lg border border-accent px-4 py-2 font-medium">
          Download PDF
        </button>
      </section>

      <section className="space-y-3">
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
        <section key={name} className="space-y-3">
          <h2 className={h2}>{name}</h2>
          <p>{t.task}</p>
          <details className={card}>
            <summary className="cursor-pointer">Show solution</summary>
            <pre className="mt-2 whitespace-pre-wrap text-sm">{t.answer}</pre>
          </details>
        </section>
      ))}

      <section className="space-y-3">
        <h2 className={h2}>Deep dive</h2>
        {kit.deepDive.map((d) => (
          <details key={d.title} className={card}>
            <summary className="cursor-pointer font-medium">{d.title}</summary>
            <p className="mt-2 text-muted">{d.text}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
