import { describe, expect, it, vi } from 'vitest';

import { PaymentsError, ProviderRequestError } from '../core/errors';
import { REFUND_CLAIM_TTL_MS, type RefundRefusal } from '../core/refund-retry';
import { createRefundRetrier } from '../core/refund-series';
import { endRefundSeriesFor } from '../core/refund-series-end';
import type { RefundRetryStore, RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import type { MerchantRef } from '../core/types';
import { createMemoryRefundRetryStore } from '../memory';
import { createPrismaRefundRetryStore, type RefundRetryDelegate } from '../prisma/refund-retry-store';

/**
 * FUT-8058: on a series row that holds no claim, `refusal` is what is known of
 * the asks that were SENT. UNKNOWN says one was sent, its answer is lost, and
 * nothing since has proved what became of it: whoever lets the claim of a dead
 * process go writes it, never the "not yet" (or the refusal) of the attempt
 * before, and no later refusal erases it without a refunded total read. An
 * attempt claimed and never sent, or that only failed to read, changes nothing.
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
      const taken = rows.some((row) => row.provider === data.provider && row.providerChargeId === data.providerChargeId && row.subject === data.subject);
      if (taken) throw Object.assign(new Error('unique'), { code: 'P2002' });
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
  it('the LAST attempt: the close that proves nothing writes UNKNOWN and reports it once', async () => {
    const w = world(newStore(), WHOLE);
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

  it('an earlier attempt, then one answered "not yet" with no total read: still UNKNOWN, on the schedule it had', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ attempt: 3, of: 3, exhausted: true, refusal: 'UNKNOWN' });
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

const NEVER = (): Promise<never> => new Promise<never>(() => undefined);
const reads = (w: ReturnType<typeof world>, refundedCents: number | null) =>
  w.gateway.refreshCharge.mockImplementation((async () => ({
    status: 'PAID' as const,
    providerChargeId: 'CHAR_1',
    ...(refundedCents === null ? {} : { refundedAmount: { amountCents: refundedCents, currency: 'BRL' } }),
  })) as unknown as typeof w.gateway.refreshCharge);
const readFails = (w: ReturnType<typeof world>, times = 1) => {
  for (let i = 0; i < times; i += 1) w.gateway.refreshCharge.mockRejectedValueOnce(new Error('502 on the read'));
};

/**
 * Review round 2, F7: `UNKNOWN` says an ask was SENT and its answer is lost. An
 * attempt that only failed to READ the charge sent nothing, so the row keeps
 * the answer it had. The try is spent and the pause is a no-answer's.
 */
describe.each(STORES)('an attempt whose read failed sent nothing (FUT-8058 F7) · %s store', (_name, newStore) => {
  it('attempt 1 of a press: no answer at all, on the four-attempt schedule', async () => {
    const w = world(newStore(), WHOLE);
    readFails(w);
    await w.retrier.press(WHOLE);
    expect(w.refund).not.toHaveBeenCalled();
    expect(await w.row()).toMatchObject({ attempt: 1, of: 4, exhausted: false, claimedAt: null, refusal: null, nextAt: new Date(T0 + 30_000).toISOString() });
    expect(w.host.attempted).toHaveBeenCalledWith(expect.objectContaining({ refusal: null }), 'UNKNOWN', expect.any(Error));
  });

  it('a later attempt keeps "not yet", to its last try', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    readFails(w, 2);
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ attempt: 2, of: 3, exhausted: false, refusal: 'NOT_YET' });
    await w.due();
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(1);
    expect(await w.row()).toMatchObject({ attempt: 3, exhausted: true, nextAt: null, refusal: 'NOT_YET' });
    expect(w.reports).toEqual(['warning: 502 on the read']);
  });

  it('one after a lost ask keeps that UNKNOWN', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    readFails(w);
    await w.due();
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(2);
    expect(await w.row()).toMatchObject({ attempt: 3, exhausted: true, refusal: 'UNKNOWN' });
  });

  it('a deadline that ended during the read: nothing is sent, nothing is said', async () => {
    const store = newStore();
    const w = world(store, WHOLE);
    const slow = createRefundRetrier({
      gateway: { ...w.gateway, refreshCharge: async () => new Promise((resolve) => setTimeout(() => resolve({ status: 'PAID', providerChargeId: 'CHAR_1' } as never), 30)) } as never,
      store,
      host: w.host,
      now: () => new Date(T0),
      attemptMs: 5,
    });
    await slow.press(WHOLE);
    expect(w.refund).not.toHaveBeenCalled();
    expect(await w.row()).toMatchObject({ attempt: 1, of: 4, exhausted: false, refusal: null });
  });

  it('a part with a baseline the provider stopped reading: nothing sent, a person decides', async () => {
    const w = world(newStore(), PART);
    await w.opens();
    reads(w, 0);
    await w.due();
    await w.retrier.runDue();
    reads(w, null);
    await w.due();
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(2);
    expect(await w.row()).toMatchObject({ exhausted: true, refundedBeforeCents: 0 });
  });
});

/**
 * Review round 2, F5: a later refusal is the answer to ITS ask, never to an
 * older one that was lost. Only a refunded total read since says what became of
 * that one. The schedule still follows the answer.
 */
describe.each(STORES)('a later answer does not clear an older lost ask (FUT-8058 F5) · %s store', (_name, newStore) => {
  it.each(['REFUSED', 'NOT_YET'] as const)('%s, with no total read: UNKNOWN stays', async (answer) => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    w.refund.mockRejectedValueOnce(refusal(answer));
    await w.due();
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(3);
    expect(await w.row()).toMatchObject({ exhausted: true, claimedAt: null, refusal: 'UNKNOWN' });
    expect(w.host.attempted).toHaveBeenLastCalledWith(expect.objectContaining({ refusal: 'UNKNOWN' }), answer, expect.any(Error));
  });

  it('a refusal for good still ends the series before its last try', async () => {
    const w = world(newStore(), WHOLE);
    await w.retrier.openDue(WHOLE);
    await w.diesSending();
    w.refund.mockRejectedValueOnce(refusal('REFUSED'));
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ attempt: 2, exhausted: true, nextAt: null, refusal: 'UNKNOWN' });
    expect(w.reports).toEqual(['error: refused: REFUSED']);
  });

  it.each(['REFUSED', 'NOT_YET'] as const)('%s, over a total read as zero: the answer stands', async (answer) => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    reads(w, 0);
    w.refund.mockRejectedValueOnce(refusal(answer));
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ exhausted: true, refusal: answer });
  });

  it.each([
    ['another cancel answered "not yet"', async (w: ReturnType<typeof world>, key: RefundSeriesKey) => void (await w.retrier.firstAttempt(key))],
    ['a press that never sent', async (w: ReturnType<typeof world>, key: RefundSeriesKey) => {
      w.host.stillOwed.mockResolvedValue(false);
      await w.retrier.press(key);
    }],
  ])('%s, under a new claim: UNKNOWN stays', async (_what, act) => {
    for (const how of ['left open', 'ended', 'by hand'] as const) {
      const w = world(newStore(), WHOLE);
      await w.opens();
      await w.diesSending();
      w.clock.now += REFUND_CLAIM_TTL_MS;
      if (how === 'ended') await w.retrier.end(WHOLE);
      if (how === 'by hand') await w.retrier.settleByHand(WHOLE);
      await act(w, { ...WHOLE, boundTo: 'another claim' });
      expect(await w.row(), how).toMatchObject({ boundTo: 'another claim', refusal: 'UNKNOWN' });
    }
  });

  it('a series that ended with the money back leaves no doubt to a new claim', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    w.gateway.refreshCharge.mockResolvedValueOnce({ status: 'REFUNDED' as never, providerChargeId: 'CHAR_1' });
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ settledHow: 'ADOPTED' });
    await w.retrier.firstAttempt({ ...WHOLE, boundTo: 'another claim' });
    expect(await w.row()).toMatchObject({ boundTo: 'another claim', refusal: 'NOT_YET' });
  });

  it('a total read as zero ends the doubt: a new claim of the charge carries none', async () => {
    const w = world(newStore(), WHOLE);
    await w.opens();
    await w.diesSending();
    reads(w, 0);
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ exhausted: true, refusal: 'NOT_YET' });
    await w.retrier.end(WHOLE);
    w.host.stillOwed.mockResolvedValue(false);
    await w.retrier.press({ ...WHOLE, boundTo: 'another claim' });
    expect(await w.row()).toMatchObject({ boundTo: 'another claim', settledHow: 'ENDED', refusal: null });
  });
});

describe.each(STORES)('a part is never sent again over a lost ask (FUT-8058, B2) · %s store', (_name, newStore) => {
  // Sent with no total to read it back by: its row was marked before the send (FUT-5306), and that is what stands.
  it.each([
    ['no total', null],
    ['a total that is not zero: it may be this very part', 300],
    ['a total of zero', 0],
  ])('the provider then reads %s: the sweep sends nothing', async (_what, total) => {
    const w = world(newStore(), PART);
    await w.opens();
    await w.diesSending();
    reads(w, total);
    w.clock.now += 60 * MIN;
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(2);
    expect(await w.row()).toMatchObject({ settledAt: null, exhausted: true, refusal: 'UNKNOWN' });
  });

  it('after a "not yet" it is still sent', async () => {
    const w = world(newStore(), PART);
    await w.opens();
    w.refund.mockResolvedValueOnce({ status: 'REFUNDED' } as never);
    await w.due();
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(2);
    expect(await w.row()).toMatchObject({ settledHow: 'REFUNDED' });
  });
});

describe.each(STORES)('a series opened over an older ask nobody heard back from (FUT-8058 F6) · %s store', (_name, newStore) => {
  it('reads UNKNOWN before its first try, and its end keeps the claim', async () => {
    const store = newStore();
    const w = world(store, WHOLE);
    expect(await w.retrier.openDue(WHOLE, { olderAskUnanswered: true })).toBe(true);
    expect(await w.row()).toMatchObject({ attempt: 0, claimedAt: null, refusal: 'UNKNOWN' });
    expect(await endRefundSeriesFor(store, WHOLE, new Date(T0))).toEqual({ ended: true, clearClaim: false });
    expect(await w.row()).toMatchObject({ refusal: 'UNKNOWN' });
  });

  it('opened over nothing says nothing, and its end lets the claim go', async () => {
    const store = newStore();
    const w = world(store, WHOLE);
    await w.retrier.openDue(WHOLE);
    expect(await w.row()).toMatchObject({ attempt: 0, refusal: null });
    expect(await endRefundSeriesFor(store, WHOLE, new Date(T0))).toEqual({ ended: true, clearClaim: true });
  });
});

/** A part held before the retry existed whose own ask got no answer: nothing may ask it again unread. */
describe.each(STORES)('a PART opened over an older ask nobody heard back from (FUT-8058) · %s store', (_name, newStore) => {
  const opened = async () => {
    const w = world(newStore(), PART);
    expect(await w.retrier.openDue(PART, { olderAskUnanswered: true })).toBe(true);
    return w;
  };

  it('no refunded total: the sweep sends nothing, and neither does a press', async () => {
    const w = await opened();
    await w.retrier.runDue();
    expect(w.refund).not.toHaveBeenCalled();
    expect(await w.row()).toMatchObject({ settledAt: null, exhausted: true, nextAt: null, refusal: 'UNKNOWN', amountCents: 300 });
    await w.retrier.press(PART);
    expect(w.refund).not.toHaveBeenCalled();
    expect(await w.row()).toMatchObject({ settledAt: null, exhausted: true, refusal: 'UNKNOWN' });
  });

  it('no refunded total, undone before the sweep and asked again under a new claim: nothing is sent', async () => {
    const w = await opened();
    await w.retrier.end(PART);
    await w.retrier.press({ ...PART, boundTo: 'sug-2' });
    expect(w.refund).not.toHaveBeenCalled();
    expect(await w.row()).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
  });

  it('a read that fails is tried again, and still nothing is sent', async () => {
    const w = await opened();
    w.gateway.refreshCharge.mockRejectedValueOnce(new ProviderRequestError('stripe', 'down', { httpStatus: 503 }));
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ attempt: 1, exhausted: false, refusal: 'UNKNOWN' });
    await w.due();
    await w.retrier.runDue();
    expect(w.refund).not.toHaveBeenCalled();
    expect(await w.row()).toMatchObject({ attempt: 2, exhausted: true, refusal: 'UNKNOWN' });
  });

  it.each([
    ['zero: that ask never landed, so it is sent once', 0, 1],
    ['its own amount: it may have been paid, so nothing is sent', 300, 0],
  ])('a refunded total of %s', async (_what, total, sent) => {
    const w = await opened();
    reads(w, total);
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(sent);
  });
});

/** Review round 2, F8: attempt 1 lost with its process is as unconsulted as one that timed out. */
describe.each(STORES)('an undo over attempt 1, lost with its process (FUT-8058 F8) · %s store', (_name, newStore) => {
  it.each([['still held', 0], ['dead', REFUND_CLAIM_TTL_MS]])('its claim %s: the pedido keeps its own', async (_what, later) => {
    const store = newStore();
    const w = world(store, WHOLE);
    w.refund.mockImplementationOnce(NEVER);
    void w.retrier.press(WHOLE);
    await vi.waitFor(() => expect(w.refund).toHaveBeenCalledTimes(1));
    expect(await endRefundSeriesFor(store, WHOLE, new Date(T0 + later))).toEqual({ ended: true, clearClaim: false });
    expect(await w.row()).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN' });
  });

  it('a press over a lost series dies too and the cancel is undone: the claim is kept, and nothing is asked again', async () => {
    const store = newStore();
    const w = world(store, WHOLE);
    await w.opens();
    await w.diesSending();
    await w.due();
    await w.retrier.runDue();
    expect(await w.row()).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
    w.refund.mockImplementationOnce(NEVER);
    void w.retrier.press(WHOLE);
    await vi.waitFor(() => expect(w.refund).toHaveBeenCalledTimes(4));
    w.clock.now += REFUND_CLAIM_TTL_MS;
    expect(await endRefundSeriesFor(store, WHOLE, new Date(w.clock.now))).toEqual({ ended: true, clearClaim: false });
    w.clock.now += 60 * MIN;
    await w.retrier.runDue();
    expect(w.refund).toHaveBeenCalledTimes(4);
    expect(await w.row()).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN' });
  });
});

/** A part's first ask that threw outside the provider's taxonomy: the host is given the error, and the row says what is known. */
describe.each(STORES)('a first part whose send threw no provider answer (FUT-8058) · %s store', (_name, newStore) => {
  const AGAIN = { ...PART, boundTo: 'sug-2' };

  it.each([
    ['any error may have come over the answer: a new claim sends nothing', () => new TypeError('answer without an amount'), 'UNKNOWN', 1],
    ['a typed one was decided before the send: a new claim sends it', () => new PaymentsError('NotConnected', 'not connected'), null, 2],
  ] as const)('%s', async (_what, thrown, left, sent) => {
    const w = world(newStore(), PART);
    w.gateway.refreshCharge.mockResolvedValue({ status: 'PAID', providerChargeId: 'CHAR_1' });
    w.refund.mockRejectedValueOnce(thrown());
    await expect(w.retrier.firstAttempt(PART)).rejects.toThrow();
    expect(await w.row()).toMatchObject({ settledHow: 'ENDED', refusal: left });
    await w.retrier.press(AGAIN);
    expect(w.refund).toHaveBeenCalledTimes(sent);
  });
});
