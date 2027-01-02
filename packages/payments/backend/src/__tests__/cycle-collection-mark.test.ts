import { describe, expect, it } from 'vitest';

import { createCycleCollector, type CollectableCycle, type CycleCollectionDeps } from '../core/cycle-collection';
import {
  AmbiguousChargeError,
  ChargeDeclinedError,
  ChargeNotPersistedError,
  CredentialsError,
  CustomerRequirementsError,
  NoProviderSucceededError,
  UnknownProviderError,
  UnsupportedOperationError,
} from '../core/errors';
import type { ChargeSnapshot, MerchantRef } from '../core/types';

/**
 * THE MARK ON A CYCLE (FUT-9789): a host that gives `calls` is told before the
 * provider is, so that a plan change can see a payment whose process died.
 *
 * `happened` is the whole story of a call, in order: what was marked, what was
 * charged, what was cleared and what was recorded.
 */

const PLATFORM: MerchantRef = { kind: 'PLATFORM', id: 'platform' };
const CYCLE: CollectableCycle = {
  id: 'cycle-1', groupId: 'sub-1', amount: { amountCents: 9900, currency: 'BRL' },
  customer: { name: 'Acme Ltda', email: 'fin@acme.example', taxId: '11222333000181' },
};
const CALLED_AT = new Date('2026-12-31T12:00:00Z');
/** After any moment the tests run at: the charge was raised by this call, not read back. */
const RAISED_NOW = new Date('2999-01-01T00:00:00Z');
const LATER = new Date('2026-12-31T12:01:00Z');
const ALONE = { providers: ['stripe'], firstCallAt: CALLED_AT, lastCallAt: CALLED_AT };
const GONE = new Error('database gone');
/** Another call marked the row first: nobody knows whether it still runs. */
const NOT_ALONE = { ...ALONE, lastCallAt: LATER };

type Answer = ChargeSnapshot['status'] | Error;

interface Options {
  charge?: Answer;
  mark?: unknown;
  row?: Awaited<ReturnType<CycleCollectionDeps['cycles']['read']>>;
  hasCard?: boolean;
  currency?: string;
  quotes?: boolean;
  /** What the gateway says of who may be called. `false`: it cannot say. */
  chain?: string[] | false;
  noPair?: boolean;
  clearFails?: boolean;
  /** The host's reporter of a failed clear. Default: it listens. */
  reporter?: 'THROWS' | 'NONE' | undefined;
}

function world(options: Options = {}) {
  const happened: string[] = [];
  const cleared: unknown[] = [];
  const unclear: unknown[] = [];
  const asked: unknown[] = [];
  const cycle = { ...CYCLE, amount: { ...CYCLE.amount, currency: options.currency ?? 'BRL' } };
  const deps = {
    gateway: {
      async charge(_merchant: MerchantRef, input: { method: string }, pin?: { provider?: string }) {
        happened.push(`charge ${input.method}${pin?.provider ? ` at ${pin.provider}` : ''}`);
        const answer = options.charge ?? 'PENDING';
        if (answer instanceof Error) throw answer;
        const snapshot = { provider: 'stripe', providerChargeId: 'pi_1', status: answer, amount: cycle.amount, method: input.method };
        return { provider: 'stripe', providerChargeId: 'pi_1', snapshot, createdAt: RAISED_NOW };
      },
      ...(options.chain === false ? {} : {
        async providersFor(_merchant: MerchantRef, question: unknown) {
          asked.push(question);
          return options.chain ?? ['stripe', 'pagbank'];
        },
      }),
      async quoteInstallments(_merchant: MerchantRef, request: { amount: unknown; installments: number }) {
        if (options.quotes === false) return { ok: false, refusal: 'installments-unsupported' };
        return { ok: true, provider: 'stripe', quote: { installments: request.installments, perInstallment: request.amount, total: request.amount, interest: request.amount } };
      },
    },
    credentials: { defaultProvider: async () => 'stripe' },
    merchant: PLATFORM,
    enabled: async () => true,
    instruments: async () => ({
      instrument: options.hasCard === false ? null : { provider: 'stripe', providerInstrumentId: 'pm_1' },
      hasAny: options.hasCard !== false,
    }),
    cycles: {
      read: async () => options.row ?? { cycle, providerChargeId: null },
      async recordRaised() { happened.push('record'); },
      ...(options.noPair ? {} : {
        calls: {
          async mark(id: string, providers: readonly string[]) {
            happened.push(`mark ${id} ${providers.join('+')}`);
            if (options.mark instanceof Error) throw options.mark;
            return options.mark ?? ALONE;
          },
          async clear(id: string, mark: unknown) {
            happened.push(`clear ${id}`);
            cleared.push(mark);
            if (options.clearFails) throw GONE;
          },
          ...(options.reporter === 'NONE' ? {} : {
            onClearFailed(id: string, error: unknown) {
              unclear.push([id, error]);
              if (options.reporter === 'THROWS') throw new Error('logger gone');
            },
          }),
        },
      }),
    },
  } as unknown as CycleCollectionDeps;
  return { collector: createCycleCollector(deps), happened, cleared, asked, unclear };
}

const PIX = 'mark cycle-1 stripe+pagbank';
const CARD = 'mark cycle-1 stripe+pagbank';

describe('a marked cycle', () => {
  it('is marked before the provider is called, by Pix, with the whole chain', async () => {
    const { collector, happened, asked } = world();
    await collector.collectByPush('cycle-1');
    expect(happened).toEqual([PIX, 'charge PIX', 'record']);
    expect(asked).toEqual([{ method: 'PIX', currency: 'BRL' }]);
  });

  it('is marked before the provider is called, by card, with everyone that card charge may reach', async () => {
    const { collector, happened, asked } = world({ chain: ['stripe'] });
    await collector.collectByCard('cycle-1');
    expect(happened).toEqual(['mark cycle-1 stripe', 'charge CARD', 'record']);
    expect(asked).toEqual([{ method: 'CARD', currency: 'BRL', cardOwner: 'stripe' }]);
  });

  it('is marked with the one provider that quoted, when the card is split', async () => {
    const { collector, happened, asked } = world();
    await collector.collectByCard('cycle-1', { installments: 3 });
    expect(happened).toEqual(['mark cycle-1 stripe', 'charge CARD at stripe', 'record']);
    expect(asked).toEqual([]);
  });

  it.each(['no-longer-open', 'being-processed'] as const)('charges nothing when the host says %s', async (refusal) => {
    const pix = world({ mark: refusal });
    await expect(pix.collector.collectByPush('cycle-1')).resolves.toEqual({ skipped: refusal, snapshot: null });
    const card = world({ mark: refusal });
    await expect(card.collector.collectByCard('cycle-1')).resolves.toEqual({ skipped: refusal, snapshot: null });
    expect([...pix.happened, ...card.happened]).toEqual([PIX, CARD]);
  });

  it('charges nothing when the mark could not be saved', async () => {
    const { collector, happened } = world({ mark: new Error('database gone') });
    await expect(collector.collectByPush('cycle-1')).rejects.toThrow('database gone');
    expect(happened).toEqual([PIX]);
  });

  it('charges nothing when nobody can say who would be called, or nobody would', async () => {
    const mute = world({ chain: false });
    await expect(mute.collector.collectByPush('cycle-1')).rejects.toBeInstanceOf(UnsupportedOperationError);
    const empty = world({ chain: [] });
    await expect(empty.collector.collectByPush('cycle-1')).rejects.toBeInstanceOf(NoProviderSucceededError);
    expect([...mute.happened, ...empty.happened]).toEqual([]);
  });

  it('is not marked by a call that skips', async () => {
    const skips = [
      world({ row: 'settled' }).collector.collectByPush('cycle-1'),
      world({ row: { cycle: CYCLE, providerChargeId: 'pi_0' } }).collector.collectByCard('cycle-1'),
    ];
    expect((await Promise.all(skips)).map((one) => one.skipped)).toEqual(['already-paid', 'already-charged']);
    const late = [world({ currency: 'USD' }), world({ hasCard: false }), world({ quotes: false })];
    await late[0]!.collector.collectByPush('cycle-1');
    await late[1]!.collector.collectByCard('cycle-1');
    await late[2]!.collector.collectByCard('cycle-1', { installments: 3 });
    expect(late.flatMap((one) => one.happened)).toEqual([]);
  });
});

describe('the mark after the call', () => {
  const nothingCharged: Array<[string, Answer]> = [
    ['a decline', 'DECLINED'],
    ['a thrown decline', new ChargeDeclinedError('stripe', 'CARD_DECLINED', 'no')],
    ['every provider proven to have charged nothing', new NoProviderSucceededError([])],
    ['no credentials', new CredentialsError('stripe', 'not connected')],
    ['an unsupported call', new UnsupportedOperationError('stripe', 'PIX')],
    ['an unknown provider', new UnknownProviderError('stripe')],
    ['buyer fields missing', new CustomerRequirementsError('stripe', [])],
  ];
  const maybeCharged: Array<[string, Answer]> = [
    ['a charge still open', 'PENDING'],
    ['a charge paid', 'PAID'],
    ['an unknown outcome', new AmbiguousChargeError('stripe', 'cycle-1', 'PROBE_FAILED')],
    ['a charge that was not saved', new ChargeNotPersistedError('stripe', 'pi_1', 'cycle-1', true)],
    ['a timeout', Object.assign(new Error('timeout'), { name: 'TimeoutError' })],
    ['an error nobody knows', new Error('database gone')],
  ];
  const run = async (options: Options, how: 'collectByPush' | 'collectByCard') => {
    const w = world(options);
    const answer = await w.collector[how]('cycle-1').catch((error: unknown) => error);
    return { ...w, answer };
  };

  describe.each(['collectByPush', 'collectByCard'] as const)('%s', (how) => {
    it.each(nothingCharged)('is cleared by %s', async (_name, charge) => {
      const { cleared, answer } = await run({ charge }, how);
      expect(cleared).toEqual([ALONE]);
      if (charge instanceof Error) expect(answer).toBe(charge);
      else expect(answer).toMatchObject({ skipped: null, snapshot: { status: 'DECLINED' } });
    });

    it.each(maybeCharged)('is kept by %s', async (_name, charge) => {
      const { cleared, happened } = await run({ charge }, how);
      expect(cleared).toEqual([]);
      expect(happened[1]).toMatch(/^charge/);
    });

    it.each(nothingCharged)('is kept by %s when another call marked the cycle first', async (_name, charge) => {
      const { cleared } = await run({ charge, mark: NOT_ALONE }, how);
      expect(cleared).toEqual([]);
    });

    it('does not hide the answer when it cannot be cleared', async () => {
      expect((await run({ charge: 'DECLINED', clearFails: true }, how)).answer).toMatchObject({ snapshot: { status: 'DECLINED' } });
      const refused = new NoProviderSucceededError([]);
      expect((await run({ charge: refused, clearFails: true }, how)).answer).toBe(refused);
    });

    it.each([undefined, 'THROWS', 'NONE'] as const)('tells the host that it could not be cleared, and keeps the answer (its reporter: %s)', async (reporter) => {
      const { answer, unclear } = await run({ charge: 'DECLINED', clearFails: true, reporter }, how);
      expect(answer).toMatchObject({ skipped: null, snapshot: { status: 'DECLINED' } });
      expect(unclear).toEqual(reporter === 'NONE' ? [] : [['cycle-1', GONE]]);
    });

    it('tells nothing when it was cleared', async () => {
      expect((await run({ charge: 'DECLINED' }, how)).unclear).toEqual([]);
    });
  });
});

describe('a host without the pair', () => {
  it('collects as before, and the gateway is not asked who it would call', async () => {
    const pix = world({ noPair: true, chain: false });
    await expect(pix.collector.collectByPush('cycle-1')).resolves.toMatchObject({ skipped: null });
    const card = world({ noPair: true, chain: false, charge: 'DECLINED' });
    await expect(card.collector.collectByCard('cycle-1')).resolves.toMatchObject({ snapshot: { status: 'DECLINED' } });
    expect([pix.happened, card.happened]).toEqual([['charge PIX', 'record'], ['charge CARD']]);
  });
});
