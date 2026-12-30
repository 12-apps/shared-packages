import { expect, vi } from 'vitest';

import { CredentialsError, PaymentsError, ProviderRequestError, UnsupportedOperationError } from '../core/errors';
import { createRefundRetrier } from '../core/refund-series';
import type { RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import { createMemoryRefundRetryStore } from '../memory';
import { createPrismaRefundRetryStore, type RefundRetryDelegate } from '../prisma/refund-retry-store';

/** The world of the part refund suites (FUT-5306): one charge, a provider told what to answer, one clock per process. */

export const MIN = 60_000;
export const T0 = Date.parse('2026-12-21T15:00:00.000Z');
const CAPTURE = 11_050;

export const part = (subject: string, amountCents: number | null): RefundSeriesKey => ({
  merchant: { kind: 'TENANT', id: 'tenant-1' },
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  reference: 'ref-1',
  subject,
  boundTo: subject,
  cause: 'test',
  amountCents,
});
export const A = part('part:a', 1_000);
export const B = part('part:b', 700);
export const WHOLE = part('order', null);

/** Errors thrown before the cancel's own request; NOT_CONNECTED is a host's own, which says nothing of when. */
const NEVER_DISPATCHED = {
  NOT_CONNECTED: () => notConnected(),
  CREDENTIALS: () => new CredentialsError('pagbank', 'the store is not connected'),
  UNSUPPORTED: () => new UnsupportedOperationError('pagbank', 'partialRefund'),
};

type Answer = 'OK' | 'LOST' | 'DOWN' | 'REFUSED' | 'FAILED' | 'NOT_YET' | keyof typeof NEVER_DISPATCHED;
export const answered = (httpStatus: number) => new ProviderRequestError('pagbank', `answered ${httpStatus}`, { httpStatus });
export const notConnected = () => new PaymentsError('NotConnected', 'the store is not connected');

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

type PrismaRow = Awaited<ReturnType<RefundRetryDelegate['create']>>;

/** The table behind the Prisma store: one row per part, and a write only over the version it read. */
export function refundTable(): RefundRetryDelegate {
  const rows: PrismaRow[] = [];
  const due = (row: PrismaRow, now: Date) => row.settledAt === null && !row.exhausted && row.nextAt !== null && row.nextAt <= now;
  const at = (key: Pick<PrismaRow, 'provider' | 'providerChargeId' | 'subject'>) =>
    rows.find((row) => row.provider === key.provider && row.providerChargeId === key.providerChargeId && row.subject === key.subject);
  return {
    async findUnique({ where }) {
      const row = at(where.provider_providerChargeId_subject);
      return row ? { ...row } : null;
    },
    async findMany({ where, take }) {
      const found = rows.filter((row) => ('reference' in where ? row.reference === where.reference : due(row, where.nextAt.lte)));
      return found.sort((one, other) => Number(one.nextAt) - Number(other.nextAt)).slice(0, take).map((row) => ({ ...row }));
    },
    async create({ data }) {
      if (at(data)) throw Object.assign(new Error('unique'), { code: 'P2002' });
      const row = { refundedBeforeCents: null, refundedBeforeAt: null, lastSentCents: null, ...data, id: `row-${rows.length + 1}`, version: 0 };
      rows.push(row);
      return { ...row };
    },
    async updateMany({ where, data }) {
      const row = rows.find((each) => each.id === where.id && each.version === where.version);
      if (row) Object.assign(row, data);
      return { count: row ? 1 : 0 };
    },
  };
}

const statusOf = (back: number) => {
  if (back === 0) return 'PAID' as const;
  return back >= CAPTURE ? ('REFUNDED' as const) : ('PARTIALLY_REFUNDED' as const);
};

export const STORES = { memory: createMemoryRefundRetryStore, prisma: () => createPrismaRefundRetryStore(refundTable()) };

export function world({ readBack = true, kept = 'memory' as keyof typeof STORES } = {}) {
  const clock = { at: T0 };
  const calls: string[] = [];
  const interruptions: Interruption[] = [];
  const provider = { back: 0, sent: [] as number[], landed: [] as number[], reasons: [] as (string | undefined)[], script: [] as Answer[], reads: [] as Error[], readBack };
  const gateway = {
    async refund(_merchant: unknown, _provider: unknown, input: { amount?: { amountCents: number }; reason?: string }) {
      const next = provider.script.shift() ?? 'OK';
      if (next in NEVER_DISPATCHED) throw NEVER_DISPATCHED[next as keyof typeof NEVER_DISPATCHED]();
      const cents = input.amount?.amountCents ?? CAPTURE - provider.back;
      provider.sent.push(cents);
      provider.reasons.push(input.reason);
      if (next === 'DOWN') throw answered(503);
      // A real provider holds no more than its capture.
      if (provider.back >= CAPTURE) throw answered(422);
      if (next === 'REFUSED') throw answered(422);
      if (next === 'NOT_YET') throw new ProviderRequestError('pagbank', 'not yet', { httpStatus: 400, refundRefusal: 'NOT_YET' });
      const status = next === 'FAILED' ? ('FAILED' as const) : ('REFUNDED' as const);
      if (status === 'REFUNDED') {
        provider.back += cents;
        provider.landed.push(cents);
      }
      if (next === 'LOST') throw answered(504);
      return { provider: 'pagbank', providerChargeId: 'CHAR_1', providerRefundId: `r${provider.sent.length}`, status, amount: { amountCents: cents, currency: 'BRL' } };
    },
    async refreshCharge() {
      const failure = provider.reads.shift();
      if (failure) throw failure;
      return {
        status: statusOf(provider.back),
        amount: { amountCents: CAPTURE, currency: 'BRL' },
        ...(provider.readBack ? { refundedAmount: { amountCents: provider.back, currency: 'BRL' } } : {}),
      };
    },
  };
  const store = STORES[kept]();
  const host = { stillOwed: vi.fn(async () => true), attempted: vi.fn(async () => undefined), refunded: vi.fn(async () => undefined) };
  const onProviderFailure = vi.fn();
  /** A process of its own, whose clock runs `ahead` ms (behind, when negative) of the others'. */
  const processOf = (ahead: number) =>
    createRefundRetrier({ gateway: counted(gateway, calls, interruptions), store: counted(store, calls, interruptions), host, onProviderFailure, now: () => new Date(clock.at + ahead) });
  const retrier = processOf(0);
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
  return { clock, calls, provider, store, host, onProviderFailure, retrier, processOf, row, before, sweepFor, ranOut };
}

/** `key`'s row as an attempt of it leaves it when its process dies after the send. */
export const inDoubtRow = (key: RefundSeriesKey, at: number, over: Partial<RefundSeriesRow> = {}) => ({
  ...key, cause: null, amountCents: key.amountCents ?? null, series: 1, attempt: 1, nextAt: new Date(at + 2 * MIN).toISOString(),
  claimedAt: null, exhausted: false, refusal: 'UNKNOWN' as const, reported: false, settledAt: null, settledHow: null,
  refundedBeforeCents: 0, refundedBeforeAt: new Date(at).toISOString(), ...over,
});
