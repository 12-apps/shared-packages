import { describe, expect, it } from 'vitest';

import { chargeStillFree, refundRowsOfCharge } from '../index';
import type { RefundSeriesKey } from '../core/refund-series-store';
import type { ChargeSnapshot } from '../index';
import { A, answered, STORES, WHOLE, world } from './refund-part-world';

/**
 * FUT-9338: a refund undone while its ask is on the wire, then asked again. What the provider says to the new ask
 * says nothing of the old one, whose money may still leave: the figure keeps it until it is seen back. The same holds
 * for the next ask of one series, after one with no answer (FUT-8801).
 */

type World = ReturnType<typeof world>;
type Kept = keyof typeof STORES;
const CHARGED = 11_050;
const KEPT = Object.keys(STORES) as Kept[];
const anotherClaim = (key: RefundSeriesKey): RefundSeriesKey => ({ ...key, boundTo: 'asked-again' });
const CLAIMS = [['the same claim', (key: RefundSeriesKey) => key], ['another claim', anotherClaim]] as const;

const snapshotAt = (back: number): ChargeSnapshot => ({
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  method: 'CARD',
  amount: { amountCents: CHARGED, currency: 'BRL' },
  status: back === 0 ? 'PAID' : back >= CHARGED ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
  refundedAmount: { amountCents: back, currency: 'BRL' },
});
const figureOf = async (sim: World, back = 0) => chargeStillFree(snapshotAt(back), await refundRowsOfCharge(sim.store, WHOLE));
const holdsOf = (sim: World) => Math.max(0, CHARGED - sim.provider.back);

/** `first` is on the wire when it is undone and `again` is pressed; the provider answers `second` to that one, then `last` to the first. */
async function askedAgain(kept: Kept, first: RefundSeriesKey, again: RefundSeriesKey, second: World['provider']['script'][number], last: World['provider']['script'][number] = 'LOST') {
  const sim = world({ kept });
  sim.provider.script = [second, last];
  await sim.retrier.openDue(first);
  sim.before('refund', 1, async () => {
    await sim.retrier.end(first);
    await sim.retrier.press(again);
  });
  await sim.retrier.runDue();
  return sim;
}

const CASES = KEPT.flatMap((kept) =>
  CLAIMS.flatMap(([claim, claimOf]) =>
    (['REFUSED', 'NOT_YET', 'DOWN'] as const).flatMap((second) => [false, true].map((undone) => ({ kept, claim, claimOf, second, undone }))),
  ),
);

describe('an ask undone on the wire and asked again', () => {
  it.each(CASES)('$kept, whole, $claim says $second, undone again: $undone: the first ask still counts', async ({ kept, claimOf, second, undone }) => {
    const sim = await askedAgain(kept, WHOLE, claimOf(WHOLE), second);
    if (undone) await sim.retrier.end(claimOf(WHOLE));
    expect(sim.provider.back).toBe(CHARGED);
    // A live row can still be read back, an ended one cannot.
    expect(await figureOf(sim)).toMatchObject({ freeCents: 0, unknown: undone });
    expect(await sim.row(WHOLE)).toMatchObject({ refusal: 'UNKNOWN' });
  });

  it.each(CASES)('$kept, part, $claim says $second, undone again: $undone: the first ask still counts', async ({ kept, claimOf, second, undone }) => {
    const sim = await askedAgain(kept, A, claimOf(A), second);
    if (undone) await sim.retrier.end(claimOf(A));
    expect(sim.provider.back).toBe(1_000);
    expect((await figureOf(sim)).freeCents).toBeLessThanOrEqual(holdsOf(sim));
  });

  it.each(KEPT)('%s: the schedule and the host take the real answer, a "no" ends the series', async (kept) => {
    const sim = await askedAgain(kept, WHOLE, anotherClaim(WHOLE), 'REFUSED');
    expect(await sim.row(WHOLE)).toMatchObject({ boundTo: 'asked-again', refusal: 'UNKNOWN', exhausted: true, nextAt: null, settledAt: null });
    expect(sim.host.attempted).toHaveBeenCalledWith(expect.anything(), 'REFUSED', expect.anything());
    await sim.sweepFor(20);
    expect(sim.provider.sent).toHaveLength(2);
  });

  it.each(KEPT)('%s: a "not yet" is tried again on its own schedule', async (kept) => {
    const sim = await askedAgain(kept, WHOLE, anotherClaim(WHOLE), 'NOT_YET', 'DOWN');
    expect(await sim.row(WHOLE)).toMatchObject({ refusal: 'UNKNOWN', exhausted: false, settledAt: null });
    expect((await sim.row(WHOLE))!.nextAt).not.toBeNull();
    expect(sim.host.attempted).toHaveBeenCalledWith(expect.anything(), 'NOT_YET', expect.anything());
  });
});

/** What may follow; none of it is a word on the first ask. */
const AFTER: Record<string, (sim: World, key: RefundSeriesKey) => Promise<unknown>> = {
  'an undo': (sim, key) => sim.retrier.end(key),
  'a third ask that is refused': async (sim, key) => {
    await sim.retrier.end(key);
    sim.provider.reads = [answered(503)];
    sim.provider.script = ['REFUSED'];
    await sim.retrier.press({ ...key, boundTo: 'third' });
  },
  'a press that is refused': (sim, key) => {
    sim.provider.reads = [answered(503)];
    sim.provider.script = ['REFUSED'];
    return sim.retrier.press(key);
  },
  'an automatic ask of another claim': async (sim, key) => {
    await sim.retrier.end(key);
    await sim.retrier.openDue({ ...key, boundTo: 'third' });
  },
};
const FOLLOWED = KEPT.flatMap((kept) => Object.keys(AFTER).map((after) => ({ kept, after })));

describe('what follows the refused second ask', () => {
  it.each(FOLLOWED)('$kept: $after keeps the first ask open', async ({ kept, after }) => {
    const sim = await askedAgain(kept, WHOLE, anotherClaim(WHOLE), 'REFUSED');
    await AFTER[after]!(sim, anotherClaim(WHOLE));
    expect((await figureOf(sim)).freeCents).toBe(0);
    expect(await sim.row(WHOLE)).toMatchObject({ refusal: 'UNKNOWN' });
  });

  it.each(KEPT)('%s: a press reads the charge and finds the money back', async (kept) => {
    const sim = await askedAgain(kept, WHOLE, anotherClaim(WHOLE), 'REFUSED');
    await sim.retrier.press(anotherClaim(WHOLE));
    expect(await sim.row(WHOLE)).toMatchObject({ settledHow: 'ADOPTED' });
    expect(sim.provider.sent).toHaveLength(2);
    expect(await figureOf(sim, CHARGED)).toMatchObject({ freeCents: 0, unknown: false });
  });

  it.each(KEPT)('%s: a press reads the charge and sends when nothing came back', async (kept) => {
    const sim = await askedAgain(kept, WHOLE, anotherClaim(WHOLE), 'REFUSED', 'DOWN');
    await sim.retrier.press(anotherClaim(WHOLE));
    expect(sim.provider.back).toBe(CHARGED);
    expect(await sim.row(WHOLE)).toMatchObject({ settledHow: 'REFUNDED' });
  });
});

describe('a hand settle after the refused second ask', () => {
  it.each(KEPT)('%s: reopened and refused, the first ask still counts', async (kept) => {
    const again = anotherClaim(WHOLE);
    const sim = await askedAgain(kept, WHOLE, again, 'REFUSED');
    expect(await sim.retrier.settleByHand(again)).toBe(true);
    expect((await figureOf(sim)).freeCents).toBe(0);
    await sim.retrier.reopenByHand(again);
    sim.provider.reads = [answered(503)];
    sim.provider.script = ['REFUSED'];
    await sim.retrier.press(again);
    expect(await sim.row(WHOLE)).toMatchObject({ settledAt: null, refusal: 'UNKNOWN' });
    expect((await figureOf(sim)).freeCents).toBe(0);
  });
});

/** A part's row stands for every ask of it that is still open, whatever came of the others. */
const LANDED_TWICE = KEPT.flatMap((kept) => CLAIMS.flatMap(([claim, claimOf]) => (['OK', 'LOST'] as const).map((second) => ({ kept, claim, claimOf, second }))));

describe('two asks of one part that both land', () => {
  it.each(LANDED_TWICE)('$kept, $claim, the second says $second: both are counted before the snapshot shows either', async ({ kept, claimOf, second }) => {
    const sim = await askedAgain(kept, A, claimOf(A), second);
    expect(sim.provider.back).toBe(2_000);
    expect(await figureOf(sim)).toMatchObject({ freeCents: CHARGED - 2_000 });
    // Once the snapshot shows them, the two asks explain the whole total: nothing is counted a third time.
    expect(await figureOf(sim, 2_000)).toMatchObject({ returnedCents: 2_000, freeCents: CHARGED - 2_000 });
  });

  it.each(KEPT)('%s: a part that came back over an open ask, asked by a third claim and refused, keeps that ask', async (kept) => {
    const sim = await askedAgain(kept, A, anotherClaim(A), 'OK', 'DOWN');
    sim.provider.script = ['REFUSED'];
    await sim.retrier.press({ ...A, boundTo: 'third' });
    expect((await figureOf(sim)).freeCents).toBeLessThanOrEqual(CHARGED - 1_000);
    expect(await sim.row(A)).toMatchObject({ boundTo: 'third', refusal: 'UNKNOWN' });
  });

  it.each(KEPT)('%s: one ask seen back leaves the other open', async (kept) => {
    const sim = await askedAgain(kept, A, A, 'LOST', 'DOWN');
    await sim.sweepFor(6);
    expect(await sim.row(A)).toMatchObject({ settledHow: 'ADOPTED' });
    expect((await figureOf(sim, 1_000)).freeCents).toBe(CHARGED - 2_000);
  });

  it.each(KEPT)('%s: the only open ask seen back leaves none', async (kept) => {
    const sim = await askedAgain(kept, A, A, 'NOT_YET', 'LOST');
    await sim.sweepFor(6);
    expect(await sim.row(A)).toMatchObject({ settledHow: 'ADOPTED', lastSentCents: null });
    expect(await figureOf(sim, 1_000)).toMatchObject({ freeCents: CHARGED - 1_000, unknown: false });
  });

  it.each(KEPT)('%s: three asks with no answer count three times', async (kept) => {
    const sim = world({ kept });
    sim.provider.script = ['LOST', 'LOST', 'LOST'];
    const undoneAndPressed = async () => {
      await sim.retrier.end(A);
      await sim.retrier.press(A);
    };
    await sim.retrier.openDue(A);
    sim.before('refund', 1, () => {
      sim.before('refund', 1, undoneAndPressed);
      return undoneAndPressed();
    });
    await sim.retrier.runDue();
    expect(sim.provider.back).toBe(3_000);
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - 3_000);
  });
});

const LATER = KEPT.flatMap((kept) => ([['whole', WHOLE, CHARGED], ['part', A, 1_000]] as const).flatMap(([what, key, cents]) => (['REFUSED', 'NOT_YET', 'FAILED'] as const).map((says) => ({ kept, what, key, cents, says }))));

describe('no answer, then the same claim asked again, never undone', () => {
  it.each(LATER)('$kept, $what: a send that stalls past its claim, a next one that says $says, then the first lands', async ({ kept, key, cents, says }) => {
    const sim = world({ kept });
    sim.provider.script = [says, 'LOST'];
    await sim.retrier.openDue(key);
    sim.before('refund', 1, () => sim.sweepFor(4));
    await sim.retrier.runDue();
    expect(sim.provider.back).toBeGreaterThanOrEqual(cents);
    expect((await figureOf(sim)).freeCents).toBeLessThanOrEqual(CHARGED - cents);
    expect(await sim.row(key)).toMatchObject({ refusal: 'UNKNOWN' });
  });

  it.each(LATER.filter(({ says }) => says === 'REFUSED'))('$kept, $what: a "no" ends the series and the host hears it, and the row stays unknown', async ({ kept, key, cents }) => {
    const sim = world({ kept });
    sim.provider.script = ['DOWN', 'REFUSED'];
    await sim.retrier.openDue(key);
    await sim.sweepFor(40);
    expect(sim.provider.sent).toHaveLength(2);
    expect((sim.host.attempted.mock.calls as unknown[][]).map((call) => call[1])).toEqual(['UNKNOWN', 'REFUSED']);
    expect(await sim.row(key)).toMatchObject({ refusal: 'UNKNOWN', exhausted: true, nextAt: null, settledAt: null });
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - cents);
    // The way out: a press reads the charge and sends.
    sim.provider.script = ['OK'];
    await sim.retrier.press(key);
    expect(sim.provider.back).toBe(cents);
    expect(await sim.row(key)).toMatchObject({ settledHow: 'REFUNDED', refusal: null });
  });

  it.each(LATER.filter(({ says }) => says === 'REFUSED'))('$kept, $what: a first ask that never left the host, or is refused, frees nothing', async ({ kept, key, cents }) => {
    const sim = world({ kept });
    sim.provider.script = ['DOWN', 'REFUSED', 'CREDENTIALS', 'REFUSED'];
    await sim.retrier.openDue(key);
    await sim.sweepFor(40);
    await expect(sim.retrier.firstAttempt(key)).rejects.toThrow('not connected');
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - cents);
    await expect(sim.retrier.firstAttempt(key)).resolves.toMatchObject({ kind: 'REFUSED' });
    expect((await figureOf(sim)).freeCents).toBe(CHARGED - cents);
    expect(await sim.row(key)).toMatchObject({ settledHow: 'ENDED', refusal: 'UNKNOWN', ...(cents === CHARGED ? {} : { refundedBeforeCents: 0 }) });
  });

  it.each(LATER.filter(({ says }) => says !== 'FAILED'))('$kept, $what: the only ask says $says, and that is what the row says', async ({ kept, key, says }) => {
    const sim = world({ kept });
    sim.provider.script = [says];
    await sim.retrier.openDue(key);
    await sim.retrier.runDue();
    expect(await sim.row(key)).toMatchObject({ refusal: says });
  });
});
