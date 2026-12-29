import { useCallback, useEffect, useState } from 'react';

export type PlaybackSpeed = 0.5 | 1 | 2;

const BASE_STEP_MS = 2400;

function clampStep(i: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, i));
}

/**
 * Deterministic step player: play/pause with speed, stepping, restart.
 * The timer auto-pauses on the final step via a pure effect.
 */
export function useStepPlayer(totalSteps: number, initialStep: number) {
  const [index, setIndex] = useState(() => clampStep(initialStep, totalSteps));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);

  useEffect(() => {
    setIndex((i) => clampStep(i, totalSteps));
  }, [totalSteps]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i >= totalSteps - 1 ? i : i + 1));
    }, BASE_STEP_MS / speed);
    return () => window.clearInterval(id);
  }, [playing, speed, totalSteps]);

  useEffect(() => {
    if (playing && index >= totalSteps - 1 && totalSteps > 0) setPlaying(false);
  }, [playing, index, totalSteps]);

  const play = useCallback(() => setPlaying(true), []);
  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => setPlaying((p) => !p), []);
  const stepBy = useCallback(
    (delta: number) => {
      setPlaying(false);
      setIndex((i) => clampStep(i + delta, totalSteps));
    },
    [totalSteps],
  );
  const restart = useCallback(() => {
    setPlaying(false);
    setIndex(0);
  }, []);
  const goTo = useCallback((i: number) => setIndex(clampStep(i, totalSteps)), [totalSteps]);
  const cycleSpeed = useCallback(() => {
    setSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 2 : 0.5));
  }, []);

  return { index, playing, speed, setSpeed, play, pause, toggle, stepBy, restart, goTo, cycleSpeed };
}
