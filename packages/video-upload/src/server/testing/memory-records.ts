import type { VideoRecord, VideoRecords } from '../ports';

interface Row {
  record: VideoRecord;
  createdAt: Date;
}

/** The records port over a `Map`, with what a test needs to look inside. */
export interface MemoryVideoRecords extends VideoRecords {
  /** Every row, in insertion order. */
  all(): VideoRecord[];
}

/**
 * The records contract, in memory. Each method reads and writes with no `await`
 * between, which is what a database needs a lock or a conditional `UPDATE` for.
 */
export function createMemoryVideoRecords(now: () => Date = () => new Date()): MemoryVideoRecords {
  const rows = new Map<string, Row>();
  const active = (scope: string): number =>
    [...rows.values()].filter(({ record }) => record.scope === scope && record.state.status !== 'failed')
      .length;
  return {
    async create(record, { maxPerScope }) {
      if (active(record.scope) >= maxPerScope) return 'scope_full';
      rows.set(record.videoKey, {
        record: { ...record, state: { status: 'processing' } },
        createdAt: now(),
      });
      return 'created';
    },
    get: async (videoKey) => rows.get(videoKey)?.record ?? null,
    async update(videoKey, state) {
      const row = rows.get(videoKey);
      if (row?.record.state.status !== 'processing') return false;
      rows.set(videoKey, { ...row, record: { ...row.record, state } });
      return true;
    },
    async retire(videoKey) {
      const row = rows.get(videoKey);
      if (!row || row.record.state.status === 'failed') return;
      const state = { status: 'failed', reason: 'conversion_failed' } as const;
      rows.set(videoKey, { ...row, record: { ...row.record, state } });
    },
    countActive: async (scope) => active(scope),
    listStale: async (before) =>
      [...rows.values()].filter(({ createdAt }) => createdAt < before).map(({ record }) => record),
    async remove(videoKey) {
      rows.delete(videoKey);
    },
    all: () => [...rows.values()].map(({ record }) => record),
  };
}
