import { useState } from 'react';
import { Link } from 'react-router-dom';
import { simulations } from '../../data/simulations';

const btn = 'rounded-lg border border-line px-3 py-1.5 text-sm';

/** Flash-sale teaser: simulations[0] is the bug, simulations[1] the fix. */
export function HeroDemo() {
  const [fixed, setFixed] = useState(false);
  const [at, setAt] = useState(0);
  const sim = simulations[fixed ? 1 : 0]!;
  const step = sim.steps[at - 1];
  const done = at === sim.steps.length;

  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 text-sm shadow-lg">
      <h2 className="font-semibold text-ink">Two buyers, one item left</h2>
      <div className="mt-3 flex gap-2">
        {['The bug', 'The fix'].map((label, i) => (
          <button key={label} type="button" aria-pressed={fixed === (i === 1)} className={`${btn} ${fixed === (i === 1) ? 'bg-accent text-canvas' : ''}`} onClick={() => { setFixed(i === 1); setAt(0); }}>
            {label}
          </button>
        ))}
      </div>
      <div role="status" className="mt-3 min-h-44">
        <p className="rounded-lg border-2 border-accent p-3 font-mono font-semibold text-ink">{step ? step[3] : sim.start}</p>
        {step ? <pre className="mt-2 whitespace-pre-wrap break-words text-ink">{`Buyer ${step[0]}> ${step[1]}`}</pre> : null}
        <p className="mt-2 text-muted">{step ? step[2] : 'Run it one statement at a time.'}</p>
        {done ? <p className="mt-2 font-medium text-ink">{sim.lesson}</p> : null}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" className={btn} onClick={() => setAt(done ? 0 : at + 1)}>
          {done ? 'Start again' : 'Run next statement'}
        </button>
        <Link to="/simulator" className="text-accent underline">More scenarios</Link>
      </div>
    </div>
  );
}
