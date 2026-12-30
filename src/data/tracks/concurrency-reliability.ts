import type { Track } from '../types';
import { deadlockCycle } from './deadlock-cycle';
import { mvccVisibility } from './mvcc-visibility';
import { isolationAnomalies } from './isolation-anomalies';
import { writeSkewSsi } from './write-skew-ssi';
import { walRecovery } from './wal-recovery';
import { bufferPool } from './buffer-pool';

/**
 * Track 3 — Concurrency & Reliability.
 * Planned expansions: SSI internals in more depth, replication and
 * failover — see README roadmap.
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
        {
          id: 'ch-isolation',
          title: 'Isolation Levels & Anomalies',
          lessons: [isolationAnomalies, writeSkewSsi],
        },
        {
          id: 'ch-recovery',
          title: 'Buffers, WAL & Crash Recovery',
          lessons: [walRecovery, bufferPool],
        },
      ],
    },
  ],
};
