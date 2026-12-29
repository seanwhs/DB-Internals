import { useState } from 'react';
import { simulations } from '../data/simulations';

const btn = 'rounded-lg border border-line bg-surface px-4 py-2 text-sm disabled:opacity-40';

export default function SimulatorPage() {
  const [pick, setPick] = useState(0);
  const [at, setAt] = useState(0);
  const sim = simulations[pick] ?? simulations[0]!;
  const current = sim.steps[at - 1];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 text-ink sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Concurrency simulator</h1>
      <p className="mt-2 text-muted">Two sessions, one database. Step through and predict what happens next. This is a scripted illustration of PostgreSQL behaviour.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {simulations.map((s, i) => (
          <button key={s.name} type="button" aria-pressed={i === pick} className={`${btn} ${i === pick ? 'border-accent text-accent' : ''}`} onClick={() => { setPick(i); setAt(0); }}>
            {s.name}
          </button>
        ))}
      </div>
      <div role="status" className="mt-6 rounded-xl border-2 border-accent bg-surface p-4">
        <p className="font-semibold">Data: {current ? current[3] : sim.start}</p>
        <p className="mt-1 text-muted">{current ? `Session ${current[0]}: ${current[2]}` : 'Press Next step to begin.'}</p>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className={btn} disabled={at === 0} onClick={() => setAt(at - 1)}>Back</button>
        <button type="button" className={btn} disabled={at === sim.steps.length} onClick={() => setAt(at + 1)}>Next step</button>
        <button type="button" className={btn} onClick={() => setAt(0)}>Reset</button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm font-semibold"><span>Session A</span><span>Session B</span></div>
      <ol className="mt-2 space-y-2">
        {sim.steps.slice(0, at).map(([who, sql], i) => (
          <li key={i} className="grid grid-cols-2 gap-2">
            <pre aria-label={`Session ${who}`} className={`whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-2 ${who === 'B' ? 'col-start-2' : ''}`}>{sql}</pre>
          </li>
        ))}
      </ol>
      {at === sim.steps.length ? <p className="mt-4 rounded-xl border border-line bg-surface p-4"><strong>Takeaway:</strong> {sim.lesson}</p> : null}
    </div>
  );
}
