import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router-dom';
import { DiagramPlayer } from '../src/components/diagram/DiagramPlayer';
import { LessonView } from '../src/components/features/LessonView';
import { SearchPalette } from '../src/components/features/SearchPalette';
import { lessonById } from './helpers';
import type { PlaybackSpeed } from '../src/hooks/useStepPlayer';

/**
 * Gate V5 — Accessibility: no critical/serious axe violations on the player,
 * the lesson surface, or the search palette (jsdom-level axe run).
 */

async function expectNoSeriousViolations(container: HTMLElement, label: string): Promise<void> {
  const result = await axe.run(container, { resultTypes: ['violations'] });
  const serious = result.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  const summary = serious
    .map((v) => `${v.id}: ${v.nodes.length} node(s)`)
    .join(', ');
  expect(summary || `no critical/serious violations (${label})`).toBe(
    `no critical/serious violations (${label})`,
  );
}

const noop = (): void => {};
const noopSpeed = (_s: PlaybackSpeed): void => {};

describe('accessibility (V5)', () => {
  it('DiagramPlayer has no critical/serious axe violations', async () => {
    const lesson = lessonById('btree-split');
    expect(lesson).toBeTruthy();
    if (!lesson) return;
    const { container, unmount } = render(
      <DiagramPlayer
        lesson={lesson}
        stepIndex={3}
        playing={false}
        speed={1}
        onPlayPause={noop}
        onStepBy={noop}
        onRestart={noop}
        onSeek={noop}
        onSpeed={noopSpeed}
      />,
    );
    await expectNoSeriousViolations(container, 'DiagramPlayer');
    unmount();
  });

  it('LessonView has no critical/serious axe violations', async () => {
    const lesson = lessonById('deadlock-cycle');
    expect(lesson).toBeTruthy();
    if (!lesson) return;
    const { container, unmount } = render(
      <MemoryRouter>
        <LessonView lesson={lesson} initialStep={0} outOfRangeStep={false} />
      </MemoryRouter>,
    );
    await expectNoSeriousViolations(container, 'LessonView');
    unmount();
  });

  it('SearchPalette (open) has no critical/serious axe violations', async () => {
    const { container, unmount } = render(
      <MemoryRouter>
        <SearchPalette open onClose={noop} />
      </MemoryRouter>,
    );
    await expectNoSeriousViolations(container, 'SearchPalette');
    unmount();
  });
});
