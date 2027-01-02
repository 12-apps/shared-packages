import { describe, expect, it } from 'vitest';

import { type CycleCollectionDeps, createCycleCollector } from '../core/cycle-collection';
import { type ChargeOptions, type PaymentsGateway, createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import type { ProviderRegistry } from '../core/registry';
import type { ChargeInput, ChargeSnapshot, ProviderCapabilities, ProviderName } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { STUB_CREDS, TENANT, pixInput } from './fixtures';

/**
 * A NEW charge never calls a provider outside its cycle's mark, whatever moves
 * between the mark and the walk (FUT-9789). `a` heads the chain and is down, so
 * the walk always goes on to `b`, which would take the charge.
 */

type Method = 'PIX' | 'CARD';
type Wrap = (real: PaymentsGateway) => Partial<PaymentsGateway>;

const AT = new Date('2026-12-31T12:00:00Z');
const CAPS: ProviderCapabilities = {
  methods: ['PIX', 'CARD'], savedCards: true, refunds: false, partialRefunds: false, splits: false, webhooks: true, tokenization: 'PUBLIC_KEY',
};
/** `b` takes a card another provider saved, so a card charge may fail over to it. */
const OPEN = { tokenization: 'NONE' } as const;

interface State {
  /** The very array the host's `providerChain` answers. */
  chain: ProviderName[];
  registered: Set<ProviderName>;
  caps: Record<ProviderName, ProviderCapabilities>;
}

function world(start: { wholeChain?: false; registered?: ProviderName[]; chain?: ProviderName[]; b?: Partial<ProviderCapabilities>; a?: Partial<ProviderCapabilities> } = {}) {
  const state: State = {
    chain: start.chain ?? ['a', 'b'],
    registered: new Set(start.registered ?? ['a', 'b']),
    caps: { a: { ...CAPS, ...start.a }, b: { ...CAPS, ...OPEN, ...start.b } },
  };
  const called: ProviderName[] = [];
  const reports: unknown[] = [];
  const adapterOf = (name: ProviderName) => ({
    name, displayName: name, credentialSchema: [],
    get capabilities() { return state.caps[name]; },
    verifyCredentials: async () => ({ ok: true }),
    async createCharge(input: ChargeInput): Promise<ChargeSnapshot> {
      called.push(name);
      if (name === 'a') throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }) });
      return { provider: name, providerChargeId: `${name}_1`, status: 'PENDING', amount: input.amount, method: input.method };
    },
    getCharge: async () => { throw new Error('nobody reads a charge here'); },
    webhook: { verify: async () => false, parse: async () => [] },
  }) as unknown as PaymentProviderAdapter;
  const providers = {
    names: ['a', 'b'], has: (name: string) => state.registered.has(name), get: adapterOf,
    urlSlugOf: (name: string) => name, providerForUrlSlug: (slug: string) => slug,
  } as unknown as ProviderRegistry;
  const credentials = createMemoryCredentialStore();
  for (const name of ['a', 'b']) credentials.set(TENANT, name, STUB_CREDS);
  credentials.providerChain = start.wholeChain === false ? undefined as never : async () => state.chain;
  const attempts = createMemoryAttemptLedger();
  const gateway = createPaymentsGateway({
    providers, credentials, attempts, charges: createMemoryChargeStore(), webhooks: createMemoryWebhookInbox(),
    onProviderFailure: (report) => { reports.push([report.provider, report.outcome, report.severity]); },
  });
  const rows = () => attempts.all().map((row) => [row.provider, row.outcome, row.error]);
  return { state, called, reports, attempts, credentials, gateway, rows };
}

/** One cycle collected through `w`, `change` happening while its first mark is written. */
function collecting(w: ReturnType<typeof world>, { method, currency = 'BRL', change, wrap, marks = true }:
  { method: Method; currency?: string; change?: (state: State) => void; wrap?: Wrap; marks?: boolean }) {
  const marked: ProviderName[][] = [];
  const calls: CycleCollectionDeps['cycles']['calls'] = {
    async mark(_id, providers) {
      marked.push([...providers]);
      if (marked.length === 1) change?.(w.state);
      return { providers, firstCallAt: AT, lastCallAt: AT };
    },
    clear: async () => undefined,
  };
  const collector = createCycleCollector({
    gateway: { ...w.gateway, ...wrap?.(w.gateway) }, credentials: w.credentials, merchant: TENANT, enabled: async () => true,
    instruments: async (_group, provider) => ({ instrument: { provider, providerInstrumentId: 'pm_1' }, hasAny: true }),
    cycles: {
      read: async (id) => ({ cycle: { ...pixInput(id), amount: { amountCents: 9900, currency }, id, groupId: 'sub-1' }, providerChargeId: null }),
      recordRaised: async () => undefined,
      ...(marks ? { calls } : {}),
    },
  });
  const charge = () => (method === 'PIX' ? collector.collectByPush('cycle-1') : collector.collectByCard('cycle-1'))
    .then((done) => done.skipped ?? done.snapshot?.provider, (error: Error) => error.name);
  return { marked, charge };
}

const DOWN = ['a', 'FAILED_OVER', expect.stringContaining('ECONNREFUSED')];
const LEFT_OUT = ['b', 'SKIPPED', 'provider b skipped: not one of the providers this charge may call'];

describe('a provider that becomes able while the mark is written', () => {
  const CHANGES: [string, Method, Parameters<typeof world>[0], (state: State) => void, string?][] = [
    ['gets its adapter registered', 'PIX', { registered: ['a'] }, (state) => state.registered.add('b')],
    ['gets its adapter registered', 'CARD', { registered: ['a'] }, (state) => state.registered.add('b')],
    ['gains the method', 'PIX', { b: { methods: ['BOLETO'] } }, (state) => { state.caps.b = { ...CAPS, ...OPEN }; }],
    ['gains the method', 'CARD', { b: { methods: ['BOLETO'] } }, (state) => { state.caps.b = { ...CAPS, ...OPEN }; }],
    ['gains the currency', 'CARD', { a: { currencies: ['USD'] } }, (state) => { state.caps.b = { ...CAPS, ...OPEN, currencies: ['USD'] }; }, 'USD'],
    ['opens its tokenization', 'CARD', { b: { tokenization: 'PUBLIC_KEY' } }, (state) => { state.caps.b = { ...CAPS, ...OPEN }; }],
  ];

  it.each(CHANGES)('%s: by %s it is skipped and told, and only the next charge, which marks it, calls it', async (_what, method, start, change, currency) => {
    const w = world(start);
    const { charge, marked } = collecting(w, { method, change, currency });
    expect(await charge()).toBe('NoProviderSucceededError');
    expect(marked).toEqual([['a']]);
    expect(w.called).toEqual(['a']);
    expect(w.rows()).toEqual([DOWN, LEFT_OUT]);
    expect(w.reports).toEqual([['a', 'FAILED_OVER', 'error'], ['b', 'SKIPPED', 'warning']]);

    expect(await charge()).toBe('b');
    expect(marked[1]).toContain('b');
    expect(w.called).toEqual(['a', 'b']);
  });

  it.each(CHANGES)('%s: by %s a charge with no mark calls it, as before', async (_what, method, start, becomeAble, currency) => {
    const w = world(start);
    becomeAble(w.state);
    expect(await collecting(w, { method, currency, marks: false }).charge()).toBe('b');
    expect(w.called).toEqual(['a', 'b']);
  });
});

describe('a chain that is not what the mark was picked from', () => {
  it.each(['PIX', 'CARD'] as const)('by %s, the host changes the very array it answered: the charge keeps what it read', async (method) => {
    const w = world({ chain: ['a'] });
    const { charge, marked } = collecting(w, { method, change: ({ chain }) => chain.unshift('b') });
    expect(await charge()).toBe('NoProviderSucceededError');
    expect(marked).toEqual([['a']]);
    expect(w.called).toEqual(['a']);
    expect(w.rows()).toEqual([DOWN]);
  });

  it.each(['PIX', 'CARD'] as const)('by %s, a wrapper answers fewer providers than the chain: the others are not called', async (method) => {
    const w = world();
    const wrap: Wrap = (real) => ({ providersFor: async (...asked) => (await real.providersFor!(...asked)).filter((name) => name !== 'b') });
    const { charge, marked } = collecting(w, { method, wrap });
    expect(await charge()).toBe('NoProviderSucceededError');
    expect(marked).toEqual([['a']]);
    expect(w.called).toEqual(['a']);
    expect(w.rows()).toEqual([DOWN, LEFT_OUT]);
  });

  it.each(['PIX', 'CARD'] as const)('by %s, a wrapper drops the chain of the question and reads a newer one: the mark still bounds the charge', async (method) => {
    const w = world();
    const wrap: Wrap = (real) => ({
      providersFor: async (merchant, { method: by, currency, cardOwner }) => {
        w.state.chain = ['a'];
        return real.providersFor!(merchant, { method: by, currency, ...(cardOwner ? { cardOwner } : {}) });
      },
    });
    const { charge, marked } = collecting(w, { method, wrap });
    expect(await charge()).toBe('NoProviderSucceededError');
    expect(marked).toEqual([['a']]);
    expect(w.called).toEqual(['a']);
    expect(w.rows()).toEqual([DOWN, LEFT_OUT]);
  });

  it('holds the mark too when a wrapper answers its own live list of providers', async () => {
    const live: ProviderName[] = ['a'];
    const own = world();
    const { charge, marked } = collecting(own, { method: 'PIX', wrap: () => ({ providersFor: async () => live }), change: () => live.push('b') });
    expect(await charge()).toBe('NoProviderSucceededError');
    expect(marked).toEqual([['a']]);
    expect(own.called).toEqual(['a']);
  });

  it('holds for a host whose credentials give no whole chain', async () => {
    const live: ProviderName[] = ['a'];
    const own = world({ wholeChain: false });
    const { charge } = collecting(own, { method: 'PIX', wrap: () => ({ providersFor: async () => live }), change: () => live.push('b') });
    expect(await charge()).toBe('NoProviderSucceededError');
    expect(own.called).toEqual(['a']);
    expect(own.rows()).toEqual([DOWN]);
  });
});

describe('`only` beside the other options of a charge', () => {
  const charge = (w: ReturnType<typeof world>, options: ChargeOptions, key = 'order-1') => w.gateway.charge(TENANT, pixInput(key), options);
  const REFUSED = { name: 'NoProviderSucceededError' };

  it.each([[[]], [['elsewhere']]])('refuses the charge when it names nobody of the chain: %j', async (only) => {
    const w = world();
    const nobodyAsked = [{ provider: 'a', kind: 'SKIP' }, { provider: 'b', kind: 'SKIP' }];
    await expect(charge(w, { only })).rejects.toMatchObject({ ...REFUSED, failures: nobodyAsked });
    expect(w.called).toEqual([]);
    expect(w.rows().map(([provider, outcome]) => [provider, outcome])).toEqual([['a', 'SKIPPED'], ['b', 'SKIPPED']]);
  });

  it('wins over a pinned provider it does not name, and lets one it names through', async () => {
    const own = world();
    await expect(charge(own, { provider: 'b', only: ['a'] })).rejects.toMatchObject(REFUSED);
    expect(own.called).toEqual([]);
    await charge(own, { provider: 'b', only: ['b'] });
    expect(own.called).toEqual(['b']);
  });

  it('leaves a member the walk skips by itself its own reason', async () => {
    const own = world({ registered: ['a'] });
    await expect(charge(own, { only: ['a'] })).rejects.toMatchObject(REFUSED);
    expect(own.rows()).toEqual([DOWN, ['b', 'SKIPPED', 'provider b is not registered']]);
  });

  it('still reads back the charge an earlier attempt made under the same key', async () => {
    const own = world({ b: { confirmation: 'MANUAL' } });
    await own.attempts.record({
      merchant: TENANT, idempotencyKey: 'order-1', reference: 'order-1', provider: 'b', attemptNo: 1, outcome: 'SUCCEEDED', providerChargeId: 'b_1',
    });
    const again = own.gateway.charge(TENANT, { ...pixInput(), idempotencyKey: 'order-1' }, { only: ['a'] });
    expect(await again).toMatchObject({ provider: 'b', providerChargeId: 'b_1' });
    expect(own.rows()).toEqual([['b', 'SUCCEEDED', undefined]]);
  });
});
