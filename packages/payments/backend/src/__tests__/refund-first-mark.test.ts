import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProviderRequestError, UnsupportedOperationError } from '../core/errors';
import { NOTHING_TO_REFUND, REFUND_CLAIM_TTL_MS } from '../core/refund-retry';
import {
  createRefundRetrier,
  type FirstAttemptResult,
  type RefundRetrier,
  type RefundRetrierGateway,
  type RefundRetrierHost,
} from '../core/refund-series';
import type { RefundInput } from '../core/refund-input';
import type { RefundRetryStore, RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import { createMemoryRefundRetryStore } from '../memory';
import { createPrismaRefundRetryStore, type RefundRetryDelegate } from '../prisma/refund-retry-store';
import { itauProvider } from '../providers/itau';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_ITAU_COPY, PT_BR_PAGBANK_COPY } from '../providers/pt-BR';

/**
 * CONTRACT: FUT-8466. A refund's first attempt is stored, claimed, inside the
 * host's transaction BEFORE the money is asked for (`openFirst`), and sent after
 * the commit (`sendFirst`). So a death or a lost answer always leaves a row, and
 * no money goes back twice.
 *
 * The real engine runs over both stores. The Prisma store runs on a delegate
 * that keeps rows, enforces the unique key, and aborts its transaction on a
 * violation as PostgreSQL does: this package has no PostgreSQL harness.
 *
 * The two functions are reached through `mark`, so until they exist each case
 * fails on its own. `[control]` marks a case that passes before the change.
 */

const SEC = 1_000;
const MIN = 60 * SEC;
const T0 = Date.parse('2026-12-23T15:00:00.000Z');
const CAPTURE = 7_100;

const keyOf = (subject: string, amountCents: number | null, boundTo = subject): RefundSeriesKey => ({
  merchant: { kind: 'TENANT', id: 'tenant-1' },
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  reference: 'order-1',
  subject,
  boundTo,
  cause: 'test',
  amountCents,
});
const WHOLE = keyOf('order', null);
const PART = keyOf('problem-report:1', 1_000);
/** The cancel of the same pedido: what is left beside the part. */
const REST = keyOf('order', 6_100);

interface FirstMark {
  openFirst(key: RefundSeriesKey): Promise<RefundSeriesRow | null>;
  sendFirst(row: RefundSeriesRow, input?: { reason?: string; beside?: 'WAIT' | 'SEND' }): Promise<FirstAttemptResult>;
}

function mark(retrier: RefundRetrier): FirstMark {
  const found = retrier as unknown as Partial<FirstMark>;
  if (!found.openFirst || !found.sendFirst) throw new Error('not in the package yet: openFirst and sendFirst (FUT-8466)');
  return { openFirst: found.openFirst, sendFirst: found.sendFirst };
}

/** LOST moves the money and loses the answer; the others but OK move none. */
type Answer = 'OK' | 'LOST' | 'DOWN' | 'REFUSED' | 'NOT_YET' | 'FAILED' | 'UNSUPPORTED';

const thrown = (httpStatus: number, more: { providerCode?: string; refundRefusal?: 'NOT_YET' } = {}) =>
  new ProviderRequestError('pagbank', `answered ${httpStatus}`, { httpStatus, ...more });

const REFUSALS: Partial<Record<Answer, () => Error>> = {
  DOWN: () => thrown(503),
  REFUSED: () => thrown(422),
  NOT_YET: () => thrown(400, { refundRefusal: 'NOT_YET' }),
  UNSUPPORTED: () => new UnsupportedOperationError('pagbank', 'refund'),
};

/** One charge at the provider, with a real balance; `answers` is scripted per amount asked (0: the whole). */
function scriptedProvider(readBack: boolean) {
  const calls: ('read' | 'send')[] = [];
  const sent: number[] = [];
  const landed: number[] = [];
  const inputs: RefundInput[] = [];
  const answers = new Map<number, Answer[]>();
  const outage = { reads: 0 };
  const back = () => landed.reduce((sum, cents) => sum + cents, 0);
  const land = (cents: number) => {
    if (back() >= CAPTURE) throw thrown(400, { providerCode: NOTHING_TO_REFUND });
    if (cents > CAPTURE - back()) throw thrown(400);
    landed.push(cents);
  };
  const gateway: RefundRetrierGateway = {
    async refund(_merchant, _provider, input) {
      const asked = input.amount?.amountCents ?? null;
      const cents = asked ?? CAPTURE - back();
      calls.push('send');
      inputs.push(input);
      sent.push(cents);
      const next = answers.get(asked ?? 0)?.shift() ?? 'OK';
      const refusal = REFUSALS[next];
      if (refusal) throw refusal();
      if (next !== 'FAILED') land(cents);
      if (next === 'LOST') throw thrown(504);
      return {
        provider: 'pagbank',
        providerChargeId: 'CHAR_1',
        providerRefundId: `refund-${sent.length}`,
        status: next === 'FAILED' ? 'FAILED' : 'REFUNDED',
        amount: { amountCents: cents, currency: 'BRL' },
      };
    },
    async refreshCharge() {
      calls.push('read');
      if (outage.reads > 0) {
        outage.reads -= 1;
        throw thrown(503);
      }
      const partial = back() > 0 ? ('PARTIALLY_REFUNDED' as const) : ('PAID' as const);
      return {
        status: back() >= CAPTURE ? ('REFUNDED' as const) : partial,
        amount: { amountCents: CAPTURE, currency: 'BRL' },
        ...(readBack ? { refundedAmount: { amountCents: back(), currency: 'BRL' as const } } : {}),
      };
    },
  };
  const script = (key: RefundSeriesKey, ...next: Answer[]) => void answers.set(key.amountCents ?? 0, next);
  return { gateway, calls, sent, landed, inputs, outage, script };
}

type Columns = Record<string, unknown> & { id: string; version: number };
const uniqueOf = (row: Record<string, unknown>) => [row.provider, row.providerChargeId, row.subject].join('|');

/** The `PaymentRefundRetry` columns of the published schema: a write naming any other one needs a migration. */
const COLUMNS =
  'merchantKind merchantId provider providerChargeId reference subject boundTo amountCents cause series attempt attempts nextAt claimedAt exhausted refusal reported settledAt settledHow refundedBeforeCents refundedBeforeAt lastSentCents version'.split(' ');

/** The refund retry table: committed rows, and transactions that see their own writes only. */
function fakeTable() {
  const committed = new Map<string, Columns>();
  const seen = { violations: 0, columns: new Set<string>(), ids: 0 };

  function delegateOver(rows: Map<string, Columns>, tx?: { aborted: boolean }): RefundRetryDelegate {
    const alive = () => {
      if (tx?.aborted) throw Object.assign(new Error('current transaction is aborted'), { code: '25P02' });
    };
    const visible = () => [...new Map([...committed, ...rows]).values()];
    const port = {
      async findUnique(args: { where: { provider_providerChargeId_subject: Record<string, unknown> } }) {
        alive();
        const wanted = uniqueOf(args.where.provider_providerChargeId_subject);
        return visible().find((row) => uniqueOf(row) === wanted) ?? null;
      },
      async findMany({ where, take }: { where: Record<string, unknown>; take?: number }) {
        alive();
        const due = where.nextAt as { lte: Date } | undefined;
        return visible()
          .filter((row) =>
            due
              ? row.settledAt === null && row.exhausted === false && row.nextAt !== null && (row.nextAt as Date) <= due.lte
              : row.merchantId === where.merchantId && row.reference === where.reference,
          )
          .sort((a, b) => Number(a.nextAt) - Number(b.nextAt))
          .slice(0, take);
      },
      async create({ data }: { data: Record<string, unknown> }) {
        alive();
        Object.keys(data).forEach((name) => seen.columns.add(name));
        if (visible().some((row) => uniqueOf(row) === uniqueOf(data))) {
          seen.violations += 1;
          if (tx) tx.aborted = true;
          throw Object.assign(new Error('unique constraint failed'), { code: 'P2002' });
        }
        seen.ids += 1;
        const row = { ...data, id: `row-${seen.ids}`, version: 0 };
        rows.set(row.id, row);
        return row;
      },
      async updateMany({ where, data }: { where: { id: string; version: number }; data: Record<string, unknown> }) {
        alive();
        Object.keys(data).forEach((name) => seen.columns.add(name));
        const row = visible().find((one) => one.id === where.id && one.version === where.version);
        if (!row) return { count: 0 };
        rows.set(row.id, { ...row, ...data } as Columns);
        return { count: 1 };
      },
    };
    return port as unknown as RefundRetryDelegate;
  }

  /** The host's transaction: its rows are committed when `work` answers, dropped when it throws. */
  async function transaction<T>(work: (tx: RefundRetryDelegate) => Promise<T>): Promise<T> {
    const own = new Map<string, Columns>();
    const state = { aborted: false };
    const answer = await work(delegateOver(own, state));
    if (state.aborted) throw new Error('commit of an aborted transaction');
    own.forEach((row, id) => committed.set(id, row));
    return answer;
  }
  return { seen, plain: delegateOver(committed), transaction };
}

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

type StoreKind = 'memory' | 'prisma';
interface Told {
  subject: string;
  adopted: boolean;
  /** The row was already settled when the host was told. */
  settled: boolean;
}

function world(kind: StoreKind, options: { readBack?: boolean } = {}) {
  const provider = scriptedProvider(options.readBack ?? true);
  const table = fakeTable();
  const store: RefundRetryStore = kind === 'memory' ? createMemoryRefundRetryStore() : createPrismaRefundRetryStore(table.plain);
  const time = { at: T0 };
  const told: Told[] = [];
  const hostDown = { times: 0 };
  const stored = (key: RefundSeriesKey) => store.find(key.provider, key.providerChargeId, key.subject);
  const host: RefundRetrierHost = {
    stillOwed: async () => true,
    attempted: async () => undefined,
    refunded: async (row, { adopted }) => {
      if (hostDown.times > 0) {
        hostDown.times -= 1;
        throw new Error('the host could not write');
      }
      told.push({ subject: row.subject, adopted, settled: ((await store.find(row.provider, row.providerChargeId, row.subject))?.settledAt ?? null) !== null });
    },
  };
  const now = () => new Date(time.at);
  const boot = (gate: () => Promise<void>, over: RefundRetryStore = store): RefundRetrier =>
    createRefundRetrier({ gateway: gated(provider.gateway, gate, true), store: gated(over, gate), host, now });
  /** Two calls never share an instant. */
  const passes = async () => void (time.at += 1);
  const live = boot(passes);

  /** `openFirst` as the host calls it: in its own transaction, which it leaves (and so rolls back) on null. */
  const open = async (key: RefundSeriesKey): Promise<RefundSeriesRow | null> => {
    if (kind === 'memory') return mark(live).openFirst(key);
    const refused = new Error('openFirst answered null');
    return table
      .transaction(async (tx) => {
        const row = await mark(boot(passes, createPrismaRefundRetryStore(tx))).openFirst(key);
        if (row === null) throw refused;
        return row;
      })
      .catch((error: unknown) => {
        if (error === refused) return null;
        throw error;
      });
  };
  const opened = async (key: RefundSeriesKey): Promise<RefundSeriesRow> => {
    const row = await open(key);
    if (row === null) throw new Error('openFirst answered null');
    return row;
  };
  const send = (row: RefundSeriesRow, input?: Parameters<FirstMark['sendFirst']>[1]) => mark(live).sendFirst(row, input);

  /** Run `act` in a process that stops before every call and every provider answer. Never finished: it died. */
  const start = (act: (retrier: RefundRetrier) => Promise<unknown>) => {
    const held: (() => void)[] = [];
    const life = { over: false, wake: () => {} };
    const run = act(
      boot(async () => {
        await new Promise<void>((resume) => {
          held.push(resume);
          life.wake();
        });
        await passes();
      }),
    ).finally(() => {
      life.over = true;
      life.wake();
    });
    const arrived = async () => {
      while (!life.over && held.length === 0) await new Promise<void>((resolve) => void (life.wake = resolve));
    };
    /** Let it past `stops` stops; false when it is over. */
    const step = async (stops = 1): Promise<boolean> => {
      await arrived();
      for (let done = 0; done < stops && !life.over; done += 1) {
        held.shift()?.();
        await arrived();
      }
      return !life.over;
    };
    const finish = async () => {
      while (await step());
      await run;
    };
    return { step, finish };
  };
  /** A process whose refund is at the provider: the provider acted, the process does not know yet. */
  const onTheWire = async (act: (retrier: RefundRetrier) => Promise<unknown>) => {
    const before = provider.sent.length;
    const process = start(act);
    while (provider.sent.length === before) if (!(await process.step())) throw new Error('it ended with nothing sent');
    return process;
  };

  const later = (ms: number) => void (time.at += ms);
  const sweepFor = async (minutes: number) => {
    for (let minute = 0; minute < minutes; minute += 1) {
      later(MIN);
      await live.runDue();
    }
  };
  return { ...provider, table, store, stored, told, hostDown, now, live, boot, passes, open, opened, send, start, onTheWire, later, sweepFor };
}

const sendRow = (row: RefundSeriesRow, input?: { beside?: 'WAIT' | 'SEND' }) => (retrier: RefundRetrier) => mark(retrier).sendFirst(row, input);
const sorted = (cents: readonly number[]) => [...cents].sort((a, b) => b - a);
const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);
/** More stops than one `sendFirst` has: past its end, it ran whole. */
const STEPS = 18;

const ASKS = [
  ['the whole', WHOLE, CAPTURE],
  ['a part', PART, 1_000],
] as const;

describe.each(['memory', 'prisma'] as const)('the first attempt, stored before it is sent (%s store)', (kind) => {
  describe('1. openFirst', () => {
    it.each(ASKS)('1a. %s: stores attempt 1 claimed and never calls the provider', async (_name, key) => {
      const w = world(kind);
      const row = await w.opened(key);
      expect(await w.stored(key)).toEqual(row);
      expect(row).toMatchObject({ series: 1, attempt: 1, settledAt: null, boundTo: key.boundTo, amountCents: key.amountCents });
      expect(row.claimedAt).not.toBeNull();
      expect(w.live.viewOf(row)).toMatchObject({ inFlight: true });
      expect(w.calls).toEqual([]);
    });

    it('1b. the whole expires with its claim; a part with no baseline is never due', async () => {
      const w = world(kind);
      const whole = await w.opened(WHOLE);
      expect(Date.parse(whole.nextAt ?? '')).toBe(Date.parse(whole.claimedAt ?? '') + REFUND_CLAIM_TTL_MS);
      expect(whole.exhausted).toBe(false);
      const other = world(kind);
      expect(await other.opened(PART)).toMatchObject({ nextAt: null, exhausted: true });
      expect((await other.opened(REST)).refundedBeforeCents ?? null).toBeNull();
    });

    it.each(ASKS)('1c. %s: while it is held, a second openFirst answers null, and a press or a hand act does nothing', async (_name, key) => {
      const w = world(kind);
      const row = await w.opened(key);
      expect(await w.open(key)).toBeNull();
      await w.live.press(key);
      expect(await w.live.settleByHand(key)).toBe(false);
      expect(w.calls).toEqual([]);
      expect(await w.stored(key)).toEqual(row);
    });

    it.each(ASKS)('1d. %s: null while a series already waits for its next attempt', async (_name, key) => {
      const w = world(kind);
      await w.live.openDue(key);
      const waiting = await w.stored(key);
      expect(await w.open(key)).toBeNull();
      expect(await w.stored(key)).toEqual(waiting);
    });

    it.each(ASKS)('1e. %s: null once the money is back for the same claim', async (_name, key) => {
      const w = world(kind);
      await w.send(await w.opened(key));
      expect(await w.open(key)).toBeNull();
      expect(w.sent).toHaveLength(1);
    });

    it.each(ASKS)('1f. %s: null when another writer inserts the row between the look and the insert', async (_name, key) => {
      const w = world(kind);
      await w.live.openDue(key);
      const theirs = await w.stored(key);
      const blind = (store: RefundRetryStore): RefundRetryStore => {
        const looks = { left: 1 };
        return {
          ...store,
          find: async (...args) => (looks.left-- > 0 ? null : store.find(...args)),
          findByReference: async () => [],
        };
      };
      if (kind === 'memory') {
        expect(await mark(w.boot(w.passes, blind(w.store))).openFirst(key)).toBeNull();
      } else {
        const work = w.table.transaction(async (tx) => {
          expect(await mark(w.boot(w.passes, blind(createPrismaRefundRetryStore(tx)))).openFirst(key)).toBeNull();
          throw new Error('the host leaves its transaction');
        });
        await expect(work).rejects.toThrow('the host leaves its transaction');
        expect(w.table.seen.violations).toBe(1);
      }
      expect(await w.stored(key)).toEqual(theirs);
    });

    it.each(ASKS)('1g. %s: a new claim over a settled row opens a fresh series with no baseline, and violates no unique key', async (_name, key) => {
      const w = world(kind);
      w.script(key, 'REFUSED');
      await w.send(await w.opened(key));
      const again = await w.opened({ ...key, boundTo: 'another claim' });
      expect(again).toMatchObject({ series: 1, attempt: 1, boundTo: 'another claim', settledAt: null, settledHow: null });
      expect(again.refundedBeforeCents ?? null).toBeNull();
      expect(w.table.seen.violations).toBe(0);
    });
  });

  describe('2. sendFirst, the provider answers', () => {
    it.each(ASKS)('2a. %s accepted: one send, the host told before the row settles, nothing left to sweep', async (_name, key, cents) => {
      const w = world(kind);
      const result = await w.send(await w.opened(key), { reason: 'buyer asked' });
      expect(result).toMatchObject({ kind: 'REFUNDED', snapshot: { status: 'REFUNDED' } });
      expect(w.told).toEqual([{ subject: key.subject, adopted: false, settled: false }]);
      expect(await w.stored(key)).toMatchObject({ settledHow: 'REFUNDED', claimedAt: null });
      expect(w.inputs[0]).toMatchObject({ reason: 'buyer asked', signal: expect.any(AbortSignal) });
      await w.sweepFor(40);
      expect(w.sent).toEqual([cents]);
    });

    it.each(ASKS)('2b. %s on the wire: the row is there, held, and a part has its baseline', async (_name, key) => {
      const w = world(kind);
      const process = await w.onTheWire(sendRow(await w.opened(key)));
      const row = await w.stored(key);
      expect(w.live.viewOf(row)).toMatchObject({ inFlight: true });
      expect(row?.refundedBeforeCents ?? null).toBe(key.amountCents === null ? null : 0);
      expect(await w.live.settleByHand(key)).toBe(false);
      await process.finish();
      expect(w.told).toHaveLength(1);
    });

    it.each(ASKS)('2c. %s refused: the row ends, nothing is sent again by itself, a press can ask again', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'REFUSED');
      expect(await w.send(await w.opened(key))).toMatchObject({ kind: 'REFUSED' });
      expect((await w.stored(key))?.settledAt).not.toBeNull();
      expect(w.told).toEqual([]);
      await w.sweepFor(40);
      expect(w.sent).toEqual([cents]);
      await w.live.press(key);
      expect(w.landed).toEqual([cents]);
    });

    it.each(ASKS)('2d. %s failed before it was sent: the error reaches the host and the row ends', async (_name, key) => {
      const w = world(kind);
      w.script(key, 'UNSUPPORTED');
      const row = await w.opened(key);
      await expect(w.send(row)).rejects.toBeInstanceOf(UnsupportedOperationError);
      expect((await w.stored(key))?.settledAt).not.toBeNull();
      await w.sweepFor(40);
      expect(w.sent).toHaveLength(1);
      expect(w.told).toEqual([]);
    });

    it.each(ASKS)('2e. %s "not yet": a series of 3 is open and a later attempt gives it back', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'NOT_YET');
      expect(await w.send(await w.opened(key))).toMatchObject({ kind: 'NOT_YET', row: { attempt: 1, of: 3, exhausted: false } });
      await w.sweepFor(4);
      expect(w.landed).toEqual([]);
      await w.sweepFor(3);
      expect(w.landed).toEqual([cents]);
    });

    it.each(ASKS)('2f. %s answered FAILED: the host is not told of money, and a later attempt reads first', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'FAILED');
      await w.send(await w.opened(key));
      expect(w.told).toEqual([]);
      expect((await w.stored(key))?.settledAt).toBeNull();
      const before = w.calls.length;
      await w.sweepFor(10);
      expect(w.calls.slice(before)).toEqual(['read', 'send']);
      expect(w.landed).toEqual([cents]);
    });

    it('2g. the whole already back at the provider: adopted, the host told, the row settled', async () => {
      const w = world(kind);
      w.landed.push(CAPTURE);
      expect(await w.send(await w.opened(WHOLE))).toMatchObject({ kind: 'ADOPTED' });
      expect(w.told).toEqual([{ subject: 'order', adopted: true, settled: false }]);
      expect(await w.stored(WHOLE)).toMatchObject({ settledHow: 'ADOPTED' });
    });

    it.each(ASKS)('2h. %s accepted but the host cannot write it: it is told later, with no second send', async (_name, key, cents) => {
      const w = world(kind);
      w.hostDown.times = 1;
      const row = await w.opened(key);
      await w.send(row).catch(() => undefined);
      expect((await w.stored(key))?.settledAt).toBeNull();
      await w.sweepFor(10);
      expect(w.told).toHaveLength(1);
      expect(w.sent).toEqual([cents]);
    });

    it.each(ASKS)('2i. %s: the same row sent twice, together or later, asks once', async (_name, key, cents) => {
      const w = world(kind);
      const row = await w.opened(key);
      await Promise.all([w.send(row), w.send(row)]);
      await w.send(row);
      expect(w.sent).toEqual([cents]);
    });

    it('2j. the whole, sent after the sweep took its expired claim: nothing more is asked', async () => {
      const w = world(kind);
      const row = await w.opened(WHOLE);
      w.later(REFUND_CLAIM_TTL_MS + SEC);
      const sweep = await w.onTheWire((retrier) => retrier.runDue());
      await w.send(row);
      await sweep.finish();
      expect(w.sent).toEqual([CAPTURE]);
    });
  });

  describe('3. a lost answer', () => {
    it.each(ASKS)('3a. %s, the money landed: the row stays, the next attempt reads and adopts', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'LOST');
      expect(await w.send(await w.opened(key))).toMatchObject({ kind: 'UNKNOWN', row: { settledAt: null } });
      const before = w.calls.length;
      await w.sweepFor(10);
      expect(w.calls.slice(before)).toEqual(['read']);
      expect(w.sent).toEqual([cents]);
      expect(w.told).toEqual([{ subject: key.subject, adopted: true, settled: false }]);
    });

    it.each(ASKS)('3b. %s, nothing landed: read first, then sent again', async (_name, key, cents) => {
      const w = world(kind);
      w.script(key, 'DOWN');
      await w.send(await w.opened(key));
      const before = w.calls.length;
      await w.sweepFor(10);
      expect(w.calls.slice(before)).toEqual(['read', 'send']);
      expect(w.landed).toEqual([cents]);
    });

    it.each(['LOST', 'DOWN'] as const)('3c. a part, %s, on a provider with no refunded total: kept for a person, never sent again by itself', async (answer) => {
      const w = world(kind, { readBack: false });
      w.script(PART, answer);
      expect(await w.send(await w.opened(PART))).toMatchObject({ kind: 'UNKNOWN' });
      await w.sweepFor(60);
      expect(w.sent).toEqual([1_000]);
      expect(w.live.viewOf(await w.live.find(PART))).toMatchObject({ exhausted: true, inFlight: false });
    });

    it('3d. a part whose first read fails: nothing is sent unread, and it still goes back once', async () => {
      const w = world(kind);
      w.outage.reads = 1;
      await w.send(await w.opened(PART));
      expect(w.sent).toEqual([]);
      await w.sweepFor(40);
      await w.live.press(PART);
      expect(w.landed).toEqual([1_000]);
      expect(w.sent).toEqual([1_000]);
    });
  });

  describe('4. the process dies', () => {
    it('4a. the whole, right after the commit: the next attempt reads the charge, then sends once', async () => {
      const w = world(kind);
      await w.opened(WHOLE);
      await w.sweepFor(1);
      expect(w.calls).toEqual([]);
      await w.sweepFor(40);
      expect(w.calls).toEqual(['read', 'send']);
      expect(w.landed).toEqual([CAPTURE]);
    });

    it('4b. the whole, at every step of the send: the next attempt reads first, and the money goes back once', async () => {
      const phases = new Set<string>();
      for (const i of upTo(STEPS)) {
        const w = world(kind);
        const alive = await w.start(sendRow(await w.opened(WHOLE))).step(i);
        if (!alive) break;
        const settled = ((await w.stored(WHOLE))?.settledAt ?? null) !== null;
        phases.add(w.sent.length === 0 ? 'before the send' : 'after the send');
        const before = w.calls.length;
        await w.sweepFor(40);
        if (!settled) expect(w.calls[before]).toBe('read');
        expect([w.sent, w.landed]).toEqual([[CAPTURE], [CAPTURE]]);
        expect(w.told.length).toBeGreaterThan(0);
      }
      expect([...phases]).toEqual(['before the send', 'after the send']);
    });

    it('4c. a part, right after the commit: never sent by itself, a person sees it and a press sends it', async () => {
      const w = world(kind);
      await w.opened(PART);
      await w.sweepFor(60);
      expect(w.calls).toEqual([]);
      expect(w.live.viewOf(await w.live.find(PART))).toMatchObject({ exhausted: true, inFlight: false, nextAt: null });
      await w.live.press(PART);
      expect(w.landed).toEqual([1_000]);
    });

    it('4d. a part, at every step of the send: before its baseline never sent, after it back exactly once', async () => {
      const phases = new Set<string>();
      for (const i of upTo(STEPS)) {
        const w = world(kind);
        const alive = await w.start(sendRow(await w.opened(PART))).step(i);
        if (!alive) break;
        const baseline = (await w.stored(PART))?.refundedBeforeCents ?? null;
        const asked = w.sent.length > 0;
        phases.add(baseline === null ? 'before the baseline' : asked ? 'after the send' : 'after the baseline');
        if (baseline === null) expect(w.sent).toEqual([]);
        await w.sweepFor(40);
        expect([w.sent, w.landed]).toEqual(baseline === null ? [[], []] : [[1_000], [1_000]]);
        expect(w.told.length > 0).toBe(baseline !== null);
      }
      expect([...phases]).toEqual(['before the baseline', 'after the baseline', 'after the send']);
    });

    it('4e. a part on a provider with no refunded total, at every step: asked at most once', async () => {
      const sends = new Set<number>();
      for (const i of upTo(STEPS)) {
        const w = world(kind, { readBack: false });
        await w.start(sendRow(await w.opened(PART))).step(i);
        const before = w.sent.length;
        await w.sweepFor(60);
        expect(w.sent).toHaveLength(before);
        sends.add(before);
      }
      expect([...sends]).toEqual([0, 1]);
    });
  });

  describe('5. two parts of one charge', () => {
    const ANSWERS: readonly Answer[] = ['OK', 'LOST', 'DOWN'];
    const PAIRS = ANSWERS.flatMap((a) => ANSWERS.map((b) => [a, b] as const));

    it.each(PAIRS)('5a. the part answers %s and the rest %s: each goes back once, whatever the interleaving', async (partAnswer, restAnswer) => {
      const bad: string[] = [];
      for (const i of upTo(STEPS)) {
        for (const j of upTo(STEPS)) {
          const w = world(kind);
          w.script(PART, partAnswer);
          w.script(REST, restAnswer);
          const one = w.start(sendRow(await w.opened(PART)));
          const two = w.start(sendRow(await w.opened(REST)));
          await one.step(i);
          await two.step(j);
          await one.finish();
          await two.finish();
          await w.sweepFor(60);
          for (const key of [PART, REST]) await w.live.press(key);
          await w.sweepFor(40);
          if (sorted(w.landed).join() !== '6100,1000') bad.push(`${i},${j}: landed ${w.landed.join()} sent ${w.sent.join()}`);
        }
      }
      expect(bad.slice(0, 3)).toEqual([]);
    });

    it('5b. the rest waits while the part is on the wire, then the sweep sends it', async () => {
      const w = world(kind);
      const part = await w.onTheWire(sendRow(await w.opened(PART)));
      await w.send(await w.opened(REST));
      expect(w.sent).toEqual([1_000]);
      await part.finish();
      await w.sweepFor(40);
      expect(w.sent).toEqual([1_000, 6_100]);
      expect(w.landed).toEqual([1_000, 6_100]);
    });

    it('5c. with no queue (beside: SEND) the request sends the rest itself, beside the part on the wire', async () => {
      const w = world(kind);
      const part = await w.onTheWire(sendRow(await w.opened(PART)));
      expect(await w.send(await w.opened(REST), { beside: 'SEND' })).toMatchObject({ kind: 'REFUNDED' });
      expect(w.sent).toEqual([1_000, 6_100]);
      await part.finish();
      await w.sweepFor(40);
      expect(w.landed).toEqual([1_000, 6_100]);
    });

    it.each(PAIRS)('5d. with no queue, the part %s and the rest %s: none lands twice, and none is called back that is not', async (partAnswer, restAnswer) => {
      const w = world(kind);
      w.script(PART, partAnswer);
      w.script(REST, restAnswer);
      const part = await w.onTheWire(sendRow(await w.opened(PART)));
      await w.send(await w.opened(REST), { beside: 'SEND' });
      await part.finish();
      await w.sweepFor(60);
      for (const key of [PART, REST]) {
        const times = w.landed.filter((cents) => cents === key.amountCents).length;
        expect(times).toBeLessThanOrEqual(1);
        const settled = (await w.stored(key))?.settledAt ?? null;
        if (settled !== null || w.told.some(({ subject }) => subject === key.subject)) expect(times).toBe(1);
      }
    });
  });

  describe('6. firstAttempt', () => {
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
      const retrier = createRefundRetrier({
        gateway: spied(w.gateway),
        store: spied(w.store),
        host: spied<RefundRetrierHost>({ stillOwed: async () => true, attempted: async () => undefined, refunded: async () => undefined }),
        now: w.now,
      });
      const { kind: outcome } = await retrier.firstAttempt(WHOLE);
      return { outcome, trace };
    }

    it.each([
      ['OK', 0, 'REFUNDED', ['refund']],
      ['REFUSED', 0, 'REFUSED', ['refund']],
      ['NOT_YET', 0, 'NOT_YET', ['refund', 'insert', 'attempted']],
      ['DOWN', 0, 'UNKNOWN', ['refund', 'insert', 'attempted']],
      ['FAILED', 0, 'REFUNDED', ['refund']],
      ['OK', CAPTURE, 'ADOPTED', ['refund', 'refreshCharge']],
    ] as const)('6a. [control] the whole, answered %s with %s back: the reads and writes of today', async (answer, landedBefore, outcome, trace) => {
      expect(await traced(answer, landedBefore)).toEqual({ outcome, trace });
    });

    it('6b. a part: its row is there, held and with its baseline, while the provider has not answered', async () => {
      const w = world(kind);
      const process = await w.onTheWire((retrier) => retrier.firstAttempt(PART));
      const row = await w.stored(PART);
      expect(w.live.viewOf(row)).toMatchObject({ inFlight: true });
      expect(row?.refundedBeforeCents).toBe(0);
      await process.finish();
      expect(w.sent).toEqual([1_000]);
    });
  });
});

describe('7. the host\'s transaction (Prisma store)', () => {
  it.each(ASKS)('7a. %s: a rollback after openFirst leaves no row, and the same ask can be made again', async (_name, key) => {
    const w = world('prisma');
    const rolledBack = w.table.transaction(async (tx) => {
      expect(await mark(w.boot(w.passes, createPrismaRefundRetryStore(tx))).openFirst(key)).not.toBeNull();
      expect(await w.stored(key)).toBeNull();
      throw new Error('the cancel was refused');
    });
    await expect(rolledBack).rejects.toThrow('the cancel was refused');
    expect(await w.stored(key)).toBeNull();
    await w.sweepFor(40);
    expect(w.calls).toEqual([]);
    expect(await w.open(key)).not.toBeNull();
  });

  it('7b. no write names a column the published schema does not have', async () => {
    const w = world('prisma');
    await w.send(await w.opened(PART));
    await w.send(await w.opened(REST));
    expect([...w.table.seen.columns].filter((name) => !COLUMNS.includes(name))).toEqual([]);
  });
});

describe('8. the time limit reaches the provider on every refund', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Answers by URL and method, and keeps each request's signal. */
  function stubFetch(answer: (url: string, method: string) => unknown) {
    const requests: { call: string; signal: AbortSignal | null }[] = [];
    vi.stubGlobal('fetch', async (url: string | URL, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      requests.push({ call: `${method} ${new URL(String(url)).pathname}`, signal: init.signal ?? null });
      return new Response(JSON.stringify(answer(String(url), method)), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    return requests;
  }
  /** The calls our own limit does not stop. */
  async function unlimited(requests: ReturnType<typeof stubFetch>, refund: (signal: AbortSignal) => Promise<unknown>) {
    const limit = new AbortController();
    await refund(limit.signal);
    expect(requests.length).toBeGreaterThan(1);
    limit.abort();
    return requests.filter(({ signal }) => !signal?.aborted).map(({ call }) => call);
  }
  const part = { amount: { amountCents: 1_000, currency: 'BRL' as const } };

  it.each([['the whole', {}], ['a part', part]] as const)('8a. Itaú, %s: the token, the read and the devolução', async (_name, amount) => {
    const requests = stubFetch((url, method) => {
      if (url.includes('/api/jwt')) return { access_token: 'token' };
      if (method === 'PUT') return { id: 'D1', status: 'EM_PROCESSAMENTO', valor: '10.00' };
      return { txid: 'TX1', status: 'CONCLUIDA', valor: { original: '71.00' }, pix: [{ endToEndId: 'E1', valor: '71.00' }] };
    });
    const creds = { environment: 'SANDBOX' as const, fields: { clientId: 'c', clientSecret: 's', pixKey: 'loja@example.com' } };
    const refund = (signal: AbortSignal) => itauProvider(PT_BR_ITAU_COPY).refund!({ providerChargeId: 'TX1', ...amount, signal }, creds);
    expect(await unlimited(requests, refund)).toEqual([]);
  });

  it.each([['[control] the whole', {}], ['a part', part]] as const)('8b. PagBank, %s: the read and the cancel', async (_name, amount) => {
    const charge = (status: string, refunded: number) => ({
      id: 'CHAR_1',
      status,
      amount: { value: CAPTURE, currency: 'BRL', summary: { total: CAPTURE, paid: CAPTURE, refunded } },
      payment_method: { type: 'CREDIT_CARD' },
    });
    const requests = stubFetch((_url, method) => {
      if (method === 'GET') return charge('PAID', 0);
      return 'amount' in amount ? charge('PAID', 1_000) : charge('CANCELED', CAPTURE);
    });
    const creds = { environment: 'SANDBOX' as const, fields: { token: 't', webhookToken: 'w' } };
    const refund = (signal: AbortSignal) => pagbankProvider(PT_BR_PAGBANK_COPY).refund!({ providerChargeId: 'CHAR_1', ...amount, signal }, creds);
    expect(await unlimited(requests, refund)).toEqual([]);
  });
});
