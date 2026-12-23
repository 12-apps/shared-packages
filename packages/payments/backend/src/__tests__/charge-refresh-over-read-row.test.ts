import { describe, expect, it, vi } from 'vitest';

import { refreshOneCharge } from '../core/charge-refresh';
import type { ChargeStore, StoredCharge } from '../core/ports';
import type { PaymentProviderAdapter } from '../core/provider';
import type { ChargeSnapshot, MerchantRef, ResolvedCredentials } from '../core/types';
import { defineProviders } from '../core/registry';
import { createMemoryChargeStore } from '../memory';
import { createPrismaChargeStore, type ChargeDelegate } from '../prisma/stores';
import { TENANT } from './fixtures';

/**
 * FUT-8058: a caller that has just read the charge from this store hands the row over, and the refresh reads it no more.
 * The provider is asked every time, and a row that moved in between is read again and merged.
 */

const brl = (amountCents: number) => ({ amountCents, currency: 'BRL' as const });

const PAID: ChargeSnapshot = {
  provider: 'hosted',
  providerChargeId: 'CH',
  reference: 'order-1',
  status: 'PAID',
  amount: { amountCents: 7100, currency: 'BRL' },
  method: 'CARD',
  refundedAmount: brl(0),
  settlementHints: { orderId: 'CH' },
};
const OTHER: MerchantRef = { kind: 'TENANT', id: 'someone-else' };
const AT = new Date('2026-12-23T12:00:00.000Z');

type Row = Parameters<ChargeDelegate['create']>[0]['data'] & { id: string; createdAt: Date; updatedAt: Date };

/** A one-table delegate that notes every statement, checks and writes in one step, and moves `updatedAt` as Prisma does. */
function world() {
  const rows: Row[] = [];
  const statements: string[] = [];
  const delegate = {
    findUnique: async ({ where }: { where: { provider_providerChargeId: { provider: string; providerChargeId: string } } }) => {
      const key = where.provider_providerChargeId;
      statements.push(`read ${key.providerChargeId}`);
      const row = rows.find((r) => r.provider === key.provider && r.providerChargeId === key.providerChargeId);
      return row ? { ...row } : null;
    },
    create: async ({ data }: { data: Row }) => {
      rows.push({ ...data, id: `row_${rows.length + 1}`, createdAt: AT, updatedAt: AT });
      return rows.at(-1);
    },
    updateMany: async ({ where, data }: { where: { id: string; updatedAt: Date }; data: Partial<Row> }) => {
      statements.push('write');
      const row = rows.find((r) => r.id === where.id && r.updatedAt.getTime() === where.updatedAt.getTime());
      if (row) Object.assign(row, data, { updatedAt: new Date(row.updatedAt.getTime() + 1) });
      return { count: row ? 1 : 0 };
    },
  } as unknown as ChargeDelegate;
  const charges = createPrismaChargeStore(delegate);
  const getCharge = vi.fn<PaymentProviderAdapter['getCharge']>();
  const adapter = { name: 'hosted', getCharge } as unknown as PaymentProviderAdapter;
  const providers = defineProviders({});
  const resolve = async () => ({ adapter, creds: {} as ResolvedCredentials });
  const refresh = (merchant: MerchantRef, stored?: StoredCharge, store: ChargeStore = charges) =>
    refreshOneCharge({ providers, charges: store }, resolve, merchant, 'hosted', 'CH', undefined, { stored });
  /** The row as a caller reads it, with the count of statements started over. */
  const seed = async (snapshot = PAID): Promise<StoredCharge> => {
    await charges.create({ merchant: TENANT, reference: 'order-1', snapshot });
    const row = await charges.findByProviderChargeId('hosted', snapshot.providerChargeId);
    if (!row) throw new Error('the charge was not stored');
    statements.length = 0;
    return row;
  };
  return { rows, statements, charges, getCharge, refresh, seed };
}

describe('refreshing a charge the caller has just read', () => {
  it('asks the provider and writes, with no read of the row', async () => {
    const w = world();
    const row = await w.seed();
    w.getCharge.mockResolvedValue({ ...PAID, refundedAmount: brl(2900) });

    const answer = await w.refresh(TENANT, row);

    expect(answer.refundedAmount).toEqual(brl(2900));
    expect(w.statements).toEqual(['write']);
    expect(w.rows[0]?.snapshot).toMatchObject({ status: 'PAID', refundedAmount: brl(2900) });
  });

  it('asks the provider on every call, whatever the row says', async () => {
    const w = world();
    const row = await w.seed();
    w.getCharge.mockResolvedValue(PAID);

    await w.refresh(TENANT, row);
    await w.refresh(TENANT, row);

    expect(w.getCharge).toHaveBeenCalledTimes(2);
  });

  it("passes the provider the hints of the caller's row", async () => {
    const w = world();
    const row = await w.seed({ ...PAID, settlementHints: { orderId: 'CH', slug: 'inv-1' } });
    w.getCharge.mockResolvedValue(PAID);

    await w.refresh(TENANT, row);

    expect(w.getCharge.mock.calls[0]?.[2]).toMatchObject({ slug: 'inv-1' });
  });

  it('reads the row again and merges when it moved after the caller read it', async () => {
    const w = world();
    const row = await w.seed();
    await w.charges.upsertByProviderChargeId(TENANT, { ...PAID, settlementHints: { orderId: 'CH', slug: 'learned-since' } });
    w.statements.length = 0;
    w.getCharge.mockResolvedValue({ ...PAID, refundedAmount: brl(2900) });

    await w.refresh(TENANT, row);

    expect(w.statements).toEqual(['write', 'read CH', 'write']);
    expect(w.rows[0]?.snapshot).toMatchObject({ refundedAmount: brl(2900), settlementHints: { slug: 'learned-since' } });
  });

  it('never takes back a status that landed after the caller read the row', async () => {
    const w = world();
    const row = await w.seed();
    await w.charges.upsertByProviderChargeId(TENANT, { ...PAID, status: 'REFUNDED', refundedAmount: brl(7100) });
    w.getCharge.mockResolvedValue(PAID);

    await w.refresh(TENANT, row);

    expect(w.rows[0]).toMatchObject({ status: 'REFUNDED', snapshot: { status: 'REFUNDED', refundedAmount: brl(7100) } });
  });

  it.each<[string, Partial<StoredCharge>]>([
    ['another merchant', { merchant: OTHER }],
    ['another kind of merchant', { merchant: { ...TENANT, kind: 'PLATFORM' } as MerchantRef }],
    ['another charge', { providerChargeId: 'ELSE' }],
    ['another provider', { provider: 'someone' as StoredCharge['provider'] }],
  ])('reads the row itself when the one handed over names %s', async (_what, over) => {
    const w = world();
    const row = await w.seed();
    w.getCharge.mockResolvedValue({ ...PAID, refundedAmount: brl(2900) });

    await w.refresh(TENANT, { ...row, ...over });

    expect(w.statements).toEqual(['read CH', 'read CH', 'write', 'read CH']);
    expect(w.rows[0]?.snapshot).toMatchObject({ refundedAmount: brl(2900) });
  });

  it('looks the row up when the provider answers with another charge id, and re-keys it', async () => {
    const w = world();
    const row = await w.seed();
    w.getCharge.mockResolvedValue({ ...PAID, providerChargeId: 'REAL', settlementHints: { orderId: 'CH' } });

    await w.refresh(TENANT, row);

    expect(w.statements[0]).toBe('read REAL');
    expect(w.rows).toHaveLength(1);
    expect(w.rows[0]?.providerChargeId).toBe('REAL');
  });

  it('answers the row as written, so a caller sees what it stored', async () => {
    const w = world();
    const row = await w.seed();

    const written = await w.charges.upsertByProviderChargeId(TENANT, { ...PAID, refundedAmount: brl(2900) }, row);

    expect(written).toMatchObject({ id: row.id, providerChargeId: 'CH', snapshot: { refundedAmount: brl(2900) } });
  });

  it("never writes over another merchant's row", async () => {
    const w = world();
    const row = await w.seed();

    expect(await w.charges.upsertByProviderChargeId(OTHER, { ...PAID, refundedAmount: brl(2900) }, row)).toBeNull();
    expect(w.statements).toEqual([]);
  });

  it('refreshes the memory store just the same', async () => {
    const w = world();
    const store = createMemoryChargeStore();
    await store.create({ merchant: TENANT, reference: 'order-1', snapshot: PAID });
    const row = await store.findByProviderChargeId('hosted', 'CH');
    w.getCharge.mockResolvedValue({ ...PAID, refundedAmount: brl(2900) });

    await w.refresh(TENANT, row ?? undefined, store);

    expect((await store.findByProviderChargeId('hosted', 'CH'))?.snapshot.refundedAmount).toEqual(brl(2900));
  });
});
