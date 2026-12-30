import { describe, expect, it } from 'vitest';
import { UnsupportedOperationError } from '../core/errors';
import { REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import { endRefundSeriesFor } from '../core/refund-series-end';
import { type Answer, CAPTURE, PART, SEC, STEPS, upTo, WHOLE, world } from './refund-first-world';

/** FUT-8466: `firstAttempt` of a whole charge stores its row and claim before the provider is asked. */
describe.each(['memory', 'prisma'] as const)('the whole charge, asked from the request (%s store)', (kind) => {
  const again = { ...WHOLE, boundTo: 'another claim' };

  /** Every read and write one call makes, in order. */
  async function traced(answer: Answer, landedBefore = 0) {
    const w = world(kind);
    if (landedBefore > 0) w.landed.push(landedBefore);
    w.script(WHOLE, answer);
    const trace: string[] = [];
    const spied = <T extends object>(port: T): T =>
      new Proxy(port, {
        get: (target, name) => (...args: unknown[]) => {
          trace.push(String(name));
          return (Reflect.get(target, name) as (...all: unknown[]) => unknown).apply(target, args);
        },
      });
    const { kind: outcome } = await w.bootOver(spied).firstAttempt(WHOLE);
    return { outcome, trace };
  }

  it.each([
    ['OK', 0, 'REFUNDED', ['insert', 'refund', 'saveIf']],
    ['OK', CAPTURE, 'ADOPTED', ['insert', 'refund', 'saveIf', 'refreshCharge']],
    ['NOT_YET', 0, 'NOT_YET', ['insert', 'refund', 'saveIf', 'attempted']],
    ['DOWN', 0, 'UNKNOWN', ['insert', 'refund', 'saveIf', 'attempted']],
    ['REFUSED', 0, 'REFUSED', ['insert', 'refund', 'saveIf', 'saveIf']],
    ['FAILED', 0, 'REFUNDED', ['insert', 'refund', 'saveIf', 'saveIf']],
  ] as const)('1. answered %s with %s back: the row is stored first, and no read is added', async (answer, landedBefore, outcome, trace) => {
    expect(await traced(answer, landedBefore)).toEqual({ outcome, trace });
  });

  it('2. on the wire: the row is there, held, and says it may have been asked', async () => {
    const sim = world(kind);
    const sending = await sim.onTheWire((retrier) => retrier.firstAttempt(WHOLE, { reason: 'buyer asked' }));
    const row = await sim.stored(WHOLE);
    expect(row).toMatchObject({ series: 1, attempt: 1, refusal: 'UNKNOWN', settledAt: null, exhausted: false });
    expect(sim.live.viewOf(row)).toMatchObject({ inFlight: true, refusal: null });
    expect(sim.inputs[0]).toMatchObject({ reason: 'buyer asked', signal: expect.any(AbortSignal) });
    await sending.finish();
    expect(await sim.stored(WHOLE)).toMatchObject({ settledHow: 'REFUNDED', refusal: null });
  });

  it('3. the process dies at every step: nothing stored and nothing sent, or it goes back once', async () => {
    const phases = new Set<string>();
    for (const how of ['sweep', 'press'] as const) {
      for (const i of upTo(STEPS)) {
        const sim = world(kind);
        if (!(await sim.start((retrier) => retrier.firstAttempt(WHOLE)).step(i))) break;
        const row = await sim.stored(WHOLE);
        phases.add(!row ? 'before the row' : sim.sent.length === 0 ? 'before the send' : 'after the send');
        if (!row) expect(sim.sent).toEqual([]);
        sim.later(REFUND_CLAIM_TTL_MS + SEC);
        if (how === 'press') await sim.live.press(WHOLE);
        await sim.sweepFor(40);
        await sim.live.press(WHOLE);
        expect([how, i, sim.sent, sim.landed]).toEqual([how, i, [CAPTURE], [CAPTURE]]);
      }
    }
    expect([...phases]).toEqual(['before the row', 'before the send', 'after the send']);
  });

  it('4. the settle fails after the provider paid: the host hears REFUNDED, and nothing is sent again', async () => {
    const sim = world(kind);
    sim.storeDown.times = 1;
    expect(await sim.live.firstAttempt(WHOLE)).toMatchObject({ kind: 'REFUNDED', snapshot: { status: 'REFUNDED' } });
    expect(await sim.stored(WHOLE)).toMatchObject({ settledAt: null, refusal: 'UNKNOWN' });
    await sim.sweepFor(10);
    await sim.live.press(WHOLE);
    expect(sim.sent).toEqual([CAPTURE]);
    expect(await sim.stored(WHOLE)).toMatchObject({ settledHow: 'ADOPTED' });
  });

  it('4b. a refusal that cannot be written: the error reaches the host, never an answer it could free the claim on', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'REFUSED');
    sim.storeDown.times = 1;
    await expect(sim.live.firstAttempt(WHOLE)).rejects.toThrow('the database went away');
    expect(await sim.stored(WHOLE)).toMatchObject({ settledAt: null, refusal: 'UNKNOWN' });
  });

  it('5. decided before the send: the error reaches the host, the row ends and says nothing was asked', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'UNSUPPORTED');
    await expect(sim.live.firstAttempt(WHOLE)).rejects.toBeInstanceOf(UnsupportedOperationError);
    expect(await sim.stored(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal: null });
    await sim.sweepFor(40);
    expect(sim.sent).toHaveLength(1);
  });

  it('6. FAILED, told by the host: the series is open on the no-answer schedule and goes back later', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'FAILED');
    expect(await sim.live.firstAttempt(WHOLE)).toMatchObject({ kind: 'REFUNDED', snapshot: { status: 'FAILED' } });
    expect(await sim.live.failedAnswer!(WHOLE)).toMatchObject({ kind: 'UNKNOWN', row: { attempt: 1, of: 4, exhausted: false } });
    await sim.sweepFor(10);
    expect(sim.landed).toEqual([CAPTURE]);
  });

  it('7. two requests at once ask once; a third after the money is back answers ADOPTED', async () => {
    const sim = world(kind);
    const two = await Promise.all([sim.live.firstAttempt(WHOLE), sim.live.firstAttempt(WHOLE)]);
    expect(two.map((result) => result.kind).sort()).toEqual(['REFUNDED', 'UNKNOWN']);
    expect(await sim.live.firstAttempt(WHOLE)).toEqual({ kind: 'ADOPTED', refundedCents: CAPTURE });
    expect(sim.sent).toEqual([CAPTURE]);
  });

  it('7b. settled by hand, on a provider with no refunded total: the same claim asks nothing again', async () => {
    const sim = world(kind, { readBack: false });
    sim.script(WHOLE, 'DOWN');
    await sim.live.firstAttempt(WHOLE);
    await sim.live.settleByHand(WHOLE);
    expect(await sim.live.firstAttempt(WHOLE)).toMatchObject({ kind: 'ADOPTED' });
    expect(sim.sent).toHaveLength(1);
  });

  it('8. a reserved row is left to its run: the request sends nothing over it', async () => {
    const sim = world(kind);
    await sim.reserve(WHOLE);
    expect(await sim.live.firstAttempt(WHOLE)).toMatchObject({ kind: 'UNKNOWN', row: { attempt: 0 } });
    expect(sim.calls).toEqual([]);
  });

  it('9. a new claim beside another claim\'s refund on the wire sends nothing', async () => {
    const sim = world(kind);
    const first = await sim.onTheWire((retrier) => retrier.firstAttempt(WHOLE));
    expect(await sim.live.firstAttempt(again)).toMatchObject({ kind: 'UNKNOWN', row: null });
    await first.finish();
    expect(sim.sent).toEqual([CAPTURE]);
  });

  it('10. a new claim after a refusal reads the charge first, then sends', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'REFUSED');
    expect(await sim.live.firstAttempt(WHOLE)).toMatchObject({ kind: 'REFUSED' });
    const before = sim.calls.length;
    expect(await sim.live.firstAttempt(again)).toMatchObject({ kind: 'REFUNDED' });
    expect(sim.calls.slice(before)).toEqual(['read', 'send']);
    expect(sim.landed).toEqual([CAPTURE]);
  });

  it('11. the money landed under the claim before: the new claim adopts it and sends nothing', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'LOST');
    await sim.live.firstAttempt(WHOLE);
    await sim.live.end(WHOLE);
    expect(await sim.live.firstAttempt(again)).toEqual({ kind: 'ADOPTED', refundedCents: CAPTURE });
    expect(sim.sent).toEqual([CAPTURE]);
  });

  it('12. maybe asked before, and the charge cannot be read: the new claim sends nothing', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'LOST');
    await sim.live.firstAttempt(WHOLE);
    await sim.live.end(WHOLE);
    sim.unreadable.now = true;
    expect(await sim.live.firstAttempt(again)).toMatchObject({ kind: 'UNKNOWN', row: { exhausted: false } });
    expect(sim.sent).toEqual([CAPTURE]);
  });

  it.each([
    ['REFUSED', { kind: 'REFUSED' }],
    ['DOWN', { kind: 'UNKNOWN', row: null }],
    ['OK', { kind: 'REFUNDED' }],
    ['FAILED', { kind: 'REFUNDED', snapshot: { status: 'FAILED' } }],
  ] as const)('13. undone while the provider answers %s: the host still hears that answer, and the series stays ended', async (answer, heard) => {
    const w = world(kind);
    w.script(WHOLE, answer);
    const box: { result?: unknown } = {};
    const request = await w.onTheWire(async (retrier) => void (box.result = await retrier.firstAttempt(WHOLE)));
    await w.live.end(WHOLE);
    await request.finish();
    expect(box.result).toMatchObject(heard);
    expect(await w.stored(WHOLE)).toMatchObject({ settledHow: 'ENDED' });
  });

  it('13b. undone while the ask turns out never sent: the error still reaches the host', async () => {
    const sim = world(kind);
    sim.script(WHOLE, 'UNSUPPORTED');
    const sending = await sim.onTheWire((retrier) => expect(retrier.firstAttempt(WHOLE)).rejects.toBeInstanceOf(UnsupportedOperationError));
    await sim.live.end(WHOLE);
    await sending.finish();
    expect(await sim.stored(WHOLE)).toMatchObject({ settledHow: 'ENDED' });
  });

  it('14. undone after its process died on the wire: the host keeps its claim, for the ask may have landed', async () => {
    const sim = world(kind);
    await sim.onTheWire((retrier) => retrier.firstAttempt(WHOLE));
    sim.later(REFUND_CLAIM_TTL_MS + SEC);
    const { merchant, reference, subject, boundTo } = WHOLE;
    expect(await endRefundSeriesFor(sim.store, { merchant, reference, subject, boundTo }, sim.now())).toEqual({ ended: true, clearClaim: false });
  });

  it.each([
    ['answered "not yet"', 'NOT_YET', 'NOT_YET'],
    ['got no answer', 'DOWN', 'UNKNOWN'],
  ] as const)('14b. no longer owed after an ask that %s: the ended row says so, for no new ask was made', async (_name, answer, refusal) => {
    const w = world(kind);
    w.script(WHOLE, answer);
    await w.live.firstAttempt(WHOLE);
    w.owed.now = false;
    await w.sweepFor(40);
    expect(await w.stored(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal });
    expect(w.sent).toHaveLength(1);
  });

  it('14c. reserved, and no longer owed when it runs: nothing is asked, and the ended row says nothing was', async () => {
    const sim = world(kind);
    await sim.reserve(WHOLE);
    sim.owed.now = false;
    await sim.live.runDue();
    expect(await sim.stored(WHOLE)).toMatchObject({ settledHow: 'ENDED', refusal: null });
    expect(sim.sent).toEqual([]);
  });

  it('15. [control] a part: its row is there, held and with its baseline, while the provider has not answered', async () => {
    const sim = world(kind);
    const sending = await sim.onTheWire((retrier) => retrier.firstAttempt(PART));
    const row = await sim.stored(PART);
    expect(sim.live.viewOf(row)).toMatchObject({ inFlight: true });
    expect(row?.refundedBeforeCents).toBe(0);
    await sending.finish();
    expect(sim.sent).toEqual([1_000]);
  });
});
