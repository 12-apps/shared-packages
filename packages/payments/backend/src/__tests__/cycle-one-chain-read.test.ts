import { describe, expect, it } from 'vitest';

import { emptyConfig } from '../config/enablement';
import { credentialStoreFrom } from '../config/service';
import { createCycleCollector, type CollectableCycle, type CollectionResult } from '../core/cycle-collection';
import type { CallMark } from '../core/cycle-mark';
import { createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeInput, ChargeSnapshot, MerchantRef } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryProviderConfigStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';

/**
 * ONE READ OF THE CHAIN PER MARKED CHARGE (FUT-9789), over the real collector,
 * gateway and credential store. What the mark names is what the charge walks:
 * a chain that changes in between reaches nobody the mark does not name.
 */

const PLATFORM: MerchantRef = { kind: 'PLATFORM', id: 'platform' };
const CALLED_AT = new Date('2026-12-31T12:00:00Z');
const GONE = new Error('database gone');

type Method = 'PIX' | 'CARD';

interface Options {
  /** Providers in failover order. */
  chain?: string[];
  /** Providers that refuse the connection, so the walk goes on. */
  down?: string[];
  marks?: boolean;
  currency?: string;
  /** The host's `credentials` cannot give the whole chain. */
  headOnly?: boolean;
  /** What the operator does while the cycle is being marked. */
  whileMarking?: (setChain: (ordered: string[]) => Promise<void>) => Promise<void>;
}

/** Every acquirer charges cards in reais; the `dollars` ones also in dollars; `pixkey` takes no card. */
function acquirer(name: string, down: string[], called: string[]): PaymentProviderAdapter {
  return {
    name, displayName: name, credentialSchema: [],
    capabilities: {
      methods: name === 'pixkey' ? ['PIX'] : ['PIX', 'CARD'], savedCards: true, refunds: false, partialRefunds: false, splits: false, webhooks: true,
      tokenization: 'PUBLIC_KEY', ...(name.startsWith('dollars') ? { currencies: ['BRL', 'USD'] } : {}),
    },
    verifyCredentials: async () => ({ ok: true }),
    async createCharge(input: ChargeInput): Promise<ChargeSnapshot> {
      called.push(name);
      if (down.includes(name)) throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) });
      return { provider: name, providerChargeId: `${name}_${input.reference}`, status: 'PENDING', amount: input.amount, method: input.method };
    },
    getCharge: async () => { throw new Error('nobody reads a charge here'); },
    webhook: { verify: async () => false, parse: async () => [] },
  } as unknown as PaymentProviderAdapter;
}

async function world(options: Options = {}) {
  const called: string[] = [];
  const marked: string[] = [];
  const reads = { count: 0, failNext: false };
  const configs = createMemoryProviderConfigStore();
  const names = ['stripe', 'pagbank', 'pixkey', 'dollars', 'dollars2'];
  for (const provider of names) await configs.save(PLATFORM, emptyConfig(provider));
  const setChain = (ordered: string[]) => configs.setProviderPriorities(PLATFORM, ordered);
  await setChain(options.chain ?? ['stripe', 'pagbank']);
  const credentials = credentialStoreFrom({
    ...configs,
    async list(merchant) {
      reads.count += 1;
      if (reads.failNext) { reads.failNext = false; throw GONE; }
      return configs.list(merchant);
    },
  });
  const questions: string[] = [];
  const asking = {
    defaultProvider: (merchant: MerchantRef) => { questions.push('head'); return credentials.defaultProvider(merchant); },
    ...(options.headOnly ? {} : { providerChain: (merchant: MerchantRef) => { questions.push('chain'); return credentials.providerChain(merchant); } }),
  };
  const ledger = createMemoryAttemptLedger();
  const gateway = createPaymentsGateway({
    providers: defineProviders(Object.fromEntries(names.map((name) => [name, acquirer(name, options.down ?? [], called)]))),
    credentials, charges: createMemoryChargeStore(), attempts: ledger, webhooks: createMemoryWebhookInbox(),
  });
  const collector = createCycleCollector({
    gateway, credentials: asking, merchant: PLATFORM,
    enabled: async () => true,
    instruments: async (_group, provider) => ({ instrument: { provider, providerInstrumentId: 'pm_1' }, hasAny: true }),
    cycles: {
      async read(id) {
        const cycle: CollectableCycle = {
          id, groupId: 'sub-1', amount: { amountCents: 9900, currency: options.currency ?? 'BRL' },
          customer: { name: 'Acme Ltda', email: 'fin@acme.example', taxId: '11222333000181' },
        };
        return { cycle, providerChargeId: null };
      },
      recordRaised: async () => undefined,
      ...(options.marks === false ? {} : {
        calls: {
          async mark(_id: string, providers: readonly string[]): Promise<CallMark> {
            marked.push(providers.join('+'));
            await options.whileMarking?.(setChain);
            return { providers, firstCallAt: CALLED_AT, lastCallAt: CALLED_AT };
          },
          clear: async () => undefined,
        },
      }),
    },
  });
  const pay = (method: Method, id = 'cycle-1'): Promise<CollectionResult> =>
    method === 'PIX' ? collector.collectByPush(id) : collector.collectByCard(id);
  const failNextRead = () => { reads.failNext = true; };
  return { pay, called, marked, reads, questions, setChain, failNextRead };
}

const METHODS: Method[] = ['PIX', 'CARD'];

describe.each(METHODS)('a marked charge by %s', (method) => {
  it('reads the chain once', async () => {
    const { pay, reads, marked, called } = await world();
    await pay(method);
    expect(reads.count).toBe(1);
    expect(marked).toHaveLength(1);
    expect(called).toEqual(['stripe']);
  });

  it('reaches nobody the mark does not name, when the chain changes in between', async () => {
    const { pay, marked, called } = await world({ chain: ['stripe'], whileMarking: (setChain) => setChain(['pagbank', 'stripe']) });
    await pay(method);
    expect(marked).toEqual(['stripe']);
    expect(called).toEqual(['stripe']);
  });

  it('is refused, and charges nobody, when the only provider it names is switched off in between', async () => {
    const { pay, marked, called } = await world({ chain: ['stripe'], whileMarking: (setChain) => setChain(['pagbank']) });
    await expect(pay(method)).rejects.toThrow('configured provider');
    expect(marked).toEqual(['stripe']);
    expect(called).toEqual([]);
  });

  it('does not keep a read that failed', async () => {
    const { pay, reads, called, failNextRead } = await world();
    failNextRead();
    await expect(pay(method)).rejects.toThrow(GONE);
    expect(called).toEqual([]);
    await pay(method);
    expect(reads.count).toBe(2);
    expect(called).toEqual(['stripe']);
  });

  it('never shares its read with another charge', async () => {
    const { pay, reads, marked, called, setChain } = await world();
    await pay(method, 'cycle-1');
    await setChain(['pagbank']);
    await pay(method, 'cycle-2');
    await Promise.all([pay(method, 'cycle-3'), pay(method, 'cycle-4')]);
    expect(reads.count).toBe(4);
    expect(marked).toEqual([expect.stringMatching(/^stripe/), 'pagbank', 'pagbank', 'pagbank']);
    expect(called).toEqual(['stripe', 'pagbank', 'pagbank', 'pagbank']);
  });
});

describe('a marked charge', () => {
  it('goes down the whole chain it named', async () => {
    const { pay, reads, marked, called } = await world({ down: ['stripe'] });
    await pay('PIX');
    expect(marked).toEqual(['stripe+pagbank']);
    expect(called).toEqual(['stripe', 'pagbank']);
    expect(reads.count).toBe(1);
  });

  it('by card in dollars, goes to the first provider that charges dollars, in one read', async () => {
    const { pay, reads, marked, called } = await world({ chain: ['stripe', 'dollars', 'dollars2'], currency: 'USD' });
    await pay('CARD');
    expect(marked).toEqual(['dollars']);
    expect(called).toEqual(['dollars']);
    expect(reads.count).toBe(1);
  });

  it('by card in a currency nobody charges, is skipped', async () => {
    const { pay, marked, called } = await world({ currency: 'USD' });
    expect(await pay('CARD')).toEqual({ skipped: 'currency-unsupported', snapshot: null });
    expect([...marked, ...called]).toEqual([]);
  });

  it('by card, is still the head of the chain, even one that takes no card', async () => {
    const { pay, marked, called } = await world({ chain: ['pixkey', 'stripe'] });
    await expect(pay('CARD')).rejects.toThrow();
    expect([...marked, ...called]).toEqual([]);
  });

  it('by card with nothing enabled, is skipped', async () => {
    const { pay } = await world({ chain: [] });
    expect(await pay('CARD')).toEqual({ skipped: 'no-platform-account', snapshot: null });
  });
});

describe('a marked card charge of a host that gives only the head', () => {
  it('still walks exactly what it marked, with one read more', async () => {
    const { pay, reads, marked, called } = await world({ chain: ['stripe'], headOnly: true, whileMarking: (setChain) => setChain(['pagbank', 'stripe']) });
    await pay('CARD');
    expect(marked).toEqual(['stripe']);
    expect(called).toEqual(['stripe']);
    expect(reads.count).toBe(2);
  });
});

describe('a charge with no mark', () => {
  it('asks the store as it always did', async () => {
    const pix = await world({ marks: false });
    await pix.pay('PIX');
    expect(pix.questions).toEqual([]);
    expect(pix.reads.count).toBe(1);
    const card = await world({ marks: false });
    await card.pay('CARD');
    expect(card.questions).toEqual(['head']);
    expect(card.reads.count).toBe(2);
  });
});
