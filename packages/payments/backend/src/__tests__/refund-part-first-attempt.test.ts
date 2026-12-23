import { describe, expect, it, vi } from 'vitest';

import { PaymentsError, ProviderRequestError } from '../core/errors';
import { createRefundRetrier } from '../core/refund-series';
import { deferredPart, fencedOff } from '../core/refund-series-part';
import type { RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import { createMemoryRefundRetryStore } from '../memory';

/**
 * FUT-5306, the engine's own rules around the contract (`refund-sibling-reread.test.ts`): what a
 * part's first attempt stores and answers, what a press does when an answer was lost before a row
 * existed, and what a waiting part costs. Each case names the rule it holds.
 */

const MIN = 60_000;
const T0 = Date.parse('2026-12-21T15:00:00.000Z');
const CAPTURE = 11_050;

const part = (subject: string, amountCents: number | null): RefundSeriesKey => ({
  merchant: { kind: 'TENANT', id: 'tenant-1' },
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  reference: 'ref-1',
  subject,
  boundTo: subject,
  cause: 'test',
  amountCents,
});
const A = part('part:a', 1_000);
const B = part('part:b', 700);
const WHOLE = part('order', null);

type Answer = 'OK' | 'LOST' | 'DOWN' | 'REFUSED' | 'FAILED' | 'NOT_CONNECTED';
const answered = (httpStatus: number) => new ProviderRequestError('pagbank', `answered ${httpStatus}`, { httpStatus });
const notConnected = () => new PaymentsError('NotConnected', 'the store is not connected');

/** What happens just before the `nth` call of a method from now on: another process at work. */
interface Interruption { name: string; nth: number; run: () => unknown }

/** Every method of `port`, each call's name written to `calls`, an interruption run in its place. */
const counted = <T extends object>(port: T, calls: string[], interruptions: Interruption[]): T =>
  new Proxy(port, {
    get(target, name) {
      const method = Reflect.get(target, name) as (...args: unknown[]) => unknown;
      return async (...args: unknown[]) => {
        calls.push(String(name));
        for (const one of interruptions.filter((each) => each.name === name)) {
          one.nth -= 1;
          if (one.nth === 0) await one.run();
        }
        return method.apply(target, args);
      };
    },
  });

function world({ readBack = true } = {}) {
  const clock = { at: T0 };
  const calls: string[] = [];
  const interruptions: Interruption[] = [];
  const provider = { back: 0, sent: [] as number[], reasons: [] as (string | undefined)[], script: [] as Answer[], reads: [] as Error[], readBack };
  const gateway = {
    async refund(_merchant: unknown, _provider: unknown, input: { amount?: { amountCents: number }; reason?: string }) {
      const next = provider.script.shift() ?? 'OK';
      if (next === 'NOT_CONNECTED') throw notConnected();
      const cents = input.amount?.amountCents ?? CAPTURE - provider.back;
      provider.sent.push(cents);
      provider.reasons.push(input.reason);
      if (next === 'DOWN') throw answered(503);
      if (next === 'REFUSED') throw answered(422);
      const status = next === 'FAILED' ? ('FAILED' as const) : ('REFUNDED' as const);
      if (status === 'REFUNDED') provider.back += cents;
      if (next === 'LOST') throw answered(504);
      return { provider: 'pagbank', providerChargeId: 'CHAR_1', providerRefundId: `r${provider.sent.length}`, status, amount: { amountCents: cents, currency: 'BRL' } };
    },
    async refreshCharge() {
      const failure = provider.reads.shift();
      if (failure) throw failure;
      return {
        status: provider.back > 0 ? ('PARTIALLY_REFUNDED' as const) : ('PAID' as const),
        amount: { amountCents: CAPTURE, currency: 'BRL' },
        ...(provider.readBack ? { refundedAmount: { amountCents: provider.back, currency: 'BRL' } } : {}),
      };
    },
  };
  const store = createMemoryRefundRetryStore();
  const host = { stillOwed: vi.fn(async () => true), attempted: vi.fn(async () => undefined), refunded: vi.fn(async () => undefined) };
  const onProviderFailure = vi.fn();
  const retrier = createRefundRetrier({ gateway: counted(gateway, calls, interruptions), store: counted(store, calls, interruptions), host, onProviderFailure, now: () => new Date(clock.at) });
  const row = (key: RefundSeriesKey) => store.find('pagbank', 'CHAR_1', key.subject);
  /** `run`, just before the `nth` call of `name` counted from now. */
  const before = (name: string, nth: number, run: () => unknown) => void interruptions.push({ name, nth, run });
  /** The sweep, once a minute. */
  const sweepFor = async (minutes: number) => {
    for (let minute = 0; minute < minutes; minute += 1) {
      clock.at += MIN;
      await retrier.runDue();
    }
  };
  /** `key` asked by the sweep until it ran out, its first send answering `answer` and nothing proven after. */
  const ranOut = async (key: RefundSeriesKey, answer: 'LOST' | 'DOWN') => {
    provider.script = [answer];
    await retrier.openDue(key);
    await retrier.runDue();
    provider.reads = [answered(503), answered(503), answered(503)];
    await sweepFor(20);
    expect(await row(key)).toMatchObject({ exhausted: true, settledAt: null });
  };
  return { clock, calls, provider, store, host, onProviderFailure, retrier, row, before, sweepFor, ranOut };
}

describe('a lost answer, on a provider that reports no refunded total (O1)', () => {
  it.each(['firstAttempt', 'press'] as const)('asked by %s: a later press sends nothing and the part stays pending', async (ask) => {
    const { clock, provider, retrier, sweepFor } = world({ readBack: false });
    provider.script = ['LOST'];
    await retrier[ask](A);
    for (let presses = 0; presses < 2; presses += 1) {
      clock.at += 5 * MIN;
      expect(await retrier.press(A)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', nextAt: null });
      await sweepFor(30);
    }
    expect(provider.sent).toEqual([1_000]);
    expect(provider.back).toBe(1_000);
  });

  it('the first attempt answers that no attempt follows, and the tracker hears once', async () => {
    const w = world({ readBack: false });
    w.provider.script = ['LOST'];
    expect(await w.retrier.firstAttempt(A)).toMatchObject({ kind: 'UNKNOWN', row: null });
    expect(await w.retrier.find(A)).toBeNull();
    expect(w.onProviderFailure).toHaveBeenCalledTimes(1);
    expect(w.host.attempted).not.toHaveBeenCalled();
  });
});

describe('an answer lost before a row was kept (O2)', () => {
  it('money no part accounts for, at least the part: the press sends nothing and keeps no baseline', async () => {
    const w = world();
    w.provider.back = 1_000;
    expect(await w.retrier.press(A)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN' });
    w.clock.at += 5 * MIN;
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([]);
    expect((await w.row(A))?.refundedBeforeCents ?? null).toBeNull();
  });

  it('less than the part unaccounted for: nobody can tell whose it is, so nothing is sent and a person looks', async () => {
    const w = world();
    w.provider.back = 999;
    expect(await w.retrier.press(A)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', nextAt: null });
    await w.sweepFor(30);
    expect(w.provider.sent).toEqual([]);
  });

  it('all of it a sibling\'s, proven back: the part is sent', async () => {
    const w = world();
    const larger = part('part:c', 2_000);
    await w.retrier.firstAttempt(larger);
    w.clock.at += MIN;
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([2_000, 1_000]);
  });

  const settled = (settledHow: RefundSeriesRow['settledHow']) => ({ settledAt: new Date(T0 - MIN).toISOString(), settledHow, nextAt: null, refusal: null });
  const neverAsked = { attempt: 0, refusal: null, refundedBeforeCents: null, refundedBeforeAt: null };
  it.each([
    ['refunded, and the total is its amount', settled('REFUNDED'), 700, [1_000]],
    ['adopted, and the total is its amount', settled('ADOPTED'), 700, [1_000]],
    ['refunded, and the total is one cent more', settled('REFUNDED'), 701, []],
    ['refunded, and the total is one cent less', settled('REFUNDED'), 699, []],
    ['refunded, and the total is zero', settled('REFUNDED'), 0, []],
    ['refunded with no amount recorded', { ...settled('REFUNDED'), amountCents: null }, 700, []],
    ['settled by hand', settled('BY_HAND'), 700, []],
    ['ended', settled('ENDED'), 700, []],
    ['out of attempts, its answer unknown', { exhausted: true, nextAt: null }, 700, []],
    ['pending, never asked', neverAsked, 700, []],
  ])('only a settled sibling explains money, and exactly: %s', async (_what, sibling, total, sent) => {
    const { provider, retrier, store } = world();
    await store.insert(inDoubtRow(B, T0 - 10 * MIN, sibling));
    provider.back = total;
    const pressed = await retrier.press(A);
    expect(provider.sent).toEqual(sent);
    if (sent.length === 0) expect(pressed).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', nextAt: null });
  });
});

describe('a part held back by a sibling in doubt before its first ask (O3, O5)', () => {
  const siblingInDoubt = async (w: ReturnType<typeof world>) => {
    w.provider.script = ['DOWN'];
    await w.retrier.firstAttempt(B);
    w.host.attempted.mockClear();
    w.calls.length = 0;
    w.clock.at += 1_000;
  };

  it('a first press reads nothing and sends nothing: it is kept as due, and the sweep sends it', async () => {
    const w = world();
    await siblingInDoubt(w);
    expect(await w.retrier.press(A)).toMatchObject({ attempt: 0, exhausted: false, inFlight: false });
    expect(w.calls.filter((call) => call === 'refreshCharge' || call === 'refund')).toEqual([]);
    await w.sweepFor(3);
    expect(w.provider.sent).toEqual([700, 700, 1_000]);
    expect(await w.row(A)).toMatchObject({ settledHow: 'REFUNDED', attempt: 1 });
  });

  it('the host\'s first attempt answers UNKNOWN with that row, and its trail is written', async () => {
    const w = world();
    await siblingInDoubt(w);
    const result = await w.retrier.firstAttempt(A);
    expect(w.calls).not.toContain('refreshCharge');
    expect(result).toMatchObject({ kind: 'UNKNOWN', row: { subject: A.subject, attempt: 0, exhausted: false } });
    expect(w.host.attempted).toHaveBeenCalledTimes(1);
    expect(w.provider.sent).toEqual([700]);
    await w.sweepFor(3);
    expect(w.provider.back).toBe(1_700);
  });
});

describe('two parts that crossed and both gave their attempt back', () => {
  const crossing = (id: string, subject: string): RefundSeriesRow => ({
    ...A, id, subject, boundTo: subject, cause: null, amountCents: 1_000, version: 3, series: 1, attempt: 1,
    nextAt: new Date(T0 + 2 * MIN).toISOString(), claimedAt: new Date(T0).toISOString(), exhausted: false, refusal: 'UNKNOWN', reported: false,
    settledAt: null, settledHow: null, refundedBeforeCents: 0, refundedBeforeAt: new Date(T0).toISOString(),
  });
  const turn = { siblings: [], before: null };

  it('never fall due together: the second waits 30 s more, and neither spent its attempt', () => {
    const [one, two] = [crossing('1', 'part:one'), crossing('2', 'part:two')];
    const first = deferredPart(one, [two], turn, true, new Date(T0));
    const second = deferredPart(two, [one], turn, true, new Date(T0));
    expect(Date.parse(second.nextAt!) - Date.parse(first.nextAt!)).toBe(30_000);
    for (const row of [first, second]) expect(row).toMatchObject({ attempt: 0, claimedAt: null, refundedBeforeCents: null, refundedBeforeAt: null });
  });

  it.each([
    ['in doubt before: it keeps the baseline it had', { exhausted: false }, false, { exhausted: false, refundedBeforeCents: 0, refusal: 'UNKNOWN' }],
    ['ran out before, and nothing of it landed: it waits with no baseline', { exhausted: true, nextAt: null }, true, { exhausted: false, refundedBeforeCents: null, refusal: null }],
    ['ran out before, with nothing proven: it stays pending', { exhausted: true, nextAt: null }, false, { exhausted: true, nextAt: null, refundedBeforeCents: 0 }],
  ])('%s', (_what, had, nothingLanded, expected) => {
    const claimed = crossing('1', 'part:one');
    const before = { ...claimed, version: 2, claimedAt: null, ...had };
    const given = deferredPart(claimed, [crossing('2', 'part:two')], { siblings: [], before }, nothingLanded, new Date(T0));
    expect(given).toMatchObject({ version: 3, claimedAt: null, ...expected });
    if (!expected.exhausted) expect(given.nextAt).not.toBeNull();
  });
});

describe('what a first attempt costs', () => {
  it('a whole charge: one cancel, no read, no write', async () => {
    const w = world();
    expect(await w.retrier.firstAttempt(WHOLE)).toMatchObject({ kind: 'REFUNDED' });
    expect(w.calls).toEqual(['refund']);
    w.calls.length = 0;
    await w.retrier.press(WHOLE);
    expect(w.calls).not.toContain('findByReference');
  });

  it('a part: its row and baseline are stored before the cancel, and the reason goes with it', async () => {
    const w = world();
    expect(await w.retrier.firstAttempt(A, { reason: 'closed' })).toMatchObject({ kind: 'REFUNDED', snapshot: { status: 'REFUNDED' } });
    expect(w.calls).toEqual(['find', 'findByReference', 'insert', 'refreshCharge', 'findByReference', 'saveIf', 'findByReference', 'refund', 'saveIf']);
    expect(w.provider.reasons).toEqual(['closed']);
    // The host records its own first attempt: the series tells it nothing.
    expect(w.host.refunded).not.toHaveBeenCalled();
    expect(w.host.stillOwed).not.toHaveBeenCalled();
  });
});

describe('what a part\'s first attempt answers', () => {
  it('refused for good: REFUSED, no series in sight, and a press sends it again', async () => {
    const w = world();
    w.provider.script = ['REFUSED'];
    expect(await w.retrier.firstAttempt(A)).toMatchObject({ kind: 'REFUSED' });
    expect(await w.retrier.find(A)).toBeNull();
    expect(w.host.attempted).not.toHaveBeenCalled();
    expect(await w.row(A)).toMatchObject({ settledHow: 'ENDED', exhausted: false, refundedBeforeCents: null });
    await w.retrier.press(A);
    expect(w.provider.back).toBe(1_000);
  });

  it('not connected: the error is thrown, nobody is told of a refund that failed, and a later press sends it', async () => {
    const w = world();
    w.provider.reads = [notConnected()];
    w.provider.script = ['NOT_CONNECTED'];
    await expect(w.retrier.firstAttempt(A)).rejects.toThrow('not connected');
    expect(w.onProviderFailure).not.toHaveBeenCalled();
    expect(await w.retrier.find(A)).toBeNull();
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('a provider whose charges cannot be read at all: the part is still sent, once', async () => {
    const w = world();
    w.provider.reads = [new PaymentsError('Unsupported', 'reading a charge is not supported')];
    expect(await w.retrier.firstAttempt(A)).toMatchObject({ kind: 'REFUNDED' });
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('asked again once back: ADOPTED with the part\'s amount, nothing sent', async () => {
    const w = world();
    await w.retrier.firstAttempt(A);
    w.calls.length = 0;
    expect(await w.retrier.firstAttempt(A)).toEqual({ kind: 'ADOPTED', refundedCents: 1_000 });
    expect(w.calls).toEqual(['find']);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('the charge could not be read: UNKNOWN with a due row, its trail written, nothing sent before the sweep reads', async () => {
    const w = world();
    w.provider.reads = [answered(503)];
    expect(await w.retrier.firstAttempt(A)).toMatchObject({ kind: 'UNKNOWN', row: { attempt: 1, exhausted: false } });
    expect((await w.row(A))?.refundedBeforeCents ?? null).toBeNull();
    expect(w.provider.sent).toEqual([]);
    expect(w.host.attempted).toHaveBeenCalledTimes(1);
    await w.sweepFor(1);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('asked again while its series runs: UNKNOWN with that row, nothing sent', async () => {
    const w = world();
    w.provider.script = ['DOWN'];
    await w.retrier.firstAttempt(A);
    expect(await w.retrier.firstAttempt(A)).toMatchObject({ kind: 'UNKNOWN', row: { attempt: 1, exhausted: false } });
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('answered FAILED: the snapshot goes to the host, whose `failedAnswer` writes the trail of the stored row', async () => {
    const w = world();
    w.provider.script = ['FAILED'];
    expect(await w.retrier.firstAttempt(A)).toMatchObject({ kind: 'REFUNDED', snapshot: { status: 'FAILED' } });
    expect(w.host.attempted).not.toHaveBeenCalled();
    expect(await w.retrier.failedAnswer!(A)).toMatchObject({ kind: 'UNKNOWN', row: { attempt: 1, exhausted: false, refundedBeforeCents: 0 } });
    expect(w.host.attempted).toHaveBeenCalledTimes(1);
    await w.sweepFor(1);
    expect(w.provider.back).toBe(1_000);
  });

  it('answered FAILED with nothing to read back by: no series, one report, and a press sends it', async () => {
    const w = world({ readBack: false });
    w.provider.script = ['FAILED'];
    await w.retrier.firstAttempt(A);
    expect(await w.retrier.failedAnswer!(A)).toMatchObject({ kind: 'UNKNOWN', row: null });
    expect(w.onProviderFailure).toHaveBeenCalledTimes(1);
    await w.retrier.press(A);
    expect(w.provider.back).toBe(1_000);
  });
});

describe('a sibling that ran out and was never proven', () => {
  it('landed after this part\'s baseline: its money is not taken for part of this one, and both go back whole', async () => {
    const w = world();
    await w.ranOut(A, 'DOWN');
    await w.ranOut(B, 'LOST');
    w.provider.sent.length = 0;
    expect(await w.retrier.press(A)).toMatchObject({ exhausted: true });
    expect(w.provider.sent).toEqual([]);
    w.clock.at += MIN;
    await w.retrier.press(B);
    w.clock.at += MIN;
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
    expect(w.provider.back).toBe(1_700);
  });
});

/** `key`'s row as an attempt of it leaves it when its process dies after the send. */
const inDoubtRow = (key: RefundSeriesKey, at: number, over: Partial<RefundSeriesRow> = {}) => ({
  ...key, cause: null, amountCents: key.amountCents ?? null, series: 1, attempt: 1, nextAt: new Date(at + 2 * MIN).toISOString(),
  claimedAt: null, exhausted: false, refusal: 'UNKNOWN' as const, reported: false, settledAt: null, settledHow: null,
  refundedBeforeCents: 0, refundedBeforeAt: new Date(at).toISOString(), ...over,
});

describe('what is stored around the send', () => {
  it('the baseline is dated before the read, so money landing while the provider answers counts as since', async () => {
    const w = world();
    w.provider.script = ['DOWN'];
    w.before('refreshCharge', 1, () => void (w.clock.at += 5_000));
    await w.retrier.firstAttempt(A);
    expect((await w.row(A))?.refundedBeforeAt).toBe(new Date(T0).toISOString());
  });

  it('a pressed part that ran out reads in doubt while it is sent, so no sibling goes beside it', async () => {
    const w = world();
    await w.ranOut(A, 'DOWN');
    const sending: (RefundSeriesRow | null)[] = [];
    w.before('refund', 1, async () => void sending.push(await w.row(A)));
    await w.retrier.press(A);
    expect(sending).toMatchObject([{ exhausted: false, settledAt: null, refundedBeforeCents: 0 }]);
    expect(sending[0]?.nextAt).not.toBeNull();
  });

  it('with nothing to read back by, the row says "may have been sent" before the send', async () => {
    const w = world({ readBack: false });
    const sending: (RefundSeriesRow | null)[] = [];
    w.before('refund', 1, async () => void sending.push(await w.row(A)));
    await w.retrier.firstAttempt(A);
    expect(sending).toMatchObject([{ exhausted: true, refusal: 'UNKNOWN', settledAt: null }]);
  });

  it.each([true, false])('a series ended while the charge was read sends nothing (read back: %s)', async (readBack) => {
    const { before, calls, provider, retrier } = world({ readBack });
    before('refreshCharge', 1, () => retrier.end(A));
    await retrier.press(A);
    expect(calls).toContain('refreshCharge');
    expect(provider.sent).toEqual([]);
  });

  it('a provider that stops reporting its total leaves a part already asked for a person', async () => {
    const w = world();
    w.provider.script = ['LOST'];
    await w.retrier.firstAttempt(A);
    w.provider.readBack = false;
    await w.sweepFor(30);
    expect(w.provider.sent).toEqual([1_000]);
    expect(await w.row(A)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', settledAt: null });
  });
});

describe('what an earlier answer still says when the part is asked again', () => {
  it('lost with nothing to read back by, then a total that shows it: the first attempt sends nothing', async () => {
    const w = world({ readBack: false });
    w.provider.script = ['LOST'];
    await w.retrier.firstAttempt(A);
    w.provider.readBack = true;
    w.clock.at += MIN;
    expect(await w.retrier.firstAttempt(A)).toMatchObject({ kind: 'UNKNOWN' });
    expect(w.provider.back).toBe(1_000);
  });

  it('refused for good: money refunded elsewhere is not taken for the part, which is sent', async () => {
    const w = world();
    w.provider.script = ['REFUSED'];
    await w.retrier.firstAttempt(A);
    w.provider.back = 1_000;
    w.clock.at += MIN;
    await w.retrier.press(A);
    expect(w.provider.back).toBe(2_000);
  });
});

describe('a sibling that crosses an attempt', () => {
  it('seen after the baseline was written: nothing is sent, and the part no longer reads as maybe asked', async () => {
    const w = world();
    // The siblings are read at the first check, after the provider's read, and after the baseline.
    w.before('findByReference', 3, () => w.store.insert(inDoubtRow(B, T0)));
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([]);
    expect(await w.row(A)).toMatchObject({ attempt: 0, exhausted: false, refusal: null, refundedBeforeCents: null });
  });

  it('while the charge could not be read: a part that ran out stays pending, never a second doubt', async () => {
    const w = world();
    await w.ranOut(A, 'DOWN');
    w.provider.reads = [answered(503)];
    w.before('refreshCharge', 1, () => w.store.insert(inDoubtRow(B, w.clock.at)));
    await w.retrier.press(A);
    expect(await w.row(A)).toMatchObject({ exhausted: true, nextAt: null, claimedAt: null, refundedBeforeCents: 0 });
  });

  it('settled or run out since the first check counts, one that only claimed does not', () => {
    const stored = (over: Partial<RefundSeriesRow>): RefundSeriesRow => ({ ...inDoubtRow(B, T0), id: 'b', version: 2, refundedBeforeCents: null, refundedBeforeAt: null, ...over });
    const turn = { siblings: [stored({ version: 1 })], before: null };
    const settled = stored({ settledAt: new Date(T0).toISOString(), settledHow: 'REFUNDED' });
    const ranOut = stored({ exhausted: true, nextAt: null });
    const claimed = stored({ claimedAt: new Date(T0).toISOString() });
    expect(fencedOff(turn, [settled])).toEqual([settled]);
    expect(fencedOff(turn, [ranOut])).toEqual([ranOut]);
    expect(fencedOff(turn, [claimed])).toEqual([]);
    expect(fencedOff({ siblings: [ranOut], before: null }, [ranOut])).toEqual([]);
  });

  it('settled while a dead claimant\'s last attempt is closed: its money is not taken for the part', async () => {
    const w = world();
    const lastAttempt = { attempt: 4, claimedAt: new Date(T0).toISOString() };
    await w.store.insert(inDoubtRow(A, T0, lastAttempt));
    w.clock.at += 5 * MIN;
    w.before('refreshCharge', 1, async () => {
      w.provider.back = 1_000;
      const at = new Date(w.clock.at).toISOString();
      await w.store.insert(inDoubtRow({ ...B, amountCents: 1_000 }, T0, { settledAt: at, settledHow: 'REFUNDED', nextAt: null }));
    });
    await w.retrier.runDue();
    expect(await w.row(A)).toMatchObject({ exhausted: true, settledAt: null });
    expect(w.host.refunded).not.toHaveBeenCalled();
  });
});
