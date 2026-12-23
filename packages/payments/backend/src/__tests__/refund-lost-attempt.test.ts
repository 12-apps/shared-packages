import { describe, expect, it, vi } from 'vitest';

import { ProviderRequestError } from '../core/errors';
import { REFUND_CLAIM_TTL_MS, type RefundRefusal } from '../core/refund-retry';
import { createRefundRetrier } from '../core/refund-series';
import { endRefundSeriesFor } from '../core/refund-series-end';
import type { RefundRetryStore, RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import type { MerchantRef } from '../core/types';
import { createMemoryRefundRetryStore } from '../memory';
import { createPrismaRefundRetryStore, type RefundRetryDelegate } from '../prisma/refund-retry-store';

/**
 * FUT-8058: on a series row that holds no claim, `refusal` is the answer to the
 * last attempt that was SENT. An attempt whose process died after sending it
 * left no answer, so whoever lets its claim go writes UNKNOWN, never the "not
 * yet" (or the refusal) of the attempt before: that one is read as "nothing
 * moved", and the money may have. An attempt claimed and never sent changes
 * nothing.
 */

const T0 = Date.parse('2026-11-11T15:00:00.000Z');
const MIN = 60_000;
const TENANT: MerchantRef = { kind: 'TENANT', id: 'tenant-1' };
const WHOLE: RefundSeriesKey = {
  merchant: TENANT,
  provider: 'stripe',
  providerChargeId: 'CHAR_1',
  reference: 'order-1',
  subject: 'order',
  boundTo: '2026-11-11T14:59:30.000Z',
  cause: 'order.cancel',
};
const PART: RefundSeriesKey = { ...WHOLE, subject: 'shortage:sug-1', boundTo: 'sug-1', cause: 'order.shortage', amountCents: 300 };

const refusal = (refundRefusal: RefundRefusal) =>
  new ProviderRequestError('stripe', `refused: ${refundRefusal}`, { httpStatus: 400, refundRefusal } as ConstructorParameters<typeof ProviderRequestError>[2]);

type Columns = Awaited<ReturnType<RefundRetryDelegate['create']>>;

/** The two queries the store makes of a table, over rows kept in memory. */
function table(): RefundRetryDelegate {
  const rows: Columns[] = [];
  return {
    findUnique: async ({ where: { provider_providerChargeId_subject: key } }) =>
      rows.find((row) => row.provider === key.provider && row.providerChargeId === key.providerChargeId && row.subject === key.subject) ?? null,
    findMany: async ({ where }) =>
      'reference' in where
        ? rows.filter((row) => row.reference === where.reference)
        : rows.filter((row) => row.settledAt === null && !row.exhausted && row.nextAt !== null && row.nextAt <= where.nextAt.lte),
    create: async ({ data }) => {
      const row = { ...data, id: `row-${rows.length + 1}`, version: 0 };
      rows.push(row);
      return row;
    },
    updateMany: async ({ where, data }) => {
      const at = rows.findIndex((row) => row.id === where.id && row.version === where.version);
      if (at < 0) return { count: 0 };
      rows[at] = { ...rows[at]!, ...data };
      return { count: 1 };
    },
  };
}

const STORES: [string, () => RefundRetryStore][] = [
  ['memory', createMemoryRefundRetryStore],
  ['prisma', () => createPrismaRefundRetryStore(table())],
];

function world(store: RefundRetryStore, key: RefundSeriesKey) {
  const clock = { now: T0 };
  const refund = vi.fn(async (): Promise<never> => {
    throw refusal('NOT_YET');
  });
  // The provider never says what went back (Stripe): only the answer of a refund can tell.
  const gateway = { refund, refreshCharge: vi.fn(async () => ({ status: 'PAID' as const, providerChargeId: 'CHAR_1' })) };
  const host = { stillOwed: vi.fn(async () => true), attempted: vi.fn(async () => undefined), refunded: vi.fn(async () => undefined) };
  const reports: string[] = [];
  const retrier = createRefundRetrier({
    gateway,
    store,
    host,
    now: () => new Date(clock.now),
    onProviderFailure: ({ severity, message }) => void reports.push(`${severity}: ${message}`),
  });
  const row = async (): Promise<RefundSeriesRow> => (await store.find(key.provider, key.providerChargeId, key.subject))!;
  /** The next due instant, or the end of a claim. */
  const due = async () => {
    clock.now = Date.parse((await row()).nextAt!) + 1_000;
  };
  /** The due attempt is claimed and sent, and its process dies before the answer. */
  const diesSending = async () => {
    await due();
    refund.mockImplementationOnce(() => new Promise<never>(() => undefined));
    const sent = refund.mock.calls.length;
    void retrier.runDue();
    await vi.waitFor(() => expect(refund.mock.calls.length).toBe(sent + 1));
  };
  /** Attempt 1 answered `answer`, from the host's request. */
  const opens = async () => {
    await retrier.firstAttempt(key);
    expect(await row()).toMatchObject({ attempt: 1, refusal: 'NOT_YET', claimedAt: null });
  };
  return { clock, refund, gateway, host, reports, retrier, row, due, diesSending, opens };
}

describe.each(STORES)('an attempt lost with its process reads UNKNOWN (FUT-8058) · %s store', (_name, newStore) => {
  it.each([['the whole charge', WHOLE], ['a part', PART]])('the LAST attempt, of %s: the close that proves nothing writes UNKNOWN and reports it once', async (_what, key) => {
    const w = world(newStore(), key);
    await w.opens();
    await w.due();
    await w.retrier.runDue();
    await w.diesSending();
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ attempt: 3, exhausted: true, claimedAt: null, settledAt: null, refusal: 'UNKNOWN' });
    expect(w.reports).toEqual(['warning: refund not taken after its attempts']);
  });

  it('the last attempt, once the pedido moved on: the row ends UNKNOWN', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.due();
    await w.retrier.runDue();
    await w.diesSending();
    await w.due();
    w.host.stillOwed.mockResolvedValue(false);
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ attempt: 3, settledHow: 'ENDED', refusal: 'UNKNOWN' });
  });

  it('an earlier attempt: the claim taken over it carries UNKNOWN, so a pedido that moved on ends there', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    await w.due();
    w.host.stillOwed.mockResolvedValue(false);
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(2);
    expect(await w.row()).toMatchObject({ attempt: 3, settledHow: 'ENDED', refusal: 'UNKNOWN' });
  });

  it('an earlier attempt, then one that is answered: the answer stands, on the schedule it had', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ attempt: 3, of: 3, exhausted: true, refusal: 'NOT_YET' });
  });

  it('a hand act over a dead claim settles the row UNKNOWN, and its undo reads the same', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    expect(await w.retrier.settleByHand(WHOLE), 'its claim still holds').toBe(false);
    w.clock.now += REFUND_CLAIM_TTL_MS;
    expect(await w.retrier.settleByHand(WHOLE)).toBe(true);
    expect(await w.row()).toMatchObject({ settledHow: 'BY_HAND', claimedAt: null, refusal: 'UNKNOWN' });
    await w.retrier.reopenByHand(WHOLE);
    expect(await w.row()).toMatchObject({ settledAt: null, exhausted: true, refusal: 'UNKNOWN' });
  });

  it.each([
    ['still on the wire', 0],
    ['dead', REFUND_CLAIM_TTL_MS],
  ])('the host ends a series whose attempt is %s: UNKNOWN', async (_what, later) => {
    for (const how of ['end', 'endRefundSeriesFor'] as const) {
      const store = newStore();
      const w = world(store, WHOLE);
      await w.opens();
      await w.diesSending();
      w.clock.now += later;
      if (how === 'end') await w.retrier.end(WHOLE);
      else await endRefundSeriesFor(store, WHOLE, new Date(w.clock.now));
      expect(await w.row(), how).toMatchObject({ settledHow: 'ENDED', claimedAt: null, refusal: 'UNKNOWN' });
    }
  });

  it('a press after that starts from UNKNOWN, so ended unsent it still says so', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    await w.retrier.end(WHOLE);
    w.host.stillOwed.mockResolvedValue(false);
    await w.retrier.press(WHOLE);
    expect(w.refund).toHaveBeenCalledTimes(2);
    expect(await w.row()).toMatchObject({ settledHow: 'ENDED', attempt: 1, refusal: 'UNKNOWN' });
  });
});

describe.each(STORES)('an answered attempt keeps its answer (FUT-8058) · %s store', (_name, newStore) => {
  it.each([
    ['the sweep, claimed and never sent', async (w: ReturnType<typeof world>) => {
      await w.due();
      w.host.stillOwed.mockResolvedValue(false);
      await w.retrier.runDue();
    }],
    ['a hand act', async (w: ReturnType<typeof world>) => void (await w.retrier.settleByHand(WHOLE))],
    ['the host', async (w: ReturnType<typeof world>) => w.retrier.end(WHOLE)],
  ])('ended by %s: still "not yet"', async (_who, ends) => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await ends(w);
    expect(w.refund).toHaveBeenCalledTimes(1);
    expect(await w.row()).toMatchObject({ claimedAt: null, refusal: 'NOT_YET' });
    expect((await w.row()).settledAt).not.toBeNull();
  });

  it('ended by an undo: still "not yet", and the host may clear its claim', async () => {
    const store = newStore();
    const w = world(store, WHOLE);
    await w.opens();
    expect(await endRefundSeriesFor(store, WHOLE, new Date(T0 + MIN))).toEqual({ ended: true, clearClaim: true });
    expect(await w.row()).toMatchObject({ settledHow: 'ENDED', refusal: 'NOT_YET' });
  });

  it('a series claimed, never sent and never sent before has no answer at all', async () => {
    const w = world(newStore(), WHOLE);
    w.host.stillOwed.mockResolvedValue(false);
    await w.retrier.press(WHOLE);
    expect(w.refund).not.toHaveBeenCalled();
    expect(await w.row()).toMatchObject({ settledHow: 'ENDED', attempt: 1, refusal: null });
  });

  it('a press over an ended series that was answered shows no old answer', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.retrier.end(WHOLE);
    w.host.stillOwed.mockResolvedValue(false);
    await w.retrier.press(WHOLE);
    expect(await w.row()).toMatchObject({ settledHow: 'ENDED', attempt: 1, refusal: null });
  });
});
