import { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import type { CheckpointQuestion } from '../../data/types';
import { cn } from '../../lib/utils';

/**
 * Optional single-question checkpoint at the recap beat. Correct unlocks
 * lesson completion; wrong answers show the explanation with a Retry action.
 */
export function CheckpointCard({
  question,
  onPass,
}: {
  question: CheckpointQuestion;
  onPass: () => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<'correct' | 'wrong' | null>(null);

  const submit = (): void => {
    if (selected === null) return;
    if (selected === question.correctIndex) {
      setResult('correct');
      onPass();
    } else {
      setResult('wrong');
    }
  };

  const retry = (): void => {
    setSelected(null);
    setResult(null);
  };

  return (
    <section aria-label="Checkpoint question" className="rounded-xl border border-line bg-surface p-4">
      <h4 className="text-sm font-semibold text-ink">Check your understanding</h4>
      <p className="mt-2 text-sm text-muted">{question.prompt}</p>
      <div role="radiogroup" aria-label="Answer options" className="mt-3 space-y-2">
        {question.options.map((opt, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={selected === i}
            onClick={() => result === null && setSelected(i)}
            className={cn(
              'block w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors',
              selected === i ? 'border-accent bg-accent/10 text-ink' : 'border-line text-muted hover:text-ink',
              result === 'correct' && i === question.correctIndex ? 'border-good bg-good/10' : undefined,
              result === 'wrong' && i === selected ? 'border-danger bg-danger/10' : undefined,
            )}
          >
            {opt}
          </button>
        ))}
      </div>
      {result === null ? (
        <button
          type="button"
          onClick={submit}
          disabled={selected === null}
          className="mt-3 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-canvas transition-opacity disabled:opacity-40"
        >
          Submit answer
        </button>
      ) : null}
      {result === 'correct' ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-good" role="status">
          <Check size={16} aria-hidden /> Correct — lesson marked complete.
        </p>
      ) : null}
      {result === 'wrong' ? (
        <div className="mt-3" role="status">
          <p className="text-sm text-danger">Not quite — {question.explanation}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas"
          >
            <RotateCcw size={14} aria-hidden /> Retry
          </button>
        </div>
      ) : null}
    </section>
  );
}
