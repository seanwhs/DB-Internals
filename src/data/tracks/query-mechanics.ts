import type { Track } from '../types';
import { btreeSplit } from './btree-split';
import { joinSpill } from './join-spill';
import { indexOnlyScan } from './index-only-scan';
import { plannerStats } from './planner-stats';

/** Track 2 — Query Mechanics & Indexing (4 chapters of 1 course). */
export const queryMechanics: Track = {
  id: 'query-mechanics',
  title: 'Query Mechanics & Indexing',
  summary:
    'What the executor really does: B-tree page splits, index-only scans, join algorithms, sorts and disk spills — with every I/O accounted for.',
  courses: [
    {
      id: 'execution-internals',
      title: 'Execution Internals: Trees, Joins & Spills',
      track: 'query-mechanics',
      blurb: 'Watch the executor split pages, batch joins to disk and pay for every I/O.',
      motif: 'tree',
      chapters: [
        {
          id: 'ch-btrees',
          title: 'B-Trees & Covering Access',
          lessons: [btreeSplit, indexOnlyScan],
        },
        {
          id: 'ch-joins',
          title: 'Join Execution & Spills',
          lessons: [joinSpill],
        },
        {
          id: 'ch-planner',
          title: 'The Planner\u2019s Evidence',
          lessons: [plannerStats],
        },
      ],
    },
  ],
};
