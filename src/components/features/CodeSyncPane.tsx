import { useEffect, useRef, useState } from 'react';
import type { DiagramStep, Lesson } from '../../data/types';
import { highlightCached } from '../../lib/highlighter';
import type { HighlightLine } from '../../lib/highlighter';
import { cn } from '../../lib/utils';

/**
 * SQL & plan drawer synced to the active step: the step's snippet gets its
 * `highlightLines` highlighted and scrolled into view; other lines dim.
 * Shiki is lazy; failures degrade to plain monospace with a notice (§10).
 */

function HighlightedCode({
  code,
  lang,
  highlightLines,
  active,
}: {
  code: string;
  lang: 'sql' | 'text';
  highlightLines: number[] | undefined;
  active: boolean;
}) {
  const [lines, setLines] = useState<HighlightLine[] | null>(null);
  const [failed, setFailed] = useState(false);
  const lineEls = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    let on = true;
    highlightCached(code, lang)
      .then((l) => {
        if (on) setLines(l);
      })
      .catch(() => {
        if (on) setFailed(true);
      });
    return () => {
      on = false;
    };
  }, [code, lang]);

  useEffect(() => {
    if (!active || !highlightLines || highlightLines.length === 0) return;
    const first = Math.min(...highlightLines.filter((n) => Number.isFinite(n)));
    if (!Number.isFinite(first)) return;
    const el = lineEls.current.get(first);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [active, highlightLines]);

  const codeLines = code.split('\n');
  const highlightSet = new Set(highlightLines ?? []);
  const hasHighlight = active && highlightSet.size > 0;

  if (failed) {
    return (
      <div>
        <p className="mb-1 text-xs text-warn">Syntax highlighting unavailable — plain monospace fallback.</p>
        <pre className="overflow-x-auto rounded-lg bg-[#0d1526] p-3 font-mono text-xs leading-relaxed text-slate-200">
          {code}
        </pre>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg bg-[#0d1526] p-3 font-mono text-xs leading-relaxed">
      {codeLines.map((_, i) => {
        const isHot = active && highlightSet.has(i);
        return (
          <div
            key={i}
            ref={(el) => {
              if (el) lineEls.current.set(i, el);
              else lineEls.current.delete(i);
            }}
            className={cn(
              'flex transition-opacity',
              hasHighlight && !isHot ? 'opacity-35' : 'opacity-100',
              isHot ? 'bg-accent/25' : undefined,
            )}
          >
            <span className="w-8 shrink-0 select-none pr-2 text-right text-slate-500">{i + 1}</span>
            <span className="whitespace-pre text-slate-200">
              {lines === null
                ? codeLines[i]
                : (lines[i] ?? []).map((tok, j) => (
                    <span
                      key={j}
                      style={{
                        color: tok.color,
                        fontStyle: tok.fontStyle && tok.fontStyle & 1 ? 'italic' : undefined,
                        fontWeight: tok.fontStyle && tok.fontStyle & 2 ? 700 : undefined,
                        textDecoration: tok.fontStyle && tok.fontStyle & 4 ? 'underline' : undefined,
                      }}
                    >
                      {tok.content}
                    </span>
                  ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function CodeSyncPane({
  snippets,
  activeRef,
}: {
  snippets: Lesson['snippets'];
  activeRef: DiagramStep['codeRef'];
}) {
  const entries = Object.entries(snippets);
  return (
    <section aria-label="SQL and execution plans" className="space-y-3">
      {entries.map(([id, snippet]) => {
        const isActive = activeRef?.snippetId === id;
        return (
          <div
            key={id}
            className={cn(
              'rounded-xl border bg-surface p-3 transition-opacity',
              isActive ? 'border-accent' : 'border-line opacity-70',
            )}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-ink">{snippet.title}</h4>
              <span className="rounded-full border border-line px-2 py-0.5 text-[10px] uppercase text-muted">
                {snippet.lang}
              </span>
            </div>
            <HighlightedCode
              code={snippet.code}
              lang={snippet.lang}
              highlightLines={isActive ? activeRef?.highlightLines : undefined}
              active={isActive}
            />
          </div>
        );
      })}
      {activeRef ? null : (
        <p className="text-xs text-muted">This step has no linked snippet.</p>
      )}
    </section>
  );
}
