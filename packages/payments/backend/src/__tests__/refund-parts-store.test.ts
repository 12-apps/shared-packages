import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ChargeStore } from '../core/ports';
import type { ChargeSnapshot, MerchantRef, RefundSnapshot } from '../core/types';
import { createMemoryChargeStore } from '../memory';
import { createPrismaChargeStore, type ChargeDelegate } from '../prisma/stores';
import { TENANT } from './fixtures';

/**
 * `ChargeStore.recordRefundPart` in both stores the package ships (FUT-8477):
 * one part counted once, the whole seen by the part that completes it, and two
 * notices at the same moment losing neither.
 */

const TOTAL = 7_100;
const OTHER: MerchantRef = { kind: 'TENANT', id: 'someone-else' };
const PAID: ChargeSnapshot = {
  provider: 'stone',
  providerChargeId: 'ch_1',
  reference: 'order-1',
  status: 'PAID',
  amount: { amountCents: TOTAL, currency: 'BRL' },
  method: 'PIX',
};

const part = (id: string, cents: number, more: Partial<RefundSnapshot> = {}): RefundSnapshot => ({
  provider: 'stone',
  providerChargeId: 'ch_1',
  providerRefundId: id,
  status: 'REFUNDED',
  amount: { amountCents: cents, currency: 'BRL' },
  coverage: 'PART',
  ...more,
});

type Row = Awaited<ReturnType<ChargeDelegate['create']>>;

/**
 * A one-row table. Every read is a copy, and `updateMany` writes only over the
 * `updatedAt` it is given, as SQL does: two calls started together both read
 * the same version, and only one of them can write over it.
 */
function oneRowTable(control: { alwaysMoved?: boolean; takenBy?: string } = {}) {
  const table: { row: Row | null; writes: number } = { row: null, writes: 0 };
  const delegate = {
    findUnique: async ({ where }: { where: { provider_providerChargeId: { providerChargeId: string } } }) =>
      table.row?.providerChargeId === where.provider_providerChargeId.providerChargeId ? { ...table.row } : null,
    create: async ({ data }: { data: object }) => {
      table.row = { ...data, id: 'row_1', createdAt: new Date(0), updatedAt: new Date(0) } as Row;
      return table.row;
    },
    updateMany: async ({ where, data }: { where: { updatedAt: Date }; data: object }) => {
      const { row } = table;
      if (row && control.takenBy) table.row = { ...row, merchantId: control.takenBy, updatedAt: new Date(1) };
      if (!row || control.takenBy || control.alwaysMoved || row.updatedAt.getTime() !== where.updatedAt.getTime()) return { count: 0 };
      table.row = { ...row, ...data, updatedAt: new Date(row.updatedAt.getTime() + 1) };
      table.writes += 1;
      return { count: 1 };
    },
  } as unknown as ChargeDelegate;
  return { delegate, table };
}

const stores: Record<string, () => ChargeStore> = {
  prisma: () => createPrismaChargeStore(oneRowTable().delegate),
  memory: () => createMemoryChargeStore(),
};

async function paidCharge(build: () => ChargeStore) {
  const charges = build();
  await charges.create({ merchant: TENANT, reference: 'order-1', snapshot: PAID });
  return {
    store: charges,
    record: (refund: RefundSnapshot, told?: boolean) => charges.recordRefundPart!(TENANT, refund, { told }),
    /** A status read of the charge that names no exact total, only what is gone at least. */
    read: (status: ChargeSnapshot['status'], returnedAtLeast: ChargeSnapshot['returnedAtLeast']) =>
      charges.upsertByProviderChargeId(TENANT, { ...PAID, status, returnedAtLeast }),
    snapshot: async () => (await charges.findByProviderChargeId('stone', 'ch_1'))?.snapshot,
  };
}

describe.each(Object.entries(stores))('recordRefundPart in the %s store', (_name, build) => {
  it('a part leaves the rest standing', async () => {
    const { record, snapshot } = await paidCharge(build);
    const recorded = await record(part('r1', 1_000));
    expect(recorded?.standing).toEqual({
      capturedCents: TOTAL,
      totalCents: 1_000,
      whole: false,
      told: false,
      uncertain: false,
    });
    expect(recorded?.charge.snapshot).toEqual(await snapshot());
    expect(await snapshot()).toMatchObject({
      status: 'PARTIALLY_REFUNDED',
      amount: { amountCents: TOTAL },
      refundedAmount: { amountCents: 1_000 },
      refundParts: [{ id: 'r1', cents: 1_000, state: 'RETURNED', told: false }],
    });
  });

  it('parts that add up to the whole reverse it at the last one', async () => {
    const { record, snapshot } = await paidCharge(build);
    expect((await record(part('r1', 3_000)))?.standing.whole).toBe(false);
    expect((await record(part('r2', 4_100)))?.standing).toMatchObject({ whole: true, totalCents: TOTAL });
    expect(await snapshot()).toMatchObject({ status: 'REFUNDED', refundedAmount: { amountCents: TOTAL } });
  });

  it('one cent short of the whole is still a part', async () => {
    const { record, snapshot } = await paidCharge(build);
    expect((await record(part('r1', TOTAL - 1)))?.standing.whole).toBe(false);
    expect((await snapshot())?.status).toBe('PARTIALLY_REFUNDED');
  });

  it('a whole refund returns everything', async () => {
    const { record, snapshot } = await paidCharge(build);
    expect((await record(part('ch_1', TOTAL, { coverage: 'WHOLE' })))?.standing).toMatchObject({
      whole: true,
      totalCents: TOTAL,
    });
    expect(await snapshot()).toMatchObject({ status: 'REFUNDED', refundedAmount: { amountCents: TOTAL } });
  });

  it('the same part again adds nothing, and is told once marked', async () => {
    const { record, snapshot } = await paidCharge(build);
    await record(part('r1', 1_000));
    expect((await record(part('r1', 1_000), true))?.standing.told).toBe(true);
    const marked = await snapshot();
    expect((await record(part('r1', 1_000)))?.standing).toMatchObject({ told: true, totalCents: 1_000 });
    expect(await snapshot()).toBe(marked);
  });

  it("another merchant's charge, or an unknown one, records nothing", async () => {
    const { store, record, snapshot } = await paidCharge(build);
    expect(await store.recordRefundPart!(OTHER, part('r1', 1_000))).toBeNull();
    expect(await record(part('r1', 1_000, { providerChargeId: 'ch_unknown' }))).toBeNull();
    expect(await snapshot()).toEqual(PAID);
  });

  it('a refresh naming a smaller total does not lower it, and keeps the parts', async () => {
    const { store, record, snapshot } = await paidCharge(build);
    await record(part('r1', 1_000));
    await record(part('r2', 2_000));
    await store.upsertByProviderChargeId(TENANT, {
      ...PAID,
      status: 'PARTIALLY_REFUNDED',
      refundedAmount: { amountCents: 2_000, currency: 'BRL' },
    });
    expect((await snapshot())?.refundedAmount?.amountCents).toBe(3_000);
    expect((await snapshot())?.refundParts).toHaveLength(2);
  });

  it('a refresh naming a smaller total lowers it to what is recorded as returned, never below', async () => {
    const { store, record, snapshot } = await paidCharge(build);
    const read = (status: ChargeSnapshot['status'], cents: number) =>
      store.upsertByProviderChargeId(TENANT, { ...PAID, status, refundedAmount: { amountCents: cents, currency: 'BRL' } });
    await read('PAID', 2_000);
    await read('PAID', 0);
    expect(await snapshot()).toMatchObject({ status: 'PAID', refundedAmount: { amountCents: 0 } });
    await record(part('r1', 1_000));
    await read('PARTIALLY_REFUNDED', 3_000);
    await read('PARTIALLY_REFUNDED', 1_000);
    expect(await snapshot()).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: { amountCents: 1_000 } });
    await read('PAID', 0);
    expect(await snapshot()).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: { amountCents: 1_000 } });
  });

  describe('a read that shows money gone', () => {
    const own = part('own', 1_500, { status: 'PENDING' });
    type Case = [string, RefundSnapshot[], NonNullable<ChargeSnapshot['returnedAtLeast']>, number];

    it.each<Case>([
      ['raises the figure to it', [part('r1', 2_000)], { cents: 3_000 }, 3_000],
      ['adds the refund it names to the parts', [part('r1', 2_000)], { cents: 1_000, refund: { id: 'r2', cents: 1_000 } }, 3_000],
      ['adds nothing for a part already stored', [part('r1', 2_000), part('r2', 1_000)], { cents: 1_000, refund: { id: 'r2', cents: 1_000 } }, 3_000],
      ['counts our own part still on its way', [part('r1', 2_000), own], { cents: 2_000 }, 3_500],
      ['never lowers it', [part('r1', 1_000, { returnedAtLeastCents: 2_000 })], { cents: 500 }, 2_000],
      ['never passes the charge', [part('r1', 2_000)], { cents: TOTAL + 1 }, TOTAL],
    ])('%s', async (_name, parts, gone, expected) => {
      const row = await paidCharge(build);
      for (const each of parts) await row.record(each);
      await row.read('PARTIALLY_REFUNDED', gone);
      const stored = await row.snapshot();
      expect(stored).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: { amountCents: expected } });
      expect(stored?.refundParts).toHaveLength(parts.length);
    });

    it('gives no figure to a row with no part back, and is never stored', async () => {
      const h = await paidCharge(build);
      await h.record(own);
      await h.read('PARTIALLY_REFUNDED', { cents: 3_000 });
      const stored = await h.snapshot();
      expect(stored?.status).toBe('PARTIALLY_REFUNDED');
      expect(stored).not.toHaveProperty('refundedAmount');
      expect(stored).not.toHaveProperty('returnedAtLeast');
    });

    it('that still reads PAID changes nothing', async () => {
      const h = await paidCharge(build);
      await h.record(part('r1', 2_000));
      const before = await h.snapshot();
      await h.read('PAID', { cents: 3_000 });
      expect(await h.snapshot()).toEqual(before);
    });

    it('leaves what the host is told to the notices: the lost part is told late, at the right total', async () => {
      const h = await paidCharge(build);
      await h.record(part('r1', 2_000), true);
      await h.read('PARTIALLY_REFUNDED', { cents: 4_000 });
      expect((await h.record(part('r2', 500)))?.standing).toMatchObject({ told: false, totalCents: 2_500 });
      expect((await h.record(part('r3', 1_500)))?.standing).toMatchObject({ told: false, totalCents: 4_000 });
      expect((await h.record(part('r3', 1_500), true))?.standing.totalCents).toBe(4_000);
      expect((await h.record(part('r3', 1_500)))?.standing.told).toBe(true);
      expect((await h.snapshot())?.refundedAmount?.amountCents).toBe(4_000);
    });

    it('twice keeps the total the notices proved before the first', async () => {
      const h = await paidCharge(build);
      await h.record(part('r1', 2_000));
      await h.read('PARTIALLY_REFUNDED', { cents: 3_000 });
      await h.read('PARTIALLY_REFUNDED', { cents: 4_000 });
      expect((await h.record(part('r1', 2_000)))?.standing.totalCents).toBe(2_000);
    });

    it('does not hide a larger total that a known part comes back with', async () => {
      const h = await paidCharge(build);
      await h.record(part('r1', 2_000));
      await h.read('PARTIALLY_REFUNDED', { cents: 4_000 });
      await h.record(part('r1', 2_000, { returnedAtLeastCents: 3_000 }));
      expect((await h.record(part('r1', 2_000)))?.standing.totalCents).toBe(3_000);
    });

    it('never makes the charge whole by itself: only parts proven back do', async () => {
      const h = await paidCharge(build);
      await h.record(part('r1', 2_000));
      await h.read('PARTIALLY_REFUNDED', { cents: TOTAL });
      expect((await h.record(part('r2', 100)))?.standing).toMatchObject({ whole: false, totalCents: 2_100 });
      expect((await h.snapshot())?.status).toBe('PARTIALLY_REFUNDED');
      expect((await h.record(part('r3', 5_000)))?.standing).toMatchObject({ whole: true, totalCents: TOTAL });
      expect((await h.snapshot())?.status).toBe('REFUNDED');
    });
  });

  describe('while our own part is still on its way', () => {
    const own = (id: string, more: Partial<RefundSnapshot> = {}) => part(id, 1_500, { status: 'PENDING', ...more });
    /** Another part's notice: its figure may hold ours. */
    const other = (id: string, cents: number, figure: number) => part(id, cents, { returnedAtLeastCents: figure });

    it('the figure of a notice does not count it; ours adds up once it is back', async () => {
      const h = await paidCharge(build);
      await h.record(own('own'), true);
      expect((await h.record(other('r2', 500, 2_000)))?.standing).toMatchObject({ totalCents: 500, uncertain: false });
      expect((await h.snapshot())?.refundedAmount?.amountCents).toBe(500);
      const settled = own('own', { status: 'REFUNDED', returnedAtLeastCents: 2_000 });
      expect((await h.record(settled))?.standing).toMatchObject({ told: true, totalCents: 2_000 });
      expect((await h.record(settled))?.standing.totalCents).toBe(2_000);
      expect((await h.snapshot())?.refundedAmount?.amountCents).toBe(2_000);
    });

    it('nothing of it is left when it fails', async () => {
      const h = await paidCharge(build);
      await h.record(own('own'), true);
      await h.record(other('r2', 500, 2_000));
      await h.record(own('own', { status: 'FAILED' }));
      expect(await h.snapshot()).toMatchObject({
        refundedAmount: { amountCents: 500 },
        refundParts: [{ id: 'r2', cents: 500 }],
      });
    });

    it('a whole made only by counting it is not whole', async () => {
      const h = await paidCharge(build);
      await h.record(own('own'), true);
      expect((await h.record(other('r2', TOTAL - 1_500, TOTAL)))?.standing.whole).toBe(false);
      expect((await h.snapshot())?.status).toBe('PARTIALLY_REFUNDED');
    });

    it.each([
      ['a larger figure than ours', [own('ch_1')], 2_000],
      ['any figure, when two of ours are on their way', [own('own'), own('own2')], 1_000],
    ])('a notice with no id and %s sets nothing, and is told as uncertain', async (_name, ours, figure) => {
      const row = await paidCharge(build);
      for (const each of ours) await row.record(each, true);
      const before = await row.snapshot();
      const told = await row.record(other('ch_1', figure, figure));
      expect(told?.standing).toMatchObject({ whole: false, told: false, uncertain: true, totalCents: 0 });
      expect(await row.snapshot()).toEqual(before);
      expect((await row.snapshot())?.status).toBe('PAID');
    });

    it('a notice with no id keeps the total already proven, and the next read decides', async () => {
      const h = await paidCharge(build);
      await h.record(other('ch_1', 500, 500), true);
      await h.record(own('ch_1'), true);
      expect((await h.record(other('ch_1', 2_000, 2_000)))?.standing).toMatchObject({ totalCents: 500, uncertain: true });
      expect((await h.snapshot())?.refundedAmount?.amountCents).toBe(500);
      await h.read('PARTIALLY_REFUNDED', { cents: 2_000 });
      expect((await h.snapshot())?.refundedAmount?.amountCents).toBe(2_000);
      expect((await h.record(other('ch_1', 2_500, 2_500)))?.standing).toMatchObject({ totalCents: 500, uncertain: true });
    });

    it('a notice with no id and no more than ours says for itself what is back', async () => {
      const h = await paidCharge(build);
      await h.record(own('ch_1'), true);
      expect((await h.record(other('ch_1', 1_500, 1_500)))?.standing.totalCents).toBe(1_500);
      expect(await h.snapshot()).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: { amountCents: 1_500 } });
    });

    it('a notice with no id after the whole leaves it whole', async () => {
      const h = await paidCharge(build);
      await h.record(own('ch_1'), true);
      await h.record(part('ch_1', TOTAL, { coverage: 'WHOLE' }));
      expect((await h.record(other('ch_1', 2_000, 2_000)))?.standing).toMatchObject({ whole: true, totalCents: TOTAL });
    });
  });

  it('two different parts at once: both are counted', async () => {
    const { record, snapshot } = await paidCharge(build);
    const both = await Promise.all([record(part('r1', 3_000)), record(part('r2', 4_100))]);
    expect(both.filter((each) => each?.standing.whole)).toHaveLength(1);
    expect(await snapshot()).toMatchObject({ status: 'REFUNDED', refundedAmount: { amountCents: TOTAL } });
  });

  it('the same part twice at once is counted once', async () => {
    const { record, snapshot } = await paidCharge(build);
    await Promise.all([record(part('r1', 1_000)), record(part('r1', 1_000))]);
    expect((await snapshot())?.refundParts).toHaveLength(1);
    expect((await snapshot())?.refundedAmount?.amountCents).toBe(1_000);
  });
});

describe('recordRefundPart over Prisma', () => {
  it('keeps the status column in step with the snapshot', async () => {
    const { delegate, table } = oneRowTable();
    const { record } = await paidCharge(() => createPrismaChargeStore(delegate));
    await record(part('r1', 1_000));
    expect(table.row).toMatchObject({ status: 'PARTIALLY_REFUNDED', amountCents: TOTAL });
  });

  it('a repeat writes nothing', async () => {
    const { delegate, table } = oneRowTable();
    const { record } = await paidCharge(() => createPrismaChargeStore(delegate));
    await record(part('r1', 1_000));
    await record(part('r1', 1_000));
    expect(table.writes).toBe(1);
  });

  it('a row that never stops changing fails loudly, so the notice is retried', async () => {
    const { delegate } = oneRowTable({ alwaysMoved: true });
    const { record } = await paidCharge(() => createPrismaChargeStore(delegate));
    await expect(record(part('r1', 1_000))).rejects.toMatchObject({ name: 'ChargeWriteContention' });
  });

  it('a row that passed to another merchant between two tries records nothing', async () => {
    const { delegate } = oneRowTable({ takenBy: OTHER.id });
    const { record } = await paidCharge(() => createPrismaChargeStore(delegate));
    expect(await record(part('r1', 1_000))).toBeNull();
  });
});

describe('recordRefundPart in memory', () => {
  afterEach(() => vi.useRealTimers());

  it('moves the row version when it writes, and not on a repeat', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000 });
    const { store, record } = await paidCharge(() => createMemoryChargeStore());
    const versionAt = async (now: number) => {
      vi.setSystemTime(now);
      await record(part('r1', 1_000));
      return (await store.findByProviderChargeId('stone', 'ch_1'))?.updatedAt.getTime();
    };
    expect(await versionAt(2_000)).toBe(2_000);
    expect(await versionAt(3_000)).toBe(2_000);
  });
});
