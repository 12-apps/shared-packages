import { describe, expect, it, vi } from 'vitest';

import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import type { RefundSeriesKey } from '../core/refund-series-store';
import { answered, inDoubtRow, part, STORES, T0, world } from './refund-part-world';

/**
 * FUT-8058 F10: a process that dies while it READS the charge sent nothing. A part is a lost ask only when its row
 * says a send may have started, so an expired claim alone never keeps the money from the buyer. The provider
 * reports its refunded total from the start, and 1000 of the charge is back already.
 */

const REPORT = part('problem-report:r1', 1_000);
const OTHER_REPORT = part('problem-report:r2', 700);
const MISSING = part('shortage:s1', 3_200);
const REST = part('order', 6_100);

const kinds = Object.keys(STORES) as (keyof typeof STORES)[];

/** A charge with 1000 of it back by a refund the release before kept no row of: no stored part explains that total. */
async function unexplained(kept: keyof typeof STORES) {
  const w = world({ kept });
  w.provider.back = 1_000;
  w.provider.landed.push(1_000);
  return w;
}

/** The same 1000, back through a report's own refund, whose settled row explains it. */
async function reported(kept: keyof typeof STORES) {
  const w = world({ kept });
  await w.retrier.firstAttempt(REPORT);
  expect(w.provider.landed).toEqual([1_000]);
  return w;
}

/** `run` claims its attempt, and its process dies before the provider answers the read; then the claim runs out. */
async function diesReading(w: Awaited<ReturnType<typeof reported>>, key: RefundSeriesKey, run: () => Promise<unknown>) {
  const read = vi.fn(() => new Promise<never>(() => undefined));
  w.before('refreshCharge', 1, read);
  void run();
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  expect((await w.row(key))?.claimedAt).not.toBeNull();
  w.clock.at += REFUND_CLAIM_TTL_MS + 1_000;
}

describe.each(kinds.flatMap((kept) => [{ kept, back: 'explained', opened: reported }, { kept, back: 'not explained', opened: unexplained }]))('a process that died in its read sent nothing (FUT-8058 F10) · $kept store, the total $back', ({ kept, opened }) => {
  it('a report answered "not yet", then a dead read: the next attempt sends it once', async () => {
    const w = await opened(kept);
    w.provider.script = ['NOT_YET'];
    await w.retrier.firstAttempt(OTHER_REPORT);
    w.clock.at = Date.parse((await w.row(OTHER_REPORT))!.nextAt!) + 1_000;
    await diesReading(w, OTHER_REPORT, () => w.retrier.runDue());
    await w.sweepFor(3);
    expect(w.provider.landed).toEqual([1_000, 700]);
    expect(await w.row(OTHER_REPORT)).toMatchObject({ settledHow: 'REFUNDED' });
  });

  it('a missing item whose first job died reading: sent once', async () => {
    const w = await opened(kept);
    await w.retrier.openDue(MISSING);
    await diesReading(w, MISSING, () => w.retrier.runDue());
    await w.sweepFor(3);
    expect(w.provider.landed).toEqual([1_000, 3_200]);
  });

  it.each([
    ['the sweep', (w: Awaited<ReturnType<typeof reported>>) => w.sweepFor(3)],
    ['a second press', (w: Awaited<ReturnType<typeof reported>>) => w.retrier.press(REST)],
  ])('the rest of a cancelled pedido whose press died reading: %s sends it once', async (_who, goesOn) => {
    const w = await opened(kept);
    w.provider.script = ['REFUSED'];
    await w.retrier.firstAttempt(REST);
    expect(await w.row(REST)).toMatchObject({ refusal: 'REFUSED' });
    await diesReading(w, REST, () => w.retrier.press(REST));
    await goesOn(w);
    await w.sweepFor(3);
    expect(w.provider.landed).toEqual([1_000, 6_100]);
  });
});

describe.each(kinds)('a row the release before left UNKNOWN (FUT-8058 F10) · %s store', (kept) => {
  // 4.88.0 wrote UNKNOWN for reads that only failed. The exact sum of the settled parts proves nothing else left.
  it.each([
    ['is what its settled parts explain: the first press sends it', 0, [1_000, 6_100]],
    ['is higher than they explain: a person decides', 50, [1_000]],
  ])('a row 4.88.0 left UNKNOWN by failed reads, where the total %s', async (_what, elsewhere, landed) => {
    const w = await reported(kept);
    w.provider.back += elsewhere;
    await w.store.insert(inDoubtRow(REST, T0, { attempt: 4, nextAt: null, exhausted: true, reported: true, refundedBeforeCents: null, refundedBeforeAt: null }));
    await w.retrier.press(REST);
    expect(w.provider.landed).toEqual(landed);
  });
});

describe.each(kinds)('a part sent with no refunded total keeps the answer it had (FUT-8058) · %s store', (kept) => {
  it('refused, then pressed: sent once more, and never again', async () => {
    const w = world({ kept, readBack: false });
    w.provider.script = ['REFUSED'];
    await w.retrier.openDue(MISSING);
    await w.retrier.runDue();
    expect(await w.row(MISSING)).toMatchObject({ exhausted: true, refusal: 'REFUSED' });
    await w.retrier.press(MISSING);
    await w.retrier.press(MISSING);
    expect(w.provider.landed).toEqual([3_200]);
    expect(w.provider.sent).toHaveLength(2);
  });

  it('a press that could not send keeps the refusal from before its mark, so the next one sends', async () => {
    const w = world({ kept, readBack: false });
    w.provider.script = ['REFUSED', 'CREDENTIALS'];
    await w.retrier.openDue(MISSING);
    await w.retrier.runDue();
    await w.retrier.press(MISSING);
    expect(await w.row(MISSING)).toMatchObject({ refusal: 'REFUSED', settledAt: null });
    await w.sweepFor(3);
    expect(w.provider.landed).toEqual([3_200]);
  });

  it('a read that failed is not a send: the part still goes', async () => {
    const w = world({ kept, readBack: false });
    w.provider.reads = [answered(503)];
    await w.retrier.openDue(MISSING);
    await w.sweepFor(3);
    expect(w.provider.landed).toEqual([3_200]);
  });
});
