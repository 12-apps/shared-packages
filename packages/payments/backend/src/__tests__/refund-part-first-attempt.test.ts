import { describe, expect, it, vi } from 'vitest';

import { PaymentsError, ProviderRequestError } from '../core/errors';
import { createRefundRetrier } from '../core/refund-series';
import { deferredPart } from '../core/refund-series-part';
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

/** Every method of `port`, each call's name written to `calls`. */
const counted = <T extends object>(port: T, calls: string[]): T =>
  new Proxy(port, {
    get(target, name) {
      const method = Reflect.get(target, name) as (...args: unknown[]) => unknown;
      return (...args: unknown[]) => {
        calls.push(String(name));
        return method.apply(target, args);
      };
    },
  });

function world({ readBack = true } = {}) {
  const clock = { at: T0 };
  const calls: string[] = [];
  const provider = { back: 0, sent: [] as number[], reasons: [] as (string | undefined)[], script: [] as Answer[], reads: [] as Error[] };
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
        ...(readBack ? { refundedAmount: { amountCents: provider.back, currency: 'BRL' } } : {}),
      };
    },
  };
  const store = createMemoryRefundRetryStore();
  const host = { stillOwed: vi.fn(async () => true), attempted: vi.fn(async () => undefined), refunded: vi.fn(async () => undefined) };
  const onProviderFailure = vi.fn();
  const retrier = createRefundRetrier({ gateway: counted(gateway, calls), store: counted(store, calls), host, onProviderFailure, now: () => new Date(clock.at) });
  const row = (key: RefundSeriesKey) => store.find('pagbank', 'CHAR_1', key.subject);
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
  return { clock, calls, provider, store, host, onProviderFailure, retrier, row, sweepFor, ranOut };
}

describe('a lost answer, on a provider that reports no refunded total (O1)', () => {
  it.each(['firstAttempt', 'press'] as const)('asked by %s: a later press sends nothing and the part stays pending', async (ask) => {
    const w = world({ readBack: false });
    w.provider.script = ['LOST'];
    await w.retrier[ask](A);
    for (let presses = 0; presses < 2; presses += 1) {
      w.clock.at += 5 * MIN;
      expect(await w.retrier.press(A)).toMatchObject({ exhausted: true, refusal: 'UNKNOWN', nextAt: null });
      await w.sweepFor(30);
    }
    expect(w.provider.sent).toEqual([1_000]);
    expect(w.provider.back).toBe(1_000);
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

  it('less than the part unaccounted for: it was not this part, which is sent', async () => {
    const w = world();
    w.provider.back = 999;
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([1_000]);
  });

  it('all of it a sibling\'s, proven back: the part is sent', async () => {
    const w = world();
    const larger = part('part:c', 2_000);
    await w.retrier.firstAttempt(larger);
    w.clock.at += MIN;
    await w.retrier.press(A);
    expect(w.provider.sent).toEqual([2_000, 1_000]);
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
});

describe('what a first attempt costs', () => {
  it('a whole charge: one cancel, no read, no write', async () => {
    const w = world();
    expect(await w.retrier.firstAttempt(WHOLE)).toMatchObject({ kind: 'REFUNDED' });
    expect(w.calls).toEqual(['refund']);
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
    expect(await w.retrier.firstAttempt(A)).toEqual({ kind: 'ADOPTED', refundedCents: 1_000 });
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
