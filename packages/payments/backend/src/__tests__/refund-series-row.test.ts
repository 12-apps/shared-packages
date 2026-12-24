import { describe, expect, it } from 'vitest';

import { createPrismaRefundRetryStore, refundSeriesRowOf, type RefundRetryDelegate } from '../index';

/** FUT-8058: a host that reads the series inside a statement of its own gets the very rows the store answers. */

const AT = new Date('2026-12-23T12:00:00.123Z');

const COLUMNS = {
  id: 'row-1',
  merchantKind: 'TENANT',
  merchantId: 'tenant-1',
  provider: 'pagbank',
  providerChargeId: 'CH-1',
  reference: 'order-1',
  subject: 'problem-report:r1',
  boundTo: AT.toISOString(),
  amountCents: 1_000,
  cause: 'problem.report',
  series: 2,
  attempt: 3,
  attempts: 4,
  nextAt: AT,
  claimedAt: AT,
  exhausted: true,
  refusal: 'UNKNOWN',
  reported: true,
  settledAt: AT,
  settledHow: 'BY_HAND',
  refundedBeforeCents: 0,
  refundedBeforeAt: AT,
  lastSentCents: -1,
  version: 7,
};

describe('a row of the refund series table (FUT-8058)', () => {
  it('reads as the store answers it, every column', async () => {
    const store = createPrismaRefundRetryStore({ findMany: async () => [COLUMNS] } as unknown as RefundRetryDelegate);
    const [answered] = await store.findByReference({ kind: 'TENANT', id: 'tenant-1' }, 'order-1');
    expect(refundSeriesRowOf(COLUMNS)).toEqual(answered);
    expect(answered).toMatchObject({ merchant: { kind: 'TENANT', id: 'tenant-1' }, of: 4, claimedAt: AT.toISOString(), refundedBeforeCents: 0, lastSentCents: -1, version: 7 });
  });

  it('with nothing asked yet has no attempt limit and no dates', () => {
    const row = refundSeriesRowOf({ ...COLUMNS, attempts: null, nextAt: null, claimedAt: null, settledAt: null, settledHow: null, refundedBeforeCents: null, refundedBeforeAt: null });
    expect(row).not.toHaveProperty('of');
    expect(row).toMatchObject({ nextAt: null, claimedAt: null, settledAt: null, refundedBeforeCents: null, refundedBeforeAt: null });
  });
});
