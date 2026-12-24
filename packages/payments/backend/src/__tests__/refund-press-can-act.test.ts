import { describe, expect, it } from 'vitest';

import { pressCanAct } from '../refund-retry-public';
import { A, STORES, WHOLE, world } from './refund-part-world';

/**
 * FUT-8058: "try again" is offered only while a press could send or settle something. A part sent once to a provider
 * that reports no refunded total is never sent again, so a press on it comes to nothing. Each answer here is held
 * against what the press then does.
 */

const CAPTURE = 11_050;
const BLIND = { reportsTotal: false, capturedCents: CAPTURE, wentBackCents: 0 };
const stores = (['memory', 'prisma'] as const).map((kept) => ({ kept }));
type World = ReturnType<typeof world>;

/** The part asked once, answered `answer`, and left until its series is over. */
async function asked(kept: keyof typeof STORES, answer: World['provider']['script'][number], key = A, readBack = false): Promise<World> {
  const w = world({ kept, readBack });
  w.provider.script = [answer, answer, answer, answer];
  await w.retrier.firstAttempt(key);
  await w.sweepFor(180);
  return w;
}

describe('whether a press could come to anything', () => {
  it.each(stores.flatMap((one) => (['LOST', 'DOWN'] as const).map((answer) => ({ ...one, answer }))))('a part asked blind with no answer ($answer): no, and the press sends nothing ($kept)', async ({ kept, answer }) => {
    const w = await asked(kept, answer);
    expect(w.provider.sent).toEqual([1_000]);
    expect(pressCanAct((await w.row(A))!, BLIND)).toBe(false);
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
    expect(await w.row(A)).toMatchObject({ settledAt: null, refusal: 'UNKNOWN', exhausted: true });
  });

  it.each(stores)('a part the provider answered "no": yes, and the press sends it ($kept)', async ({ kept }) => {
    const w = await asked(kept, 'REFUSED');
    const before = w.provider.sent.length;
    expect(pressCanAct((await w.row(A))!, BLIND)).toBe(true);
    w.provider.script = ['OK'];
    await w.retrier.press(A);
    expect(w.provider.sent).toHaveLength(before + 1);
    expect(await w.row(A)).toMatchObject({ settledHow: 'REFUNDED' });
  });

  it.each(stores)('a provider that reports its total: yes, and the press sends what the total shows never left ($kept)', async ({ kept }) => {
    const w = await asked(kept, 'DOWN');
    w.provider.readBack = true;
    w.provider.script = ['OK'];
    expect(pressCanAct((await w.row(A))!, { ...BLIND, reportsTotal: true })).toBe(true);
    await w.retrier.press(A);
    expect(await w.row(A)).toMatchObject({ settledHow: 'REFUNDED' });
  });

  it.each(stores)('the whole charge: yes, whatever came of it ($kept)', async ({ kept }) => {
    const w = await asked(kept, 'DOWN', WHOLE);
    expect(pressCanAct((await w.row(WHOLE))!, BLIND)).toBe(true);
  });

  it.each(stores)('a part that ends the charge: yes, for the charge then reads refunded; one cent short of it: no ($kept)', async ({ kept }) => {
    const w = await asked(kept, 'LOST');
    const row = (await w.row(A))!;
    expect(pressCanAct(row, { ...BLIND, wentBackCents: CAPTURE - 1_000 })).toBe(true);
    expect(pressCanAct(row, { ...BLIND, wentBackCents: CAPTURE - 1_001 })).toBe(false);
  });

  it.each(stores)('a capture nobody knows: yes, since nothing says a press is useless ($kept)', async ({ kept }) => {
    const w = await asked(kept, 'LOST');
    expect(pressCanAct((await w.row(A))!, { ...BLIND, capturedCents: null })).toBe(true);
  });
});
