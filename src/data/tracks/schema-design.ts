import type { Track } from '../types';
import { heapVsClustered } from './heap-vs-clustered';
import { rowLayout } from './row-layout';

/**
 * Track 1 — Schema Design & Storage Foundations.
 * Planned expansions: normalization (1NF–BCNF), anomalies, surrogate vs
 * natural keys — see README roadmap.
 */
export const schemaDesign: Track = {
  id: 'schema-design',
  title: 'Schema Design & Storage Foundations',
  summary:
    'How rows physically live: heap vs clustered storage, keys, types and alignment — the layer every other lesson stands on.',
  courses: [
    {
      id: 'storage-foundations',
      title: 'Heap vs Clustered: Where Rows Live',
      track: 'schema-design',
      blurb: 'Compare heap-plus-index storage with clustered layouts and pick primary keys deliberately.',
      motif: 'page',
      chapters: [
        {
          id: 'ch-storage',
          title: 'Storage Layouts',
          lessons: [heapVsClustered, rowLayout],
        },
      ],
    },
  ],
};
