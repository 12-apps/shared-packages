import { describe, expect, it, vi } from 'vitest';

import { refreshOneCharge } from '../core/charge-refresh';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeSnapshot, MerchantRef, ResolvedCredentials } from '../core/types';
import { createPrismaChargeStore, type ChargeDelegate } from '../prisma/stores';
import { TENANT } from './fixtures';

/**
 * FUT-8058: a refresh nobody handed a row to reads the charge once, before it asks the provider, and writes over that
 * read. The write still matches only the row it read: one that moved meanwhile is read again and merged.
 */

const brl = (amountCents: number) => ({ amountCents, currency: 'BRL' as const });
const PAID: ChargeSnapshot = {
  provider: 'hosted',
  providerChargeId: 'CH',
  reference: 'order-1',
  status: 'PAID',
  amount: brl(7100),
  method: 'CARD',
  refundedAmount: brl(0),
};
const AT = new Date('2026-12-24T12:00:00.000Z');

type Row = Parameters<ChargeDelegate['create']>[0]['data'] & { id: string; createdAt: Date; updatedAt: Date };

function world() {
  const rows: Row[] = [];
  const statements: string[] = [];
  const delegate = {
    findUnique: async ({ where }: { where: { provider_providerChargeId: { providerChargeId: string } } }) => {
      statements.push('read');
      const row = rows.find((r) => r.providerChargeId === where.provider_providerChargeId.providerChargeId);
      return row ? { ...row } : null;
    },
    create: async ({ data }: { data: Row }) => {
      rows.push({ ...data, id: 'row_1', createdAt: AT, updatedAt: AT });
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
  const resolve = async () => ({ adapter, creds: {} as ResolvedCredentials });
  const refresh = (merchant: MerchantRef = TENANT) => refreshOneCharge({ providers: defineProviders({}), charges }, resolve, merchant, 'hosted', 'CH');
  const seed = async () => {
    await charges.create({ merchant: TENANT, reference: 'order-1', snapshot: PAID });
    statements.length = 0;
  };
  return { rows, statements, charges, getCharge, refresh, seed };
}

describe('refreshing a charge nobody has read', () => {
  it('reads the row once and writes over it', async () => {
    const w = world();
    await w.seed();
    w.getCharge.mockResolvedValue({ ...PAID, refundedAmount: brl(2900) });

    await w.refresh();

    expect(w.statements).toEqual(['read', 'write']);
    expect(w.rows[0]?.snapshot).toMatchObject({ refundedAmount: brl(2900) });
  });

  it('merges what landed on the row while the provider was answering', async () => {
    const w = world();
    await w.seed();
    w.getCharge.mockImplementation(async () => {
      await w.charges.upsertByProviderChargeId(TENANT, { ...PAID, settlementHints: { slug: 'learned-since' } });
      w.statements.length = 0;
      return { ...PAID, refundedAmount: brl(2900) };
    });

    await w.refresh();

    expect(w.statements).toEqual(['write', 'read', 'write']);
    expect(w.rows[0]?.snapshot).toMatchObject({ refundedAmount: brl(2900), settlementHints: { slug: 'learned-since' } });
  });

  it('never takes back a refund that landed while the provider was answering', async () => {
    const w = world();
    await w.seed();
    w.getCharge.mockImplementation(async () => {
      await w.charges.upsertByProviderChargeId(TENANT, { ...PAID, status: 'REFUNDED', refundedAmount: brl(7100) });
      w.statements.length = 0;
      return PAID;
    });

    await w.refresh();

    // The one write is made over the row as it was, and matches nothing.
    expect(w.statements).toEqual(['write', 'read']);
    expect(w.rows[0]).toMatchObject({ status: 'REFUNDED', snapshot: { refundedAmount: brl(7100) } });
  });

  it('answers the row as it is now, not the one handed over, when it moved and nothing is written', async () => {
    const w = world();
    await w.seed();
    const handedOver = await w.charges.findByProviderChargeId('hosted', 'CH');
    await w.charges.upsertByProviderChargeId(TENANT, { ...PAID, status: 'REFUNDED', refundedAmount: brl(7100) });
    const before = structuredClone(w.rows[0]);

    const answered = await w.charges.upsertByProviderChargeId(TENANT, PAID, handedOver ?? undefined);

    expect(handedOver?.snapshot.status).toBe('PAID');
    expect(answered?.snapshot).toMatchObject({ status: 'REFUNDED', refundedAmount: brl(7100) });
    expect(w.rows[0]).toEqual(before);
  });

  it("writes nothing over another merchant's charge", async () => {
    const w = world();
    await w.seed();
    w.getCharge.mockResolvedValue({ ...PAID, refundedAmount: brl(2900) });

    await w.refresh({ kind: 'TENANT', id: 'someone-else' });

    expect(w.statements).toEqual(['read']);
    expect(w.rows[0]?.snapshot).toMatchObject({ refundedAmount: brl(0) });
  });

  it('asks about a charge this store never kept, and writes nothing', async () => {
    const w = world();
    w.getCharge.mockResolvedValue(PAID);

    expect(await w.refresh()).toMatchObject({ status: 'PAID' });
    expect(w.rows).toEqual([]);
  });
});
