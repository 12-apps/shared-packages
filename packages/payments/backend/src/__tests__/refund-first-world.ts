import { ProviderRequestError, UnsupportedOperationError } from '../core/errors';
import { NOTHING_TO_REFUND } from '../core/refund-retry';
import { createRefundRetrier, type RefundRetrier, type RefundRetrierGateway, type RefundRetrierHost } from '../core/refund-series';
import type { RefundInput } from '../core/refund-input';
import type { RefundRetryStore, RefundSeriesKey } from '../core/refund-series-store';
import { createMemoryRefundRetryStore } from '../memory';
import { createPrismaRefundRetryStore, type RefundRetryDelegate } from '../prisma/refund-retry-store';

/**
 * The world of the first send suites (FUT-8466, FUT-8801): one charge at a provider with a real balance,
 * both stores, and processes that can die at any call. The Prisma store runs on a delegate that keeps rows,
 * enforces the unique key, and aborts its transaction on a violation as PostgreSQL does: this package has
 * no PostgreSQL harness.
 */

export const SEC = 1_000;
export const MIN = 60 * SEC;
const T0 = Date.parse('2026-12-23T15:00:00.000Z');
export const CAPTURE = 7_100;

export const keyOf = (subject: string, amountCents: number | null, boundTo = subject): RefundSeriesKey => ({
  merchant: { kind: 'TENANT', id: 'tenant-1' },
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  reference: 'order-1',
  subject,
  boundTo,
  cause: 'test',
  amountCents,
});
export const WHOLE = keyOf('order', null);
export const PART = keyOf('problem-report:1', 1_000);
/** The cancel of the same pedido: what is left beside the part. */
export const REST = keyOf('order', 6_100);

/** LOST moves the money and loses the answer; the others but OK move none. */
export type Answer = 'OK' | 'LOST' | 'DOWN' | 'REFUSED' | 'NOT_YET' | 'FAILED' | 'UNSUPPORTED';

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
  /** The charge cannot be read at all: decided before any request. */
  const unreadable = { now: false };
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
      if (unreadable.now) throw new UnsupportedOperationError('pagbank', 'refreshCharge');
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
  return { gateway, calls, sent, landed, inputs, outage, unreadable, script };
}

type Columns = Record<string, unknown> & { id: string; version: number };
const uniqueOf = (row: Record<string, unknown>) => [row.provider, row.providerChargeId, row.subject].join('|');

/** The `PaymentRefundRetry` columns of the published schema: a write naming any other one needs a migration. */
export const COLUMNS =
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
      async findMany({ where, orderBy, take }: { where: Record<string, unknown>; orderBy?: { nextAt: 'asc' | 'desc' }; take?: number }) {
        alive();
        const how = where.settledHow as null | { in: unknown[] } | undefined;
        const due = where.nextAt as { lte: Date } | undefined;
        return visible()
          .filter((row) =>
            due
              ? row.settledAt === null && row.exhausted === false && row.nextAt !== null && (row.nextAt as Date) <= due.lte &&
                (how === undefined || (how === null ? row.settledHow === null : how.in.includes(row.settledHow)))
              : row.merchantId === where.merchantId && row.reference === where.reference,
          )
          .sort((a, b) => (orderBy?.nextAt === 'desc' ? -1 : 1) * (Number(a.nextAt) - Number(b.nextAt)))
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
  /** Every committed row, changed by hand: what another release may have left. */
  const edit = (columns: Partial<Columns>) => committed.forEach((row, id) => committed.set(id, { ...row, ...columns } as Columns));
  return { seen, plain: delegateOver(committed), transaction, edit };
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

export type StoreKind = 'memory' | 'prisma';
interface Told {
  subject: string;
  adopted: boolean;
  /** The row was already settled when the host was told. */
  settled: boolean;
}

export function world(kind: StoreKind, options: { readBack?: boolean; /** The host's calls stop at the gate too, and once told it owes nothing. */ recording?: boolean } = {}) {
  const provider = scriptedProvider(options.readBack ?? true);
  const table = fakeTable();
  const base: RefundRetryStore = kind === 'memory' ? createMemoryRefundRetryStore() : createPrismaRefundRetryStore(table.plain);
  const time = { at: T0 };
  const told: Told[] = [];
  /** The amount said with each telling. */
  const toldCents: (number | null)[] = [];
  const hostDown = { times: 0 };
  /** False once the pedido no longer owes the refund. */
  const owed = { now: true };
  /** The next `times` writes of a row fail once the provider was asked: the database went away meanwhile. */
  const storeDown = { times: 0 };
  const store: RefundRetryStore = {
    insert: (row) => base.insert(row),
    find: (...args) => base.find(...args),
    findByReference: (...args) => base.findByReference(...args),
    due: (...args) => base.due(...args),
    saveIf: async (row, version) => {
      if (storeDown.times > 0 && provider.sent.length > 0) {
        storeDown.times -= 1;
        throw new Error('the database went away');
      }
      return base.saveIf(row, version);
    },
  };
  const stored = (key: RefundSeriesKey) => store.find(key.provider, key.providerChargeId, key.subject);
  const host: RefundRetrierHost = {
    stillOwed: async () => owed.now,
    attempted: async () => undefined,
    refunded: async (row, { adopted, refundedCents = null }) => {
      if (hostDown.times > 0) {
        hostDown.times -= 1;
        throw new Error('the host could not write');
      }
      toldCents.push(refundedCents);
      told.push({ subject: row.subject, adopted, settled: ((await store.find(row.provider, row.providerChargeId, row.subject))?.settledAt ?? null) !== null });
      if (options.recording) owed.now = false;
    },
  };
  const now = () => new Date(time.at);
  const boot = (gate: () => Promise<void>, over: RefundRetryStore = store): RefundRetrier =>
    createRefundRetrier({ gateway: gated(provider.gateway, gate, true), store: gated(over, gate), host: options.recording ? gated(host, gate) : host, now });
  /** A retrier whose ports `spy` watches; its host only listens. */
  const bootOver = (spy: <T extends object>(port: T) => T): RefundRetrier =>
    createRefundRetrier({
      gateway: spy(provider.gateway),
      store: spy(store),
      host: spy<RefundRetrierHost>({ stillOwed: async () => true, attempted: async () => undefined, refunded: async () => undefined }),
      now,
    });
  /** Two calls never share an instant. */
  const passes = async () => void (time.at += 1);
  const bootLive = (over: RefundRetryStore): RefundRetrier => boot(passes, over);
  const live = boot(passes);

  /** A host reserves the refund in its own transaction: the row is due, nothing is asked. */
  const reserve = (key: RefundSeriesKey): Promise<boolean> =>
    kind === 'memory' ? live.openDue(key) : table.transaction((tx) => boot(passes, createPrismaRefundRetryStore(tx)).openDue(key));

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
  return { ...provider, table, store, host, stored, told, toldCents, hostDown, owed, storeDown, now, live, boot, bootLive, bootOver, passes, reserve, start, onTheWire, later, sweepFor };
}

/** What a host asks for: the whole charge, or a part of it, with the cents that go back. */
export const ASKS = [
  ['the whole', WHOLE, CAPTURE],
  ['a part', PART, 1_000],
] as const;
export const sorted = (cents: readonly number[]) => [...cents].sort((a, b) => b - a);
export const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);
/** More stops than one attempt has: past its end, it ran whole. */
export const STEPS = 18;
/** Runs one series by its key, as a host does after its commit. */
export const runOne = (key: RefundSeriesKey) => (retrier: RefundRetrier) => {
  if (!retrier.runOne) throw new Error('the retrier cannot run one series');
  return retrier.runOne(key);
};
