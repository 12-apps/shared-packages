import { describe, expect, it, vi } from 'vitest';
import { ProviderRequestError } from '../core/errors';
import { createRefundRetrier, type RefundRetrierGateway, type RefundRetrierHost } from '../core/refund-series';
import type { RefundRetryStore, RefundSeriesKey } from '../core/refund-series-store';
import { CAPTURE, MIN, SEC, WHOLE, world, type StoreKind } from './refund-first-world';

/**
 * FUT-9549: every paid whole refund comes due once, for its host to be told if it has to be. Those rows and the
 * refunds still owed are due in the same sweep, and neither may wait for the other. Many charges, many stores.
 */
const KINDS: readonly StoreKind[] = ['memory', 'prisma'];
const chargeKey = (name: string): RefundSeriesKey => ({ ...WHOLE, providerChargeId: name, reference: name });

function town(kind: StoreKind, knowsKinds = true) {
  const base = world(kind);
  /** Charges whose host recorded the refund; whose host always throws; and the provider's answers. */
  const recorded = new Set<string>();
  const broken = new Set<string>();
  const down = new Set<string>();
  const sent: string[] = [];
  const told: string[] = [];
  const statements: string[] = [];
  /** What one read of a charge takes. */
  const reading = { ms: 0 };
  /** What waits until it is let go: the provider's answer to a refund, or the host's write of `lost`. */
  const held = new Set<'answer' | 'write'>();
  const waiting: (() => void)[] = [];
  const pass = (part: 'answer' | 'write') => (held.has(part) ? new Promise<void>((done) => waiting.push(done)) : undefined);
  const letGo = () => waiting.splice(0).forEach((done) => done());
  const store = new Proxy(base.store, {
    get: (target, name: keyof RefundRetryStore) => (...given: never[]) => {
      statements.push(name);
      const args = name === 'due' && !knowsKinds ? given.slice(0, 2) : given;
      return (target[name] as (...passed: never[]) => unknown)(...args);
    },
  });
  const gateway: RefundRetrierGateway = {
    async refund(_merchant, provider, { providerChargeId }) {
      sent.push(providerChargeId);
      await pass('answer');
      if (down.has(providerChargeId)) throw new ProviderRequestError(provider, 'answered 503', { httpStatus: 503 });
      return { provider, providerChargeId, providerRefundId: `r-${sent.length}`, status: 'REFUNDED', amount: { amountCents: CAPTURE, currency: 'BRL' } };
    },
    async refreshCharge(_merchant, _provider, chargeId) {
      base.later(reading.ms);
      const back = sent.includes(chargeId) && !down.has(chargeId);
      return { status: back ? 'REFUNDED' : 'PAID', amount: { amountCents: CAPTURE, currency: 'BRL' } };
    },
  };
  const host: RefundRetrierHost = {
    stillOwed: async (row) => !recorded.has(row.providerChargeId),
    attempted: async () => undefined,
    refunded: async (row) => {
      if (broken.has(row.providerChargeId)) throw new Error(`the host could not write ${row.providerChargeId}`);
      if (row.providerChargeId === 'lost') await pass('write');
      told.push(row.providerChargeId);
      recorded.add(row.providerChargeId);
    },
  };
  const retrier = createRefundRetrier({ gateway, store, host, now: base.now });

  /** Attempt 1 is paid; the host records it, unless it is one of the `lost`. */
  const pay = async (name: string, lost = false) => {
    await retrier.firstAttempt(chargeKey(name));
    if (!lost) recorded.add(name);
  };
  /** One minute with `rate` paid refunds spread over it, then the sweep's tick. */
  const minute = async (rate: number, name: string, lost = false) => {
    for (let nth = 0; nth < rate; nth += 1) {
      base.later(MIN / rate);
      await pay(`${name}-${nth}`, lost);
    }
    if (rate === 0) base.later(MIN);
    return retrier.runDue().catch((error: Error) => error);
  };
  /** The refund of `name` is owed and due now. */
  const owe = (name: string) => retrier.openDue(chargeKey(name));
  /** Ticks until the provider is asked for `name`. */
  const waited = async (name: string, most: number, rate = 0) => {
    for (let ticks = 1; ticks <= most; ticks += 1) {
      await minute(rate, `beside-${name}-${ticks}`);
      if (sent.includes(name)) return ticks;
    }
    return Infinity;
  };
  const untoldDue = async () => (await base.store.due(base.now(), 10_000)).filter((row) => row.settledAt !== null).length;
  return { later: base.later, now: base.now, store: base.store, retrier, recorded, broken, down, reading, held, letGo, sent, told, statements, pay, minute, owe, waited, untoldDue };
}

/** One paid refund whose host is to be told and one owed, both due; while `part` is held, only `meanwhile` is told. */
async function heldBeside(kind: StoreKind, part: 'answer' | 'write', meanwhile: string) {
  const pair = town(kind);
  await pair.pay('lost', true);
  pair.later(3 * MIN);
  await pair.owe('owed');
  pair.held.add(part);
  const tick = pair.retrier.runDue();
  try {
    await vi.waitFor(() => expect([pair.sent, pair.told]).toEqual([['lost', 'owed'], [meanwhile]]));
  } finally {
    pair.held.clear();
    pair.letGo();
    await tick;
  }
  expect([...pair.told].sort()).toEqual(['lost', 'owed']);
}

describe.each(KINDS)('the sweep with paid refunds waiting to be told (%s store)', (kind) => {
  for (const rate of [2, 3, 5, 10]) it(`an hour of ${rate} paid refunds a minute: a due retry is taken at the next tick`, async () => {
    const sim = town(kind);
    for (let at = 0; at < 60; at += 1) await sim.minute(rate, `paid-${at}`);
    await sim.owe('owed');
    expect(await sim.waited('owed', 300)).toBe(1);
  });

  it('an hour of 10 a minute that no host recorded: each is told once, none is left behind, nothing is sent again', async () => {
    const sim = town(kind);
    const most = { due: 0 };
    for (let at = 0; at < 60; at += 1) {
      await sim.minute(10, `lost-${at}`, true);
      most.due = Math.max(most.due, await sim.untoldDue());
    }
    expect(most.due).toBe(0);
    for (let at = 0; at < 3; at += 1) await sim.minute(0, 'quiet');
    expect([sim.told.length, new Set(sim.told).size, sim.sent.length]).toEqual([600, 600, 600]);
  });

  it('a pile of 200 paid refunds, after an outage: the retry goes first, and the pile is told at a bounded pace', async () => {
    const sim = town(kind);
    for (let paid = 0; paid < 200; paid += 1) await sim.pay(`pile-${paid}`, true);
    sim.later(3 * MIN);
    await sim.owe('owed');
    expect(await sim.waited('owed', 5)).toBe(1);
    const ofPile = () => sim.told.filter((name) => name.startsWith('pile-'));
    expect(ofPile()).toHaveLength(20);
    for (let at = 0; at < 9; at += 1) await sim.minute(0, 'quiet');
    expect([ofPile().length, new Set(ofPile()).size]).toEqual([200, 200]);
  });

  it('more refunds owed than a tick can take: two are asked a tick, and the paid ones are told beside them', async () => {
    const sim = town(kind);
    for (let owed = 0; owed < 60; owed += 1) {
      sim.down.add(`owed-${owed}`);
      await sim.owe(`owed-${owed}`);
    }
    sim.later(SEC);
    for (let paid = 0; paid < 10; paid += 1) await sim.pay(`paid-${paid}`, true);
    sim.later(3 * MIN);
    const before = sim.sent.length;
    await sim.retrier.runDue();
    expect([sim.sent.length - before, sim.told.length]).toEqual([2, 10]);
  });

  for (const many of [1, 20, 21, 22, 60]) it(`the host throws at each tick for ${many} refunds: retries and other hosts are not held back`, async () => {
    const sim = town(kind);
    for (let bad = 0; bad < many; bad += 1) {
      sim.broken.add(`bad-${bad}`);
      await sim.pay(`bad-${bad}`, true);
    }
    for (let at = 0; at < 15; at += 1) await sim.minute(10, `good-${at}`, true);
    await sim.owe('owed');
    expect(await sim.waited('owed', 5)).toBe(1);
    // Every good one that was due by then: paid at least two minutes before this tick.
    expect(sim.told.filter((name) => name.startsWith('good-')).length).toBeGreaterThanOrEqual(130);
    // And the broken ones are told once their host writes again.
    sim.broken.clear();
    for (let at = 0; at < 12; at += 1) await sim.minute(0, 'quiet');
    expect(sim.told.filter((name) => name.startsWith('bad-')).length).toBe(many);
    expect(new Set(sim.sent).size).toBe(sim.sent.length);
  });

  it('a host that throws is heard once the tick is over', async () => {
    const sim = town(kind);
    sim.broken.add('bad');
    await sim.pay('bad', true);
    await sim.pay('good', true);
    sim.later(3 * MIN);
    await sim.owe('owed');
    await expect(sim.retrier.runDue()).rejects.toThrow('the host could not write bad');
    expect([sim.told, sim.sent]).toEqual([expect.arrayContaining(['good', 'owed']), ['bad', 'good', 'owed']]);
  });

  it('two hosts that throw and a retry whose host throws: every error is heard, none hides another', async () => {
    const sim = town(kind);
    for (const name of ['bad-1', 'bad-2', 'owed']) sim.broken.add(name);
    await sim.pay('bad-1', true);
    await sim.pay('bad-2', true);
    sim.later(3 * MIN);
    await sim.owe('owed');
    const heard = await sim.retrier.runDue().catch((error: AggregateError) => error.errors.map((one: Error) => one.message).sort());
    expect(heard).toEqual(['bad-1', 'bad-2', 'owed'].map((name) => `the host could not write ${name}`));
  });

  it('slow reads of the charge: no telling starts a minute into the tick, so it fits the lease beside two attempts', async () => {
    const sim = town(kind);
    for (let paid = 0; paid < 10; paid += 1) await sim.pay(`slow-${paid}`, true);
    sim.later(3 * MIN);
    sim.reading.ms = 89 * SEC;
    const before = sim.now().getTime();
    await sim.retrier.runDue();
    expect([sim.told, sim.now().getTime() - before]).toEqual([['slow-0'], 89 * SEC]);
    sim.reading.ms = 25 * SEC;
    await sim.retrier.runDue();
    expect(sim.told).toHaveLength(4);
  });

  it('a provider slow to answer a retry: the host of a paid refund is told meanwhile', () => heldBeside(kind, 'answer', 'lost'));

  it('a host slow to write: the refund still owed is sent and told meanwhile', () => heldBeside(kind, 'write', 'owed'));

  it('a tick with nothing due is one statement, and so is the look of one with a retry and a telling', async () => {
    const sim = town(kind);
    await sim.retrier.runDue();
    expect(sim.statements).toEqual(['due']);
    await sim.pay('lost', true);
    sim.later(3 * MIN);
    await sim.owe('owed');
    sim.statements.length = 0;
    expect(await sim.retrier.runDue()).toBe(2);
    expect(sim.statements.filter((name) => name === 'due')).toHaveLength(1);
  });

  it('the most a tick reads: the page, and each kind it lacks once', async () => {
    const sim = town(kind);
    for (let paid = 0; paid < 40; paid += 1) await sim.pay(`pile-${paid}`, true);
    sim.later(3 * MIN);
    sim.statements.length = 0;
    await sim.retrier.runDue();
    expect(sim.statements.filter((name) => name === 'due')).toHaveLength(3);
  });

  it('the store reads one kind apart: the owed oldest first, the paid ones, adopted or not, newest first', async () => {
    const sim = town(kind);
    for (const name of ['sent', 'adopted']) {
      await sim.pay(name, true);
      sim.later(SEC);
    }
    const row = await sim.store.find(WHOLE.provider, 'adopted', WHOLE.subject);
    expect(await sim.store.saveIf({ ...row!, settledHow: 'ADOPTED' }, row!.version)).toBeTruthy();
    for (const name of ['older', 'newer']) {
      await sim.owe(name);
      sim.later(SEC);
    }
    sim.later(3 * MIN);
    const names = async (only?: 'OWED' | 'UNTOLD') => (await sim.store.due(sim.now(), 10, only)).map((due) => due.providerChargeId);
    expect(await names('OWED')).toEqual(['older', 'newer']);
    expect(await names('UNTOLD')).toEqual(['adopted', 'sent']);
    expect((await names()).sort()).toEqual(['adopted', 'newer', 'older', 'sent']);
  });

  it('a store that knows no kinds: no row is run beyond its limit, none twice, and all are told in the end', async () => {
    const sim = town(kind, false);
    for (let paid = 0; paid < 40; paid += 1) await sim.pay(`pile-${paid}`, true);
    sim.later(3 * MIN);
    await sim.owe('owed');
    await sim.retrier.runDue();
    expect(sim.told).toHaveLength(20);
    expect(await sim.waited('owed', 5)).toBe(1);
    await sim.minute(0, 'quiet');
    expect([sim.told.length, new Set(sim.told).size]).toEqual([41, 41]);
  });
});
