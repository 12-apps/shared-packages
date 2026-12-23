/* probe kit: engine-agnostic world, both stores, clocks per process */
import * as headSeries from '../../core/refund-series';
import * as headMem from '../../memory';
import * as headPrisma from '../../prisma/refund-retry-store';
import * as headErr from '../../core/errors';
import * as mainSeries from '../../../src-main/core/refund-series';
import * as mainMem from '../../../src-main/memory';
import * as mainPrisma from '../../../src-main/prisma/refund-retry-store';
import * as mainErr from '../../../src-main/core/errors';

export const ENGINES: any = {
  head: { ...headSeries, ...headMem, ...headPrisma, ...headErr },
  main: { ...mainSeries, ...mainMem, ...mainPrisma, ...mainErr },
};
export const T0 = Date.parse('2026-12-21T15:00:00.000Z');
export const MIN = 60_000;
export const part = (subject: string, amountCents: number | null, boundTo = subject): any => ({
  merchant: { kind: 'TENANT', id: 't1' }, provider: 'pagbank', providerChargeId: 'CHAR_1', reference: 'ref-1', subject, boundTo, cause: 'test', amountCents,
});
/** Fake Prisma delegate: unique key, updateMany on version, copies in and out. */
export function fakeDelegate() {
  const rows: any[] = [];
  let n = 0;
  const copy = (r: any) => (r ? { ...r } : null);
  return {
    rows,
    async findUnique({ where: { provider_providerChargeId_subject: k } }: any) {
      return copy(rows.find((r) => r.provider === k.provider && r.providerChargeId === k.providerChargeId && r.subject === k.subject));
    },
    async findMany({ where, orderBy, take }: any) {
      let out = rows.filter((r) => 'reference' in where
        ? r.merchantKind === where.merchantKind && r.merchantId === where.merchantId && r.reference === where.reference
        : r.settledAt === null && !r.exhausted && r.nextAt && r.nextAt <= where.nextAt.lte);
      if (orderBy) out = [...out].sort((a, b) => a.nextAt - b.nextAt);
      return out.slice(0, take ?? out.length).map(copy);
    },
    async create({ data }: any) {
      if (rows.some((r) => r.provider === data.provider && r.providerChargeId === data.providerChargeId && r.subject === data.subject)) throw Object.assign(new Error('unique'), { code: 'P2002' });
      const row = { refundedBeforeCents: null, refundedBeforeAt: null, lastSentCents: null, ...data, id: `row-${String(++n).padStart(4, '0')}`, version: 0 };
      rows.push(row);
      return copy(row);
    },
    async updateMany({ where, data }: any) {
      const row = rows.find((r) => r.id === where.id && r.version === where.version);
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  };
}
export function world(o: { engine?: string; prisma?: boolean; captured?: number; readBack?: boolean; stillOwed?: (row: any) => boolean } = {}) {
  const E = ENGINES[o.engine ?? 'head'];
  const captured = o.captured ?? 11_050;
  const thrown = (httpStatus: number, more: any = {}) => new E.ProviderRequestError('pagbank', `answered ${httpStatus}`, { httpStatus, ...more });
  const sent: number[] = []; const landed: number[] = []; const calls: string[] = [];
  const answers = new Map<string, string[]>();
  const outage = { reads: 0 }; const lag = { cents: 0 }; const flags = { readBack: o.readBack ?? true };
  const back = () => landed.reduce((s, c) => s + c, 0);
  const gateway = {
    async refund(_m: any, _p: any, input: any) {
      calls.push('refund');
      const asked = input.amount?.amountCents ?? null;
      const cents = asked ?? captured - back();
      sent.push(cents);
      const next = answers.get(String(asked ?? 0))?.shift() ?? 'OK';
      if (next === 'DOWN') throw thrown(503);
      if (next === 'REFUSED') throw thrown(422);
      if (next === 'NOT_YET') throw thrown(400, { refundRefusal: 'NOT_YET' });
      if (next === 'NODISPATCH') throw new Error('not connected');
      const ans = (status: string) => ({ provider: 'pagbank', providerChargeId: 'CHAR_1', providerRefundId: `r-${sent.length}`, status, amount: { amountCents: cents, currency: 'BRL' } });
      if (next === 'FAILED') return ans('FAILED');
      if (back() >= captured) throw thrown(400, { providerCode: 'NOTHING' });
      if (cents > captured - back()) throw thrown(400);
      landed.push(cents);
      if (next === 'LOST') throw thrown(504);
      return ans('REFUNDED');
    },
    async refreshCharge() {
      calls.push('read');
      if (outage.reads > 0) { outage.reads -= 1; throw thrown(503); }
      const b = back() - lag.cents;
      return { status: b >= captured ? 'REFUNDED' : b > 0 ? 'PARTIALLY_REFUNDED' : 'PAID', amount: { amountCents: captured, currency: 'BRL' }, ...(flags.readBack ? { refundedAmount: { amountCents: b, currency: 'BRL' } } : {}) };
    },
  };
  const delegate = fakeDelegate();
  const store = o.prisma ? E.createPrismaRefundRetryStore(delegate) : E.createMemoryRefundRetryStore();
  const time = { at: T0 };
  const told: { subject: string; adopted: boolean }[] = []; const trail: string[] = []; const tracker: string[] = [];
  const gated = (port: any, gate: () => Promise<void>, answerToo = false, count = false): any => new Proxy(port, { get(t, name) {
    const m = Reflect.get(t, name); if (typeof m !== 'function') return m;
    return async (...a: any[]) => { await gate(); if (count) calls.push(`store.${String(name)}`); try { return await m.apply(t, a); } finally { if (answerToo) await gate(); } };
  } });
  const boot = (gate: () => Promise<void>, skew = 0): any => E.createRefundRetrier({
    gateway: gated(gateway, gate, true), store: gated(store, gate, false, true),
    host: gated({
      stillOwed: async (row: any) => o.stillOwed?.(row) ?? true,
      attempted: async (row: any, refusal: string, e: any) => void trail.push(`${row.subject}#${row.attempt}:${refusal}:${e?.message ?? ''}`),
      refunded: async (row: any, x: any) => void told.push({ subject: row.subject, adopted: x.adopted }),
    }, gate),
    onProviderFailure: (f: any) => void tracker.push(`${f.severity}:${f.message}`),
    now: () => new Date(time.at + skew),
  });
  const passes = async () => void (time.at += 1);
  const live = boot(passes);
  const start = (act: (r: any) => Promise<any>, skew = 0) => {
    const held: (() => void)[] = []; const life: any = { over: false, wake: () => {}, result: undefined, error: undefined };
    const gate = async () => { await new Promise<void>((r) => { held.push(r); life.wake(); }); await passes(); };
    const run = act(boot(gate, skew)).then((r) => void (life.result = r), (e) => void (life.error = e)).finally(() => { life.over = true; life.wake(); });
    const arrived = async () => { while (!life.over && held.length === 0) await new Promise<void>((r) => void (life.wake = r)); };
    const step = async (stops = 1) => { await arrived(); for (let d = 0; d < stops && !life.over; d += 1) { held.shift()?.(); await arrived(); } return !life.over; };
    return { life, step, finish: async () => { while (await step()); await run; return life.result; } };
  };
  const sweepFor = async (minutes: number, skew?: number) => { const r = skew === undefined ? live : boot(passes, skew); for (let m = 0; m < minutes; m += 1) { time.at += MIN; await r.runDue(); } };
  const dayGoesOn = async (...keys: any[]) => { await sweepFor(40); for (const k of [...keys, ...keys]) { await live.press(k); await sweepFor(40); } };
  const script = (key: any, ...next: string[]) => void answers.set(String(key.amountCents ?? 0), next);
  return { E, sent, landed, calls, outage, lag, flags, store, delegate, time, told, trail, tracker, live, boot, start, sweepFor, dayGoesOn, script, back, passes, land: (c: number) => void landed.push(c), row: (k: any) => store.find(k.provider, k.providerChargeId, k.subject) };
}
export const rng = (seed: number) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
