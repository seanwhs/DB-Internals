import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { SceneRenderer } from '../src/components/diagram/SceneRenderer';
import { btreeSplitScenes } from '../src/data/scenes/btree';

/**
 * Gate V10 — Reduced motion: under prefers-reduced-motion: reduce the app
 * flags reduced motion (instant state swaps) and the stylesheet collapses
 * every transition/animation to 0ms.
 */
describe('reduced motion (V10)', () => {
  it('SceneRenderer exposes data-reduced-motion="true" when the media query matches', () => {
    const realMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string): MediaQueryList => {
      const base = realMatchMedia(query);
      const reduced = query.includes('prefers-reduced-motion') && query.includes('reduce');
      return {
        ...base,
        matches: reduced,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
      } as MediaQueryList;
    }) as typeof window.matchMedia;
    try {
      const { container } = render(
        <SceneRenderer scene={btreeSplitScenes[3]} title="Reduced motion smoke test" />,
      );
      const wrapper = container.firstElementChild as HTMLElement | null;
      expect(wrapper?.getAttribute('data-reduced-motion')).toBe('true');
    } finally {
      window.matchMedia = realMatchMedia;
      vi.restoreAllMocks();
    }
  });

  it('index.css collapses all transitions and animations to 0ms under the media query', () => {
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    const blockStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const block = css.slice(blockStart, css.indexOf('}', css.indexOf('transition-duration', blockStart)));
    expect(block).toContain('transition-duration: 0ms');
    expect(block).toContain('animation-duration: 0ms');
    expect(css).toContain('.scene-pulse {\n    animation: none !important;');
  });
});
