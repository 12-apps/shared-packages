import { describe, expect, it } from 'vitest';

import { chargeStillFree, refundRowsOfCharge } from '../index';
import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import { endRefundSeriesFor } from '../core/refund-series-end';
import type { ChargeSnapshot } from '../core/types';
import { A, answered, MIN, STORES, WHOLE, world } from './refund-part-world';

/**
 * FUT-9338: a WHOLE refund undone while an attempt of it is claimed. The undo clears the claim, the one trace that a
 * send may have started, so what is left must say it: else the figure frees money that may be gone.
 */

const CAPTURE = 11_050;
/** The charge as it was stored before any refund: nothing read it since. */
const snapshot: ChargeSnapshot = {
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  status: 'PAID',
  amount: { amountCents: CAPTURE, currency: 'BRL' },
  refundedAmount: { amountCents: 0, currency: 'BRL' },
  method: 'CARD',
};

type World = ReturnType<typeof world>;
const WAYS = {
  end: (w: World) => w.retrier.end(WHOLE),
  endRefundSeriesFor: (w: World) => endRefundSeriesFor(w.store, WHOLE, new Date(w.clock.at)),
};
const EVERY = (Object.keys(STORES) as (keyof typeof STORES)[]).flatMap((kept) =>
  (Object.keys(WAYS) as (keyof typeof WAYS)[]).map((way) => ({ kept, way })),
);

const figure = async (w: World) => chargeStillFree(snapshot, await refundRowsOfCharge(w.store, WHOLE));
const DOUBT = { freeCents: 0, onTheWayCents: CAPTURE, unknown: true, reasons: ['SENT_UNANSWERED'] };
const FREE = { freeCents: CAPTURE, onTheWayCents: 0, unknown: false };

/** Attempt 1 answered `first`; the attempts after it answer `later`. */
async function asked(kept: keyof typeof STORES, first: 'NOT_YET' | 'REFUSED', later: World['provider']['script']) {
  const sim = world({ kept });
  sim.provider.script = [first, ...later];
  await sim.retrier.openDue(WHOLE);
  await sim.retrier.runDue();
  return sim;
}

/** Attempt 2's money left, and its process died before it wrote a word; its claim is over. */
async function died(kept: keyof typeof STORES) {
  const sim = await asked(kept, 'NOT_YET', ['OK']);
  sim.clock.at += 5 * MIN;
  sim.host.refunded.mockRejectedValueOnce(new Error('the process died'));
  await expect(sim.retrier.runDue()).rejects.toThrow('the process died');
  expect(sim.provider.back).toBe(CAPTURE);
  expect(await sim.row(WHOLE)).toMatchObject({ attempt: 2, refusal: 'NOT_YET', settledAt: null, claimedAt: expect.any(String) });
  sim.clock.at += REFUND_CLAIM_TTL_MS + 1_000;
  return sim;
}

describe.each(EVERY)('a whole refund undone with an attempt claimed ($kept, $way)', ({ kept, way }) => {
  const undo = WAYS[way];

  it('attempt 2 on the wire after a "not yet", and it lands: nothing is free, during or after', async () => {
    const w = await asked(kept, 'NOT_YET', ['OK']);
    const seen: { during?: unknown } = {};
    w.before('refund', 1, async () => {
      await undo(w);
      seen.during = await figure(w);
    });
    await w.sweepFor(6);
    expect(w.provider.back).toBe(CAPTURE);
    expect(seen.during).toMatchObject(DOUBT);
    expect(await figure(w)).toMatchObject(DOUBT);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN', claimedAt: null });
  });

  it('pressed after a "no" and undone on the wire, and it lands: nothing is free', async () => {
    const w = await asked(kept, 'REFUSED', ['OK']);
    w.before('refund', 1, () => undo(w));
    await w.retrier.press(WHOLE);
    expect(w.provider.back).toBe(CAPTURE);
    expect(await figure(w)).toMatchObject(DOUBT);
  });

  it('its process died after the send: nothing is free', async () => {
    const w = await died(kept);
    await undo(w);
    expect(await figure(w)).toMatchObject(DOUBT);
  });

  it.each(['REFUSED', 'NOT_YET', 'FAILED'] as const)('the attempt answers %s after the undo: the money is free again, and the series stays ended', async (answer) => {
    const sim = await asked(kept, 'NOT_YET', [answer]);
    sim.before('refund', 1, () => undo(sim));
    await sim.sweepFor(6);
    expect(sim.provider.sent).toHaveLength(2);
    expect(await sim.row(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal: answer === 'NOT_YET' ? 'NOT_YET' : 'REFUSED', claimedAt: null, nextAt: null });
    expect(await figure(sim)).toMatchObject(FREE);
  });

  it('the attempt proves after the undo that it never left: the row says what it said before', async () => {
    const w = await asked(kept, 'NOT_YET', ['UNSUPPORTED']);
    w.before('refund', 1, () => undo(w));
    await w.sweepFor(6);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal: 'NOT_YET' });
    expect(await figure(w)).toMatchObject(FREE);
  });

  it.each(['DOWN', 'LOST'] as const)('the attempt gets no answer (%s): still unknown', async (answer) => {
    const sim = await asked(kept, 'NOT_YET', [answer]);
    sim.before('refund', 1, () => undo(sim));
    await sim.sweepFor(6);
    expect(await figure(sim)).toMatchObject(DOUBT);
  });

  it('undone between two attempts, all answered: the money is free', async () => {
    const w = await asked(kept, 'NOT_YET', []);
    await undo(w);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal: 'NOT_YET' });
    expect(await figure(w)).toMatchObject(FREE);
  });

  it('undone, then asked under another claim that cannot read the charge, and undone again: still unknown', async () => {
    const w = await died(kept);
    await undo(w);
    const again = { ...WHOLE, boundTo: 'cancelled again' };
    w.provider.reads = [answered(503)];
    await w.retrier.press(again);
    expect(w.provider.sent).toHaveLength(2);
    await w.retrier.end(again);
    expect(await figure(w)).toMatchObject(DOUBT);
  });
});

describe.each(['memory', 'prisma'] as const)('a dead attempt of a whole refund, taken over before the undo (%s)', (kept) => {
  it('the attempt after it finds nothing owed and ends the series: still unknown', async () => {
    const w = await died(kept);
    w.host.stillOwed.mockResolvedValue(false);
    await w.retrier.runDue();
    expect(await w.row(WHOLE)).toMatchObject({ attempt: 3, settledHow: 'ENDED', refusal: 'UNKNOWN' });
    expect(await figure(w)).toMatchObject(DOUBT);
  });

  it('the attempt after it cannot read the charge, then the undo: still unknown', async () => {
    const w = await died(kept);
    w.provider.reads = [answered(503)];
    await w.retrier.runDue();
    expect(await w.row(WHOLE)).toMatchObject({ attempt: 3, settledAt: null, claimedAt: null });
    await w.retrier.end(WHOLE);
    expect(await figure(w)).toMatchObject(DOUBT);
  });

  it.each([
    ['is given up, then undone', true],
    ['is no longer owed', false],
  ])('it was the last one, and the series %s: still unknown', async (_name, owed) => {
    const sim = await asked(kept, 'NOT_YET', ['NOT_YET', 'OK']);
    await sim.sweepFor(5);
    sim.clock.at += 10 * MIN;
    sim.host.refunded.mockRejectedValueOnce(new Error('the process died'));
    await expect(sim.retrier.runDue()).rejects.toThrow('the process died');
    sim.clock.at += REFUND_CLAIM_TTL_MS + 1_000;
    sim.host.stillOwed.mockResolvedValue(owed);
    sim.provider.reads = [answered(503)];
    await sim.retrier.runDue();
    expect(await sim.row(WHOLE)).toMatchObject({ attempt: 3, claimedAt: null });
    await sim.retrier.end(WHOLE);
    expect(await figure(sim)).toMatchObject(DOUBT);
  });

  it('settled by hand, the hand act taken back, then undone: still unknown', async () => {
    const w = await died(kept);
    expect(await w.retrier.settleByHand(WHOLE)).toBe(true);
    await w.retrier.reopenByHand(WHOLE);
    await w.retrier.end(WHOLE);
    expect(await figure(w)).toMatchObject(DOUBT);
  });
});

describe('what the trace changes for the next ask', () => {
  it('pressed again under the same claim, the charge is read first: money found back is adopted, nothing sent', async () => {
    const w = await asked('memory', 'NOT_YET', ['LOST']);
    w.before('refund', 1, () => w.retrier.end(WHOLE));
    await w.sweepFor(6);
    await w.retrier.press(WHOLE);
    expect(w.provider.sent).toHaveLength(2);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'ADOPTED', refusal: null });
  });

  it('a late "no" never speaks over a series that started since', async () => {
    const w = await asked('memory', 'NOT_YET', ['REFUSED']);
    w.before('refund', 1, async () => {
      await w.retrier.end(WHOLE);
      await w.store.saveIf({ ...(await w.row(WHOLE))!, settledAt: null, settledHow: null, claimedAt: new Date(w.clock.at).toISOString() }, (await w.row(WHOLE))!.version);
    });
    await w.sweepFor(5);
    expect(await w.row(WHOLE)).toMatchObject({ settledAt: null, refusal: 'UNKNOWN', claimedAt: expect.any(String) });
  });

  it('a part undone on attempt 2 keeps saying what its own mark said', async () => {
    const w = world();
    w.provider.script = ['NOT_YET', 'OK'];
    await w.retrier.openDue(A);
    await w.retrier.runDue();
    w.before('refund', 1, () => w.retrier.end(A));
    await w.sweepFor(6);
    expect(await figure(w)).toMatchObject({ freeCents: CAPTURE - 1_000, onTheWayCents: 1_000, unknown: true });
  });

  it('a part undone while its attempt only reads the charge sent nothing: it is free', async () => {
    const w = world();
    w.provider.script = ['NOT_YET'];
    await w.retrier.openDue(A);
    await w.retrier.runDue();
    w.before('refreshCharge', 1, () => w.retrier.end(A));
    await w.sweepFor(6);
    expect(w.provider.sent).toHaveLength(1);
    expect(await figure(w)).toMatchObject(FREE);
  });

  it('a refund that came back is no open ask of the next claim: unread, that one knows of none', async () => {
    const w = await asked('memory', 'NOT_YET', ['OK']);
    await w.sweepFor(6);
    expect(await w.row(WHOLE)).toMatchObject({ settledHow: 'REFUNDED', refusal: 'NOT_YET' });
    w.provider.reads = [answered(503)];
    await w.retrier.press({ ...WHOLE, boundTo: 'cancelled again' });
    expect(await w.row(WHOLE)).toMatchObject({ settledAt: null, refusal: null });
  });
});
