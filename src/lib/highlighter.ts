import type { HighlighterCore } from 'shiki/core';

/**
 * Lazily-loaded Shiki core singleton (SQL grammar + a plain-text grammar,
 * JavaScript regex engine — no WASM, no bundled-language registry). The
 * dynamic imports keep everything out of the initial bundle; any failure
 * degrades the CodeSyncPane to a plain monospace fallback (§10).
 */
export type HighlightToken = { content: string; color?: string | undefined; fontStyle?: number | undefined };
export type HighlightLine = HighlightToken[];

let highlighterPromise: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
  highlighterPromise ??= Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
  ]).then(([core, jsEngine]) =>
    core.createHighlighterCore({
      themes: [import('shiki/themes/github-dark.mjs')],
      langs: [
        import('shiki/langs/sql.mjs'),
        // Plain-text "grammar": no patterns → every token unstyled.
        { name: 'text', scopeName: 'source.plain', patterns: [], repository: {} },
      ],
      engine: jsEngine.createJavaScriptRegexEngine({ forgiving: true }),
    }),
  );
  return highlighterPromise;
}

export async function highlightCode(code: string, lang: 'sql' | 'text'): Promise<HighlightLine[]> {
  const highlighter = await getHighlighter();
  const result = highlighter.codeToTokens(code, { lang: lang === 'sql' ? 'sql' : 'text', theme: 'github-dark' });
  return result.tokens.map((line) =>
    line.map((t) => ({ content: t.content, color: t.color, fontStyle: t.fontStyle })),
  );
}

/** Module-level cache so re-mounts don't re-highlight the same snippet. */
const cache = new Map<string, HighlightLine[]>();

export async function highlightCached(code: string, lang: 'sql' | 'text'): Promise<HighlightLine[]> {
  const key = `${lang}:${code}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const lines = await highlightCode(code, lang);
  cache.set(key, lines);
  return lines;
}
