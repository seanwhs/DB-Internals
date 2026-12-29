import type { Track } from '../types';
import { deadlockCycle } from './deadlock-cycle';
import { mvccVisibility } from './mvcc-visibility';

/**
 * Track 3 — Concurrency & Reliability.
 * Planned expansions: isolation levels in depth (phantoms, write skew, SSI),
 * WAL & checkpointing, ARIES crash recovery — see README roadmap.
 */
export const concurrencyReliability: Track = {
  id: 'concurrency-reliability',
  title: 'Concurrency & Reliability',
  summary:
    'Locks, snapshots, MVCC visibility and what happens between WAL append and commit — concurrency without hand-waving.',
  courses: [
    {
      id: 'locks-and-recovery',
      title: 'Locks, Snapshots & Recovery',
      track: 'concurrency-reliability',
      blurb: 'Trace lock cycles, snapshot visibility and WAL-ordered durability step by step.',
      motif: 'lock',
      chapters: [
        {
          id: 'ch-concurrency',
          title: 'Concurrency Control',
          lessons: [deadlockCycle, mvccVisibility],
        },
      ],
    },
  ],
};
