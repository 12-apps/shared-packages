import { afterEach, describe, expect, it } from 'vitest';

import { ProviderRequestError } from '../core/errors';
import { NOTHING_TO_REFUND } from '../core/refund-retry';
import { createRefundRetrier, type RefundRetrier, type RefundRetrierGateway } from '../core/refund-series';
import type { NewRefundSeriesRow, RefundRetryStore, RefundSeriesKey } from '../core/refund-series-store';
import type { RefundSnapshot } from '../core/types';
import { createMemoryRefundRetryStore } from '../memory';

/**
 * CONTRACT: FUT-5306. Whatever two sends, a sweep, a press, a lost answer or a
 * restart do on one charge, the money out equals the parts due and each part
 * goes back once; a part that was not sent is still sent later.
 *
 * The real engine over the in-memory store and a provider that holds a real
 * balance and logs every send. Every case asserts money and sends only, never
 * a row or an internal call. Case numbers are the contract table's.
 *
 * An interleaving is forced by stepping: each process stops before every store
 * and provider call, and again while the provider's answer is on its way (the
 * money has moved, the process does not know yet), until the case lets it go
 * on. So "between the check and the baseline" is tried at EVERY step and no
 * case depends on how many calls the engine makes. Nothing sleeps.
 */

/**
 * Nothing here sleeps, so the cases run on promises alone and the event loop never turns: the worker then reads no
 * answer from vitest, which fails the run after a minute with `Timeout calling "onTaskUpdate"`. One turn a case.
 */
afterEach(() => new Promise<void>((resolve) => void setImmediate(resolve)));

const SEC = 1_000;
const MIN = 60 * SEC;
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

/** What the provider does with a send: LOST moves the money and loses the answer; DOWN, REFUSED, NOT_YET and FAILED move none. */
type Answer = 'OK' | 'LOST' | 'DOWN' | 'REFUSED' | 'NOT_YET' | 'FAILED';

const thrown = (httpStatus: number, more: { providerCode?: string; refundRefusal?: 'NOT_YET' } = {}) =>
  new ProviderRequestError('pagbank', `answered ${httpStatus}`, { httpStatus, ...more });

/** One charge at the provider. `answers` is scripted per amount asked, so it does not depend on who sends first. */
function scriptedProvider(options: { captured: number; readBack: boolean }) {
  const sent: number[] = [];
  const landed: number[] = [];
  const answers = new Map<number, Answer[]>();
  const outage = { reads: 0 };
  const back = () => landed.reduce((sum, cents) => sum + cents, 0);
  const land = (cents: number) => {
    if (back() >= options.captured) throw thrown(400, { providerCode: NOTHING_TO_REFUND });
    if (cents > options.captured - back()) throw thrown(400);
    landed.push(cents);
  };
  const answer = (cents: number, status: 'REFUNDED' | 'FAILED'): RefundSnapshot => ({
    provider: 'pagbank',
    providerChargeId: 'CHAR_1',
    providerRefundId: `refund-${sent.length}`,
    status,
    amount: { amountCents: cents, currency: 'BRL' },
  });
  const gateway: RefundRetrierGateway = {
    async refund(_merchant, _provider, input) {
      const asked = input.amount?.amountCents ?? null;
      const cents = asked ?? options.captured - back();
      sent.push(cents);
      const next = answers.get(asked ?? 0)?.shift() ?? 'OK';
      if (next === 'DOWN') throw thrown(503);
      if (next === 'REFUSED') throw thrown(422);
      if (next === 'NOT_YET') throw thrown(400, { refundRefusal: 'NOT_YET' });
      if (next === 'FAILED') return answer(cents, 'FAILED');
      land(cents);
      if (next === 'LOST') throw thrown(504);
      return answer(cents, 'REFUNDED');
    },
    async refreshCharge() {
      if (outage.reads > 0) {
        outage.reads -= 1;
        throw thrown(503);
      }
      const partial = back() > 0 ? ('PARTIALLY_REFUNDED' as const) : ('PAID' as const);
      return {
        status: back() >= options.captured ? ('REFUNDED' as const) : partial,
        amount: { amountCents: options.captured, currency: 'BRL' },
        ...(options.readBack ? { refundedAmount: { amountCents: back(), currency: 'BRL' as const } } : {}),
      };
    },
  };
  /** Script the next answers for one part (null: the whole charge); after them it answers OK. */
  const script = (key: RefundSeriesKey, ...next: Answer[]) => void answers.set(key.amountCents ?? 0, next);
  return { gateway, sent, landed, outage, script };
}

/** A process that stops before each store and provider call, and before each provider answer. */
interface Stepped {
  /** Let it past up to `stops` stops, fewer when the act is over. Answers false when it is over. */
  step(stops?: number): Promise<boolean>;
  /** Let it run to its end. */
  finish(): Promise<void>;
}

type Act = (retrier: RefundRetrier) => Promise<unknown>;

/** Every method of `port`, each call held at `gate` first and, with `answerToo`, its answer as well. */
function gated<T extends object>(port: T, gate: () => Promise<void>, answerToo = false): T {
  return new Proxy(port, {
    get(target, name) {
      const method = Reflect.get(target, name) as (...args: unknown[]) => unknown;
      return async (...args: unknown[]) => {
        await gate();
        try {
          return await method.apply(target, args);
        } finally {
          if (answerToo) await gate();
        }
      };
    },
  });
}

function world(options: { captured?: number; readBack?: boolean } = {}) {
  const provider = scriptedProvider({ captured: options.captured ?? CAPTURE, readBack: options.readBack ?? true });
  const store: RefundRetryStore = createMemoryRefundRetryStore();
  const time = { at: T0 };
  const boot = (gate: () => Promise<void>): RefundRetrier =>
    createRefundRetrier({
      gateway: gated(provider.gateway, gate, true),
      store: gated(store, gate),
      host: { stillOwed: async () => true, attempted: async () => undefined, refunded: async () => undefined },
      now: () => new Date(time.at),
    });
  /** Two calls never share an instant. */
  const passes = async () => void (time.at += 1);
  const live = boot(passes);

  /** Start `act` in a process of its own, stopped before its first call. One never finished is a process that died. */
  const start = (act: Act): Stepped => {
    const held: (() => void)[] = [];
    const life = { over: false, wake: () => {} };
    const gate = async () => {
      await new Promise<void>((resume) => {
        held.push(resume);
        life.wake();
      });
      await passes();
    };
    const run = act(boot(gate)).finally(() => {
      life.over = true;
      life.wake();
    });
    const arrived = async () => {
      while (!life.over && held.length === 0) await new Promise<void>((resolve) => void (life.wake = resolve));
    };
    const step = async (stops = 1): Promise<boolean> => {
      await arrived();
      for (let done = 0; done < stops && !life.over; done += 1) {
        held.shift()?.();
        await arrived();
      }
      return !life.over;
    };
    return {
      step,
      finish: async () => {
        while (await step());
        await run;
      },
    };
  };

  const later = (ms: number) => void (time.at += ms);
  /** The sweep, once a minute. */
  const sweepFor = async (minutes: number) => {
    for (let minute = 0; minute < minutes; minute += 1) {
      later(MIN);
      await live.runDue();
    }
  };
  /** The day goes on: the sweep runs its series out, then a person presses what is left, twice. */
  const dayGoesOn = async (...keys: RefundSeriesKey[]) => {
    await sweepFor(40);
    for (const key of [...keys, ...keys]) {
      await live.press(key);
      await sweepFor(40);
    }
  };
  return { ...provider, store, live, start, later, sweepFor, dayGoesOn };
}
type World = ReturnType<typeof world>;

const sorted = (cents: readonly number[]) => [...cents].sort((a, b) => b - a);

/** What came out wrong: each due part must have landed once and only its own amount may ever be asked. Null when right. */
function wrong(w: World, due: readonly number[]): string | null {
  const landedOnce = sorted(w.landed).join() === sorted(due).join();
  const askedWhole = w.sent.every((cents) => due.includes(cents));
  return landedOnce && askedWhole ? null : `landed [${w.landed.join()}] of [${due.join()}], sent [${w.sent.join()}]`;
}

/** More stops than one act has: a pause past its end is the act run whole. */
const STEPS = 18;
const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Try a scenario at every pair of pauses; answers how many went wrong and the first three. */
async function everyPause(scenario: (first: number, second: number) => Promise<string | null>, second = STEPS) {
  const bad: string[] = [];
  for (const i of upTo(STEPS)) {
    for (const j of upTo(second)) {
      const problem = await scenario(i, j);
      if (problem !== null) bad.push(`paused at ${i} and ${j}: ${problem}`);
    }
  }
  return { wrong: bad.length, first: bad.slice(0, 3) };
}
const NONE_WRONG = { wrong: 0, first: [] };

/** `one` pauses after i calls, `two` runs j calls, `one` finishes, then `two` does. */
async function interleave(w: World, one: Act, two: Act, i: number, j: number): Promise<void> {
  const first = w.start(one);
  const second = w.start(two);
  await first.step(i);
  await second.step(j);
  await first.finish();
  await second.finish();
}

const press = (key: RefundSeriesKey): Act => (retrier) => retrier.press(key);
const attempt1 = (key: RefundSeriesKey): Act => (retrier) => retrier.firstAttempt(key);
const sweep: Act = (retrier) => retrier.runDue();

/** Ran out of attempts, never sent: the provider could not be read (no baseline). */
async function ranOutUnsent(w: World, key: RefundSeriesKey) {
  w.outage.reads = 4;
  await w.live.openDue(key);
  await w.sweepFor(20);
}
/** Ran out of attempts, sent each time, nothing landed (a baseline is kept). */
async function ranOutAsked(w: World, key: RefundSeriesKey) {
  w.script(key, 'DOWN', 'DOWN', 'DOWN', 'DOWN');
  await w.live.openDue(key);
  await w.sweepFor(20);
}

const ANSWERS: readonly Answer[] = ['OK', 'LOST', 'DOWN'];
const PAIRS = ANSWERS.flatMap((a) => ANSWERS.map((b) => [a, b] as const));
/**
 * Every pair of answers in each order, one case apiece: an order alone tries 324 pairs of pauses, and both orders in one
 * case ran past vitest's 5 s on a slow CI machine.
 */
const PAIRS_IN_EACH_ORDER = PAIRS.flatMap(([a, b]) => [[a, b, 'as listed'] as const, [a, b, 'swapped'] as const]);
/** The two acts in the order a case asks for. */
const ordered = (order: 'as listed' | 'swapped', one: Act, two: Act): [Act, Act] => (order === 'swapped' ? [two, one] : [one, two]);

describe('1. two parts of one charge at the same time, at every step, each answer taken, lost or never sent', () => {
  const opened = async (w: World) => void (await w.live.openDue(B));
  const races: [string, (w: World) => Promise<void>, Act, Act][] = [
    ['1a. the sweep on B, a first press on A with no stored row', opened, sweep, press(A)],
    ['1b. the sweep on B, a press on A that ran out unsent', async (w) => { await ranOutUnsent(w, A); await opened(w); }, sweep, press(A)],
    ['1c. the sweep on B, a press on A that was asked and ran out', async (w) => { await ranOutAsked(w, A); await opened(w); }, sweep, press(A)],
    ['1d. two first presses with no stored row', async () => undefined, press(B), press(A)],
    ['1e. two presses on parts that were asked and ran out', async (w) => { await ranOutAsked(w, A); await ranOutAsked(w, B); }, press(B), press(A)],
    ['1f. two sweeps, both parts due', async (w) => { await w.live.openDue(A); await opened(w); }, sweep, sweep],
    ['1g. the sweep on B, the host\'s first attempt of A', opened, sweep, attempt1(A)],
    ['1h. a first press on B, the host\'s first attempt of A', async () => undefined, press(B), attempt1(A)],
    ['1i. two first attempts by the host', async () => undefined, attempt1(B), attempt1(A)],
  ];

  describe.each(races)('%s', (_name, given, one, two) => {
    it.each(PAIRS_IN_EACH_ORDER)('A answers %s, B answers %s, acts %s: 1700 back, each part once', async (answerA, answerB, order) => {
      const [first, second] = ordered(order, one, two);
      const run = async (i: number, j: number) => {
        const charge = world();
        await given(charge);
        charge.sent.length = 0;
        charge.script(A, answerA);
        charge.script(B, answerB);
        await interleave(charge, first, second, i, j);
        await charge.dayGoesOn(A, B);
        return wrong(charge, [1_000, 700]);
      };
      expect(await everyPause(run)).toEqual(NONE_WRONG);
    });
  });
});

describe('2. a part that waits for its sibling', () => {
  /** One call each, in turn, until both are over. */
  const inLockstep = async (w: World, one: Act, two: Act) => {
    const processes = [w.start(one), w.start(two)];
    let running = true;
    while (running) running = (await Promise.all([processes[0]!.step(), processes[1]!.step()])).some(Boolean);
  };

  it('2a. two presses in lockstep, then two sweeps in lockstep every 30 s: both go back by themselves in half an hour', async () => {
    const w = world();
    await inLockstep(w, press(A), press(B));
    // Whoever was told to wait presses again, once; a series already running is left alone.
    for (const key of [A, B]) await w.live.press(key);
    for (let halfMinute = 0; halfMinute < 60; halfMinute += 1) {
      w.later(30 * SEC);
      await inLockstep(w, sweep, sweep);
    }
    expect(sorted(w.landed)).toEqual([1_000, 700]);
    expect(sorted(w.sent)).toEqual([1_000, 700]);
  });

  it('2b. waiting spends no attempt: a part that waited is still asked four times in an outage', async () => {
    const tries = new Set<number>();
    for (const i of upTo(STEPS)) {
      const w = world();
      w.script(A, ...upTo(12).map(() => 'DOWN' as const));
      await w.live.openDue(B);
      const paused = w.start(press(A));
      await paused.step(i);
      await w.live.runDue();
      await paused.finish();
      await w.live.press(A);
      await w.sweepFor(60);
      tries.add(w.sent.filter((cents) => cents === 1_000).length);
      expect(w.landed).toEqual([700]);
    }
    expect([...tries]).toEqual([4]);
  });

  it('2c. a sibling whose process died at any step: both parts still go back once', async () => {
    const result = await everyPause(async (i) => {
      const w = world();
      await w.live.openDue(B);
      await w.start(sweep).step(i);
      await w.live.press(A);
      await w.dayGoesOn(A, B);
      return wrong(w, [1_000, 700]);
    }, 1);
    expect(result).toEqual(NONE_WRONG);
  });

  it('2d. a sibling that landed, was never proven and ran out: 1700 back, whichever is pressed first', async () => {
    for (const order of [[A, B], [B, A]]) {
      for (const answer of ANSWERS) {
        const w = world();
        w.script(B, 'LOST');
        await w.live.openDue(B);
        await w.live.runDue();
        w.outage.reads = 3;
        await w.sweepFor(20);
        w.script(A, answer);
        await w.live.press(A);
        await w.dayGoesOn(...order);
        expect(wrong(w, [1_000, 700])).toBeNull();
      }
    }
  });
});

describe('3. the press after a first attempt that got no answer (D1)', () => {
  const OWED = part('order', 3_900);
  /** Capture 10300, of which 6400 was settled by hand outside the provider: 3900 is owed. */
  const owing = async (answer: Answer) => {
    const charge = world({ captured: 10_300 });
    charge.script(OWED, answer);
    const first = await charge.live.firstAttempt(OWED);
    if (first.kind === 'REFUNDED' && first.snapshot.status === 'FAILED') await charge.live.failedAnswer?.(OWED);
    return charge;
  };

  it('3a. the money landed: the press sends nothing, 3900 back', async () => {
    const w = await owing('LOST');
    w.later(5 * MIN);
    await w.live.press(OWED);
    await w.sweepFor(40);
    expect(w.sent).toEqual([3_900]);
    expect(w.landed).toEqual([3_900]);
  });

  it.each(['DOWN', 'FAILED', 'REFUSED', 'NOT_YET'] as const)('3b. the money did not land (%s): the part goes back once', async (answer) => {
    const charge = await owing(answer);
    charge.later(5 * MIN);
    await charge.live.press(OWED);
    await charge.sweepFor(40);
    expect(charge.sent).toEqual([3_900, 3_900]);
    expect(charge.landed).toEqual([3_900]);
  });

  it.each(['LOST', 'DOWN'] as const)('3c. three presses, one after the other (%s): 3900 back once', async (answer) => {
    const charge = await owing(answer);
    for (let presses = 0; presses < 3; presses += 1) {
      charge.later(5 * MIN);
      await charge.live.press(OWED);
    }
    await charge.sweepFor(40);
    expect(charge.landed).toEqual([3_900]);
  });

  it.each(['LOST', 'DOWN'] as const)('3d. two presses at once, at every step (%s): 3900 back once', async (answer) => {
    const result = await everyPause(async (i, j) => {
      const charge = await owing(answer);
      await interleave(charge, press(OWED), press(OWED), i, j);
      await charge.dayGoesOn(OWED);
      return wrong(charge, [3_900]);
    });
    expect(result).toEqual(NONE_WRONG);
  });

  it.each(['LOST', 'DOWN'] as const)('3e. the press gets no answer either (%s), and is pressed again: 3900 back once', async (answer) => {
    const charge = await owing('DOWN');
    charge.script(OWED, answer);
    charge.later(5 * MIN);
    await charge.live.press(OWED);
    await charge.dayGoesOn(OWED);
    expect(charge.landed).toEqual([3_900]);
  });

  it.each([1, 2])('3f. the provider cannot be read for the first %i reads: 3900 back once', async (reads) => {
    const charge = world({ captured: 10_300 });
    charge.outage.reads = reads;
    charge.script(OWED, 'LOST');
    await charge.live.firstAttempt(OWED);
    await charge.dayGoesOn(OWED);
    expect(charge.landed).toEqual([3_900]);
  });

  const siblings: [string, (w: World) => Promise<unknown>, (w: World) => Promise<unknown>][] = [
    ['landed before the first attempt', async (w) => { await w.live.openDue(B); await w.live.runDue(); }, async () => undefined],
    ['lands between the lost answer and the press', async () => undefined, async (w) => { await w.live.openDue(B); await w.live.runDue(); }],
    ['is first asked by the host between them', async () => undefined, (w) => w.live.firstAttempt(B)],
    ['landed before, its own answer lost', async (w) => { w.script(B, 'LOST'); await w.live.firstAttempt(B); }, async () => undefined],
    ['is in doubt before the first attempt', async (w) => { w.script(B, 'DOWN'); await w.live.openDue(B); await w.live.runDue(); }, async () => undefined],
  ];
  describe.each(siblings)('3g. a sibling %s', (_name, before, between) => {
    it.each(['LOST', 'DOWN'] as const)('A answered %s: 1700 back, each part once', async (answer) => {
      const charge = world();
      await before(charge);
      charge.script(A, answer);
      await charge.live.firstAttempt(A);
      charge.later(MIN);
      await between(charge);
      charge.later(MIN);
      await charge.live.press(A);
      await charge.dayGoesOn(A, B);
      expect(wrong(charge, [1_000, 700])).toBeNull();
    });
  });

  it('3h. a first attempt the provider took, while a sibling is in doubt, is not taken for the sibling\'s money', async () => {
    const w = world();
    w.script(B, 'DOWN');
    await w.live.openDue(B);
    await w.live.runDue();
    await w.live.firstAttempt(A);
    await w.dayGoesOn(A, B);
    expect(wrong(w, [1_000, 700])).toBeNull();
  });
});

describe('4. a process that dies at any step (between the baseline, the send and the record)', () => {
  const acts: [string, (w: World) => Promise<unknown>, Act][] = [
    ['the sweep', (w) => w.live.openDue(A), sweep],
    ['a first press', async () => undefined, press(A)],
    ['the host\'s first attempt', async () => undefined, attempt1(A)],
  ];
  it.each(acts.flatMap(([name, given, act]) => ANSWERS.map((answer) => [name, answer, given, act] as const)))(
    '4a. %s dies, its send answering %s: 1000 back once',
    async (_name, answer, given, act) => {
      const result = await everyPause(async (i) => {
        const charge = world();
        await given(charge);
        charge.script(A, answer);
        await charge.start(act).step(i);
        await charge.dayGoesOn(A);
        return wrong(charge, [1_000]);
      }, 1);
      expect(result).toEqual(NONE_WRONG);
    },
  );

  it('4b. a sibling lands inside the baseline, the process dies before it throws the baseline away, the next answer is lost', async () => {
    const result = await everyPause(async (i, j) => {
      const w = world();
      await w.live.openDue(B);
      w.script(A, 'LOST', 'LOST');
      const sibling = w.start(sweep);
      const dies = w.start(press(A));
      await sibling.step(i);
      await dies.step(j);
      await sibling.finish();
      await dies.step(2);
      await w.dayGoesOn(A, B);
      return wrong(w, [1_000, 700]);
    });
    expect(result).toEqual(NONE_WRONG);
  });
});

describe('4c. a press on a part that ran out dies at any step, while a sibling is being sent', () => {
  it.each(PAIRS)('A answers %s, B answers %s: 1700 back, each part once', async (answerA, answerB) => {
    const result = await everyPause(async (i, j) => {
      const charge = world();
      await ranOutAsked(charge, A);
      await charge.live.openDue(B);
      charge.sent.length = 0;
      charge.script(A, answerA);
      charge.script(B, answerB);
      const sibling = charge.start(sweep);
      const dies = charge.start(press(A));
      await dies.step(2);
      await sibling.step(i);
      await dies.step(j);
      await sibling.finish();
      await charge.dayGoesOn(A, B);
      return wrong(charge, [1_000, 700]);
    });
    expect(result).toEqual(NONE_WRONG);
  });
});

describe('5. a refused part', () => {
  it.each(['REFUSED', 'NOT_YET'] as const)('5a. A is %s while B goes back: a later press sends A once', async (answer) => {
    const result = await everyPause(async (i, j) => {
      const charge = world();
      await charge.live.openDue(B);
      charge.script(A, answer);
      await interleave(charge, sweep, press(A), i, j);
      await charge.dayGoesOn(A, B);
      return wrong(charge, [1_000, 700]);
    });
    expect(result).toEqual(NONE_WRONG);
  });

  it('5b. refused for good: nothing sends it again until a person presses', async () => {
    const w = world();
    w.script(A, 'REFUSED');
    await w.live.press(A);
    await w.sweepFor(60);
    expect(w.sent).toEqual([1_000]);
    await w.live.press(A);
    expect(w.landed).toEqual([1_000]);
  });
});

describe('6. a whole refund beside a part', () => {
  it.each(PAIRS_IN_EACH_ORDER)('6a. the part answers %s, the whole answers %s, acts %s: the capture goes back, never more', async (answerPart, answerWhole, order) => {
    const [first, second] = ordered(order, sweep, press(A));
    const run = async (i: number, j: number) => {
      const charge = world();
      await charge.live.openDue(WHOLE);
      charge.script(A, answerPart);
      charge.script(WHOLE, answerWhole);
      await interleave(charge, first, second, i, j);
      await charge.dayGoesOn(A, WHOLE);
      const out = charge.landed.reduce((sum, cents) => sum + cents, 0);
      return out === CAPTURE ? null : `${out} back of ${CAPTURE}`;
    };
    expect(await everyPause(run)).toEqual(NONE_WRONG);
  });
});

/** A row as it was written before this change; the fields it never had are absent. */
const old = (key: RefundSeriesKey, state: Partial<NewRefundSeriesRow>): NewRefundSeriesRow => ({
  merchant: key.merchant, provider: key.provider, providerChargeId: key.providerChargeId, reference: key.reference,
  subject: key.subject, boundTo: key.boundTo, amountCents: key.amountCents ?? null, cause: null,
  series: 1, attempt: 1, of: 4, nextAt: null, claimedAt: null, exhausted: false, refusal: 'UNKNOWN', reported: false,
  settledAt: null, settledHow: null, ...state,
});
const at = (ms: number) => new Date(T0 + ms).toISOString();

describe('7. rows the previous release stored', () => {
  const asked = { refundedBeforeCents: 0, refundedBeforeAt: at(-MIN) };
  const states: [string, Partial<NewRefundSeriesRow>, boolean][] = [
    ['in doubt, the money landed', { ...asked, nextAt: at(0) }, true],
    ['in doubt, nothing landed', { ...asked, nextAt: at(0) }, false],
    ['ran out, the money landed', { ...asked, attempt: 4, exhausted: true }, true],
    ['ran out, nothing landed', { ...asked, attempt: 4, exhausted: true }, false],
    ['claimed by a process that died before any baseline', { claimedAt: at(-MIN), nextAt: at(MIN), refusal: null, of: undefined }, false],
    ['ran out before the baseline existed, never sent', { attempt: 4, exhausted: true }, false],
  ];
  it.each(states)('7a. A %s: with B due beside it, 1700 back, each part once', async (_name, state, moved) => {
    const charge = world();
    await charge.store.insert(old(A, state));
    if (moved) await charge.gateway.refund(A.merchant, A.provider, { providerChargeId: 'CHAR_1', amount: { amountCents: 1_000, currency: 'BRL' } });
    await charge.live.openDue(B);
    await charge.dayGoesOn(A, B);
    expect(wrong(charge, [1_000, 700])).toBeNull();
    expect(charge.landed.filter((cents) => cents === 1_000)).toHaveLength(1);
  });

  it('7b. B settled with no record of what its last send asked: a press on A still sends A once', async () => {
    const w = world();
    await w.gateway.refund(B.merchant, B.provider, { providerChargeId: 'CHAR_1', amount: { amountCents: 700, currency: 'BRL' } });
    await w.store.insert(old(B, { settledAt: at(0), settledHow: 'REFUNDED', refusal: null }));
    await w.store.insert(old(A, { ...asked, attempt: 4, exhausted: true }));
    await w.dayGoesOn(A, B);
    expect(wrong(w, [1_000, 700])).toBeNull();
  });
});

describe('7c. the previous release pressed A again on its old baseline, after B had taken a newer one', () => {
  it('A landed and lost its answer, B is settled: a press on A sends nothing', async () => {
    const w = world();
    for (const key of [B, A]) {
      await w.gateway.refund(key.merchant, key.provider, { providerChargeId: 'CHAR_1', amount: { amountCents: key.amountCents!, currency: 'BRL' } });
    }
    await w.store.insert(old(A, { refundedBeforeCents: 0, refundedBeforeAt: at(-30 * MIN), attempt: 4, exhausted: true }));
    await w.store.insert(old(B, { refundedBeforeCents: 0, refundedBeforeAt: at(-20 * MIN), settledAt: at(-19 * MIN), settledHow: 'REFUNDED', lastSentCents: 700, refusal: null }));
    await w.dayGoesOn(A, B);
    expect(w.sent).toEqual([700, 1_000]);
  });
});

describe('8. a provider that does not report its refunded total', () => {
  it('8a. two parts at once, both taken: each sent once', async () => {
    for (const [one, two] of [[sweep, press(A)], [press(A), sweep], [sweep, attempt1(A)]] as const) {
      const result = await everyPause(async (i, j) => {
        const w = world({ readBack: false });
        await w.live.openDue(B);
        await interleave(w, one, two, i, j);
        // No press here: what a press may send when nothing can be read is OPEN (contract, O1).
        await w.sweepFor(60);
        return wrong(w, [1_000, 700]);
      });
      expect(result).toEqual(NONE_WRONG);
    }
  });

  it.each(['LOST', 'DOWN'] as const)('8b. a part with no answer (%s) is never sent again by itself, and B still goes back', async (answer) => {
    for (const act of [press(A), attempt1(A)]) {
      const charge = world({ readBack: false });
      charge.script(A, answer);
      await act(charge.live);
      await charge.live.openDue(B);
      await charge.sweepFor(60);
      expect(charge.sent).toEqual([1_000, 700]);
    }
  });

  // Not pinned (contract, O1): what a person's press does when the answer was lost and nothing can be read back.
});
