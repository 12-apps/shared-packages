import { describe, expect, it, vi } from 'vitest';
import { createRefundRetrier, type RefundRetrier, type RefundRetrierDeps } from '../core/refund-series';
import { endRefundSeriesFor } from '../core/refund-series-end';
import { createPrismaRefundRetryStore, type RefundRetryDelegate } from '../prisma/refund-retry-store';
import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import { CAPTURE, PART, runOne, SEC, WHOLE, world, type StoreKind } from './refund-first-world';

/**
 * FUT-8466: the provider paid attempt 1, and the host, which records it after the answer, could not or died
 * first. The row says "paid, not yet seen recorded": the host is told again, and no money is asked for again.
 */
type World = ReturnType<typeof world>;
const KINDS: readonly StoreKind[] = ['memory', 'prisma'];
const NEXT_CLAIM = { ...WHOLE, boundTo: 'a later cancel' };
const TOLD = [{ subject: 'order', adopted: true, refundedCents: CAPTURE }];

/** Attempt 1 is paid and its host records nothing. */
async function paidUnrecorded(kind: StoreKind, key = WHOLE, readBack = true): Promise<World> {
  const fresh = world(kind, { readBack });
  expect((await fresh.live.firstAttempt(key)).kind).toBe('REFUNDED');
  return fresh;
}
/** Once told, the world's host still says "owed": a real one does not. */
const recorded = (sim: World) => void (sim.owed.now = false);
const heard = (sim: World) => sim.told.map(({ subject, adopted }, index) => ({ subject, adopted, refundedCents: sim.toldCents[index] }));

const HEALERS: Record<string, (sim: World) => Promise<unknown>> = {
  'a press': async (sim) => {
    await sim.live.press(WHOLE);
    expect(await sim.stored(WHOLE)).toMatchObject({ settledHow: 'REFUNDED', nextAt: null });
  },
  'openDue, then the sweep': async (sim) => {
    expect(await sim.live.openDue(WHOLE)).toBe(true);
    await sim.live.runDue();
  },
  'openDue, then runOne': async (sim) => {
    await sim.live.openDue(WHOLE);
    expect(await runOne(WHOLE)(sim.live)).toMatchObject({ ran: true, row: { settledHow: 'REFUNDED', nextAt: null } });
  },
  'the sweep alone, after a process death': async (sim) => {
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    await sim.live.runDue();
  },
};
const CASES = KINDS.flatMap((kind) => Object.keys(HEALERS).flatMap((by) => [true, false].map((readBack) => [kind, by, readBack] as const)));

describe('paid by attempt 1, not recorded by the host', () => {
  it.each(CASES)('%s store, healed by %s (refunded total reported: %s): told once, sent once', async (kind, by, readBack) => {
    const paid = await paidUnrecorded(kind, WHOLE, readBack);
    await HEALERS[by]!(paid);
    expect(heard(paid)).toEqual(TOLD);
    recorded(paid);
    await paid.sweepFor(60);
    await paid.live.press(WHOLE);
    expect([paid.told.length, paid.sent]).toEqual([1, [CAPTURE]]);
    expect(await paid.stored(WHOLE)).toMatchObject({ settledHow: 'REFUNDED', nextAt: null, attempt: 1 });
  });

  it.each(CASES)('%s store, %s (total: %s): the host fails again, and is told at the next try', async (kind, by, readBack) => {
    const paid = await paidUnrecorded(kind, WHOLE, readBack);
    paid.hostDown.times = 1;
    await expect(HEALERS[by]!(paid)).rejects.toThrow('the host could not write');
    expect(paid.told).toEqual([]);
    paid.later(REFUND_CLAIM_TTL_MS + SEC);
    await paid.live.runDue();
    expect([heard(paid), paid.sent]).toEqual([TOLD, [CAPTURE]]);
  });
});

describe.each(KINDS)('the paid, unrecorded row (%s store)', (kind) => {
  it('is left alone for the life of a claim: the host that is recording is not told meanwhile', async () => {
    const sim = await paidUnrecorded(kind);
    sim.later(REFUND_CLAIM_TTL_MS - 2 * SEC);
    await sim.live.runDue();
    expect(await runOne(WHOLE)(sim.live)).toMatchObject({ ran: false, row: { settledHow: 'REFUNDED' } });
    expect(sim.told).toEqual([]);
  });

  it('recorded by the host: the sweep only closes it, and never looks at it again', async () => {
    const sim = await paidUnrecorded(kind);
    recorded(sim);
    const before = sim.calls.length;
    await sim.sweepFor(3);
    expect([sim.told, sim.calls.slice(before)]).toEqual([[], []]);
    const closed = await sim.stored(WHOLE);
    expect(closed).toMatchObject({ settledHow: 'REFUNDED', nextAt: null });
    expect(await sim.live.runDue()).toBe(0);
    expect(await runOne(WHOLE)(sim.live)).toEqual({ ran: false, row: null });
  });

  it('closed while the host said "not owed", then owed again: a press tells the host, and may be tried again', async () => {
    const sim = await paidUnrecorded(kind);
    recorded(sim);
    await sim.sweepFor(3);
    await sim.live.press(WHOLE);
    expect(sim.told).toEqual([]);
    sim.owed.now = true;
    sim.hostDown.times = 1;
    await expect(sim.live.press(WHOLE)).rejects.toThrow('the host could not write');
    expect(await sim.live.press(WHOLE)).toBeNull();
    expect([heard(sim), sim.sent]).toEqual([TOLD, [CAPTURE]]);
  });

  it('two sweeps at once: one tells; two presses beside them send nothing', async () => {
    const sim = await paidUnrecorded(kind);
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    await Promise.all([sim.live.runDue(), sim.live.runDue()]);
    expect(sim.told).toHaveLength(1);
    await Promise.all([sim.live.press(WHOLE), sim.live.press(WHOLE), sim.live.runDue()]);
    expect(sim.sent).toEqual([CAPTURE]);
  });

  it('is no running series: hidden from find, not settled by hand, not ended by an undo; attempt 1 again answers ADOPTED', async () => {
    const sim = await paidUnrecorded(kind);
    const row = await sim.stored(WHOLE);
    expect(row).toMatchObject({ settledHow: 'REFUNDED', settledAt: expect.any(String), claimedAt: null, refusal: null });
    expect([await sim.live.find(WHOLE), sim.live.viewOf(row)]).toEqual([null, null]);
    expect(await sim.live.settleByHand(WHOLE)).toBe(false);
    await sim.live.end(WHOLE);
    const match = { merchant: WHOLE.merchant, reference: WHOLE.reference, subject: WHOLE.subject, boundTo: WHOLE.boundTo };
    expect(await endRefundSeriesFor(sim.store, match, sim.now())).toEqual({ ended: false, clearClaim: false });
    expect(await sim.live.firstAttempt(WHOLE)).toEqual({ kind: 'ADOPTED', refundedCents: CAPTURE });
    expect(await sim.stored(WHOLE)).toEqual(row);
    await sim.sweepFor(3);
    const closed = await sim.stored(WHOLE);
    expect(await sim.live.settleByHand(WHOLE)).toBe(true);
    expect(await sim.stored(WHOLE)).toEqual(closed);
    expect([heard(sim), sim.sent]).toEqual([TOLD, [CAPTURE]]);
  });

  it('found back by a second ask of attempt 1, it waits for the host the same way', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'LOST');
    await sim.live.firstAttempt(WHOLE);
    await sim.live.end(WHOLE);
    expect(await sim.live.firstAttempt(NEXT_CLAIM)).toMatchObject({ kind: 'ADOPTED' });
    await sim.sweepFor(3);
    expect([heard(sim), sim.sent]).toEqual([TOLD, [CAPTURE]]);
    expect(await sim.stored(WHOLE)).toMatchObject({ settledHow: 'ADOPTED', boundTo: 'a later cancel', nextAt: null });
  });

  it('a later claim takes the row over, reads the charge and sends nothing', async () => {
    for (const act of [(live: RefundRetrier) => live.press(NEXT_CLAIM), (live: RefundRetrier) => live.firstAttempt(NEXT_CLAIM)]) {
      const sim = await paidUnrecorded(kind);
      expect(await sim.live.openDue(NEXT_CLAIM)).toBe(false);
      await act(sim.live);
      await sim.sweepFor(60);
      expect(sim.sent).toEqual([CAPTURE]);
      expect(await sim.stored(WHOLE)).toMatchObject({ boundTo: 'a later cancel', settledHow: 'ADOPTED' });
    }
  });

  it('holds back no part of the same charge', async () => {
    const sim = await paidUnrecorded(kind);
    expect(await sim.live.firstAttempt(PART)).toMatchObject({ kind: 'ADOPTED' });
    expect(sim.sent).toEqual([CAPTURE]);
  });

  it('by hand or ended: openDue answers false, a press tells nothing of a refund by hand, and the row stays', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'DOWN');
    await sim.live.firstAttempt(WHOLE);
    await sim.live.settleByHand(WHOLE);
    const byHand = await sim.stored(WHOLE);
    expect(await sim.live.openDue(WHOLE)).toBe(false);
    await sim.live.press(WHOLE);
    await sim.sweepFor(10);
    expect([sim.told, sim.sent.length, await sim.stored(WHOLE)]).toEqual([[], 1, byHand]);
    const undone = world(kind);
    undone.script(WHOLE, 'DOWN');
    await undone.live.firstAttempt(WHOLE);
    await undone.live.end(WHOLE);
    const ended = await undone.stored(WHOLE);
    expect(await undone.live.openDue(WHOLE)).toBe(false);
    await undone.sweepFor(10);
    expect([undone.told, undone.sent.length, await undone.stored(WHOLE)]).toEqual([[], 1, ended]);
  });

  it.each([true, false])('a part (refunded total reported: %s): closed as before, and a press tells the host its amount', async (readBack) => {
    const paid = await paidUnrecorded(kind, PART, readBack);
    expect(await paid.stored(PART)).toMatchObject({ settledHow: 'REFUNDED', nextAt: null, lastSentCents: 1_000 });
    expect(await paid.live.openDue(PART)).toBe(false);
    await paid.sweepFor(10);
    expect(paid.told).toEqual([]);
    expect(await paid.live.press(PART)).toBeNull();
    expect(heard(paid)).toEqual([{ subject: PART.subject, adopted: true, refundedCents: 1_000 }]);
    recorded(paid);
    await paid.live.press(PART);
    expect([paid.told.length, paid.sent]).toEqual([1, [1_000]]);
  });

  it('the charge cannot be read when the host is told: told with no amount', async () => {
    const sim = await paidUnrecorded(kind);
    sim.outage.reads = 1;
    await sim.live.press(WHOLE);
    expect(heard(sim)).toEqual([{ subject: 'order', adopted: true, refundedCents: null }]);
  });
});

it('in the table it is an unsettled row that is due (the due index holds only those), dated by the claim column', async () => {
  const sim = await paidUnrecorded('prisma');
  const { provider, providerChargeId, subject } = WHOLE;
  const raw = () => sim.table.plain.findUnique({ where: { provider_providerChargeId_subject: { provider, providerChargeId, subject } } });
  const settled = new Date((await sim.stored(WHOLE))!.settledAt!);
  expect(await raw()).toMatchObject({
    settledAt: null, settledHow: 'REFUNDED', claimedAt: settled, nextAt: new Date(settled.getTime() + REFUND_CLAIM_TTL_MS), attempt: 1, exhausted: false, refusal: null,
  });
  recorded(sim);
  await sim.sweepFor(3);
  expect(await raw()).toMatchObject({ settledAt: settled, claimedAt: null, nextAt: null });
});

it('an unsettled row that only claims an attempt is read as it is', async () => {
  const sim = world('prisma');
  await sim.onTheWire((live) => live.firstAttempt(WHOLE));
  const store = createPrismaRefundRetryStore(sim.table.plain as RefundRetryDelegate);
  expect(await store.find(WHOLE.provider, WHOLE.providerChargeId, WHOLE.subject)).toMatchObject({ settledAt: null, claimedAt: expect.any(String) });
});

it('a row an older release left with no claim is still money back: told, never sent', async () => {
  const sim = await paidUnrecorded('prisma');
  sim.table.edit({ claimedAt: null });
  expect(await sim.live.find(WHOLE)).toBeNull();
  await sim.sweepFor(3);
  expect([heard(sim), sim.sent]).toEqual([TOLD, [CAPTURE]]);
});

it.each(KINDS)('openDue asks the provider for nothing, and reads only when the charge has a row (%s store)', async (kind) => {
  const reserving = world(kind);
  const asked: string[] = [];
  const spy = <T extends object>(port: T): T =>
    new Proxy(port, {
      get: (target, name) => (...args: unknown[]) => {
        asked.push(String(name));
        return (target[name as keyof T] as (...given: unknown[]) => unknown)(...args);
      },
    });
  const watched = reserving.bootOver(spy);
  await watched.openDue(PART);
  expect(asked.splice(0)).toEqual(['insert']);
  await reserving.live.firstAttempt(WHOLE);
  expect(await watched.openDue(WHOLE)).toBe(true);
  expect(asked).toEqual(['insert', 'find', 'saveIf']);
});

describe.each(KINDS)('the store fails after the refund (%s store)', (kind) => {
  const { merchant, provider, providerChargeId, reference, subject } = WHOLE;
  const failure = { merchant, provider, providerChargeId, reference, subject, error: new Error('the database went away') };
  const listening = (sim: World, onStoreFailure: RefundRetrierDeps['onStoreFailure'], onProviderFailure = vi.fn()) =>
    createRefundRetrier({ gateway: sim.gateway, store: sim.store, host: sim.host, now: sim.now, onStoreFailure, onProviderFailure });

  it('the host hears the store error once, not as a provider failure, and the answer stays REFUNDED', async () => {
    const sim = world(kind);
    sim.storeDown.times = 1;
    const [store, provided] = [vi.fn(), vi.fn()];
    expect((await listening(sim, store, provided).firstAttempt(WHOLE)).kind).toBe('REFUNDED');
    expect(store.mock.calls).toEqual([[failure]]);
    expect(provided).not.toHaveBeenCalled();
  });

  it.each([
    ['throws', () => { throw new Error('tracker down'); }],
    ['rejects', () => Promise.reject(new Error('tracker down'))],
  ])('a reporter that %s changes nothing', async (_how, reporter) => {
    const paid = world(kind);
    paid.storeDown.times = 1;
    expect((await listening(paid, reporter).firstAttempt(WHOLE)).kind).toBe('REFUNDED');
  });

  it('a refund whose row closed reports nothing', async () => {
    const store = vi.fn();
    await listening(world(kind), store).firstAttempt(WHOLE);
    expect(store).not.toHaveBeenCalled();
  });
});
