// @vitest-environment node
/**
 * `prunableRanges` — the batched form of `prunableRange`, held to the single
 * call's answers. The invariant is the same as the watermark tests': a row is
 * prunable only when it was written AFTER the tenant's current window took
 * effect and has aged past it. The batch must never answer more generously than
 * one call per tenant would.
 */
import { describe, expect, it, vi } from 'vitest';

import { createEntitlements } from '../../core/engine';
import { definePlans } from '../../core/plans';
import { defineFeatures } from '../../core/registry';
import { createMemorySource } from '../../memory';
import { createRetention, type RetentionWatermarkBatchDb, type RetentionWatermarkRow } from '../retention';

const FEATURES = defineFeatures({
  'readings.retention_days': { kind: 'quota', onRevoke: 'readonly' },
} as const);

const PLANS = definePlans(FEATURES, {
  free: { entitlements: { 'readings.retention_days': 30 } },
} as const);

const FEATURE = 'readings.retention_days';
const DAY = 24 * 60 * 60 * 1000;

interface Seed {
  clientId: string;
  feature: string;
  windowDays: number;
  since: Date;
}

/**
 * An in-memory watermark table with the Prisma-shaped surface the module
 * uses, single and batched. Every op is counted, so a test can say how many
 * statements a batch sent.
 */
function fakeWatermarks(seed: Seed[] = []) {
  const rows = new Map<string, Seed>(seed.map((row) => [`${row.clientId}|${row.feature}`, { ...row }]));
  const calls = { findUnique: 0, create: 0, update: 0, findMany: 0, createMany: 0, updateMany: 0 };
  const key = (clientId: string, feature: string): string => `${clientId}|${feature}`;
  const db: RetentionWatermarkBatchDb = {
    retentionWatermark: {
      async findUnique({ where }) {
        calls.findUnique += 1;
        const row = rows.get(key(where.clientId_feature.clientId, where.clientId_feature.feature));
        return row ? { windowDays: row.windowDays, since: row.since } : null;
      },
      async create({ data }) {
        calls.create += 1;
        rows.set(key(data.clientId, data.feature), { ...data });
      },
      async update({ where, data }) {
        calls.update += 1;
        const k = key(where.clientId_feature.clientId, where.clientId_feature.feature);
        const row = rows.get(k);
        if (row) rows.set(k, { ...row, ...data });
      },
      async findMany({ where }) {
        calls.findMany += 1;
        return [...rows.values()]
          .filter((row) => where.clientId.in.includes(row.clientId) && row.feature === where.feature)
          .map((row) => ({ clientId: row.clientId, windowDays: row.windowDays, since: row.since }));
      },
      async createMany({ data, skipDuplicates }) {
        calls.createMany += 1;
        for (const row of data) {
          const k = key(row.clientId, row.feature);
          if (skipDuplicates && rows.has(k)) continue;
          rows.set(k, { ...row });
        }
      },
      async updateMany({ where, data }) {
        calls.updateMany += 1;
        for (const row of rows.values()) {
          if (where.clientId.in.includes(row.clientId) && row.feature === where.feature) {
            Object.assign(row, data);
          }
        }
      },
    },
  };
  return { db, calls, rows };
}

function retentionOver(getDb: () => RetentionWatermarkBatchDb) {
  return createRetention({
    engine: createEntitlements({
      features: FEATURES,
      plans: PLANS,
      source: createMemorySource<(typeof FEATURES.list)[number]>(),
    }),
    features: FEATURES,
    retentionFeatures: [FEATURE],
    getDb,
  });
}

/** A fixed instant per test; a shared module-level clock is order dependence. */
function anchor(): Date {
  return new Date('2026-07-30T12:00:00Z');
}

describe('prunableRanges', () => {
  it('answers each tenant exactly as one prunableRange call per tenant would', async () => {
    const now = anchor();
    const seed: Seed[] = [
      // Same window, aged past it: prunable from its own `since`.
      { clientId: 'old-window', feature: FEATURE, windowDays: 30, since: new Date(now.getTime() - 60 * DAY) },
      // Same window, but the window only just took effect: nothing aged yet.
      { clientId: 'new-window', feature: FEATURE, windowDays: 30, since: new Date(now.getTime() - 2 * DAY) },
      // Window changed (shortened): `since` resets to now, nothing prunable yet.
      { clientId: 'changed', feature: FEATURE, windowDays: 90, since: new Date(now.getTime() - 200 * DAY) },
    ];
    const tenants = ['old-window', 'new-window', 'changed', 'fresh'];

    const single = fakeWatermarks(seed);
    const singleRetention = retentionOver(() => single.db);
    const expected = new Map<string, unknown>();
    for (const tenantId of tenants) {
      expected.set(tenantId, await singleRetention.prunableRange(tenantId, FEATURE, 30, now));
    }

    const batched = fakeWatermarks(seed);
    const answers = await retentionOver(() => batched.db).prunableRanges(tenants, FEATURE, 30, now);

    for (const tenantId of tenants) {
      expect(answers.get(tenantId)).toEqual(expected.get(tenantId));
    }
    // And the stored watermarks end up identical, so the NEXT sweep agrees too.
    expect([...batched.rows.values()]).toEqual([...single.rows.values()]);
  });

  it('reads once and writes at most twice, however many tenants there are', async () => {
    const now = anchor();
    const seed: Seed[] = Array.from({ length: 50 }, (_, index) => ({
      clientId: `store-${index}`,
      feature: FEATURE,
      windowDays: index % 2 === 0 ? 30 : 7,
      since: new Date(now.getTime() - 100 * DAY),
    }));
    const tenants = [...seed.map((row) => row.clientId), 'store-new-1', 'store-new-2'];
    const store = fakeWatermarks(seed);

    await retentionOver(() => store.db).prunableRanges(tenants, FEATURE, 30, now);

    expect(store.calls.findMany).toBe(1);
    expect(store.calls.createMany).toBe(1);
    expect(store.calls.updateMany).toBe(1);
    expect(store.calls.findUnique + store.calls.create + store.calls.update).toBe(0);
  });

  it('a window change resets the range to now for every tenant that changed', async () => {
    const now = anchor();
    const store = fakeWatermarks([
      { clientId: 'shrunk', feature: FEATURE, windowDays: 90, since: new Date(now.getTime() - 400 * DAY) },
    ]);

    const answers = await retentionOver(() => store.db).prunableRanges(['shrunk'], FEATURE, 30, now);

    expect(answers.get('shrunk')).toBeNull();
    expect(store.rows.get(`shrunk|${FEATURE}`)).toMatchObject({ windowDays: 30, since: now });
  });

  it('answers null for every tenant, without touching the db, for a non-positive window', async () => {
    const now = anchor();
    const getDb = vi.fn(() => fakeWatermarks().db);

    const answers = await retentionOver(getDb).prunableRanges(['a', 'b'], FEATURE, 0, now);

    expect(answers.get('a')).toBeNull();
    expect(answers.get('b')).toBeNull();
    expect(getDb).not.toHaveBeenCalled();
  });

  it('answers each tenant once when the list repeats a tenant', async () => {
    const now = anchor();
    const store = fakeWatermarks();

    const answers = await retentionOver(() => store.db).prunableRanges(['dup', 'dup'], FEATURE, 30, now);

    expect([...answers.keys()]).toEqual(['dup']);
    expect(store.calls.createMany).toBe(1);
  });

  it('sends no statement for an empty list', async () => {
    const store = fakeWatermarks();

    const answers = await retentionOver(() => store.db).prunableRanges([], FEATURE, 30, anchor());

    expect(answers.size).toBe(0);
    expect(store.calls.findMany + store.calls.createMany + store.calls.updateMany).toBe(0);
  });

  it('refuses a key that is not a retention quota', async () => {
    const store = fakeWatermarks();

    await expect(
      retentionOver(() => store.db).prunableRanges(['a'], 'stations.online', 30, anchor()),
    ).rejects.toThrow(/not a retention quota/);
  });

  it('throws, rather than looping, when the host client has no batch ops', async () => {
    const single: { retentionWatermark: Omit<RetentionWatermarkBatchDb['retentionWatermark'], 'findMany' | 'createMany' | 'updateMany'> } = {
      retentionWatermark: {
        async findUnique(): Promise<RetentionWatermarkRow | null> {
          return null;
        },
        async create() {},
        async update() {},
      },
    };
    const retention = retentionOver(() => single as unknown as RetentionWatermarkBatchDb);

    await expect(retention.prunableRanges(['a'], FEATURE, 30, anchor())).rejects.toThrow(/batch watermark ops/);
  });
});
