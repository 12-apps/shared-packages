import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPaymentsGateway } from '../core/gateway';
import type { ChargeAttemptRecord } from '../core/ports';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeLookup } from '../core/settlement-hints';
import type { ChargeSnapshot, ChargeStatus, ProviderCapabilities } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';
import { stripeProvider } from '../providers/stripe';
import { STUB_CREDS, TENANT } from './fixtures';
import { around, aroundNow, at, CREDS, KEY, T0, T0_SECONDS } from './lost-charge-world';
import { fakeStripe } from './stripe-http-fake';

/**
 * ASKING ABOUT CALLS THE HOST MARKED (FUT-9789). The process died while the
 * provider was working, so no attempt is recorded; the host knows who it was
 * about to call, and when. Nothing here may ever charge.
 */

const minute = (minutes: number) => new Date(T0 + minutes * 60_000);
const calls = (providers: string[], first = 0, last = first) => ({ providers, firstCallAt: minute(first), lastCallAt: minute(last) });

const snapshot = (provider: string, status: ChargeStatus, id = `${provider}_1`): ChargeSnapshot =>
  ({ provider, providerChargeId: id, status, amount: { amountCents: 9900, currency: 'BRL' }, method: 'PIX' });

type Find = 'NONE' | (() => Promise<ChargeSnapshot | null>);

function world(finds: Record<string, Find> = { a: async () => null }, capabilities: Partial<ProviderCapabilities> = {}) {
  const stripe = fakeStripe();
  stripe.recover();
  const charged: string[] = [];
  const lookups: Array<{ provider: string; lookup: ChargeLookup | undefined }> = [];
  const credentials = createMemoryCredentialStore();
  const charges = createMemoryChargeStore();
  const ledger = createMemoryAttemptLedger();
  const providers: Record<string, PaymentProviderAdapter> = { stripe: stripeProvider(PT_BR_STRIPE_COPY) };
  const reads = new Map<string, ChargeSnapshot>();
  for (const [name, find] of Object.entries(finds)) {
    providers[name] = {
      name, displayName: name, credentialSchema: [],
      capabilities: { methods: ['PIX'], savedCards: false, refunds: false, partialRefunds: false, splits: false, webhooks: true, tokenization: 'NONE', ...capabilities },
      verifyCredentials: async () => ({ ok: true }),
      async createCharge() { charged.push(name); return snapshot(name, 'PENDING'); },
      async getCharge(id) {
        const read = reads.get(id);
        if (!read) throw new Error('not answering');
        return read;
      },
      webhook: { verify: async () => true, parse: async () => [] },
      clientConfig: () => ({ provider: name, tokenization: 'NONE' }),
      ...(find === 'NONE' ? {} : { async findChargeByReference(_reference, _creds, lookup) { lookups.push({ provider: name, lookup }); return find(); } }),
    };
    credentials.set(TENANT, name, STUB_CREDS);
  }
  const connectStripe = () => credentials.set(TENANT, 'stripe', CREDS);
  const gateway = createPaymentsGateway({ providers: defineProviders(providers), credentials, charges, webhooks: createMemoryWebhookInbox(), attempts: ledger });
  return {
    gateway, stripe, connectStripe, charged, lookups, charges, ledger, reads, credentials,
    ask: (marked?: ReturnType<typeof calls>) => gateway.resolveAttempt!(TENANT, { idempotencyKey: KEY, reference: KEY, ...(marked ? { calls: marked } : {}) }),
    left: (outcome: ChargeAttemptRecord['outcome'], more: Partial<ChargeAttemptRecord> = {}) =>
      ledger.record({ merchant: TENANT, idempotencyKey: KEY, reference: KEY, provider: 'a', attemptNo: ledger.all().length + 1, outcome, ...more }),
    store: (stored: ChargeSnapshot) => charges.create({ merchant: TENANT, reference: KEY, idempotencyKey: KEY, snapshot: stored }),
  };
}

const PROVEN = { failureBucket: 'DEFINITELY_NOT_CHARGED' } as const;
const STOPPED = { failureBucket: 'AMBIGUOUS', probeResult: 'PROBE_FAILED' } as const;
const has = (provider: string, status: ChargeStatus = 'PAID', id?: string) => async () => snapshot(provider, status, id);
const nothing = async () => null;
const silent = async () => { throw new Error('down'); };

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at(0); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a marked call with no attempt recorded', () => {
  it('is answered by its provider: the charge, stored', async () => {
    const w = world({ a: has('a') });
    at(61);
    await expect(w.ask(calls(['a']))).resolves.toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'a_1', idempotencyKey: KEY } });
    expect(await w.charges.findByIdempotencyKey(TENANT, KEY)).toMatchObject({ providerChargeId: 'a_1' });
    expect(w.charged).toEqual([]);
  });

  it('is answered by its provider: no charge, and the key can still be charged at that provider', async () => {
    const w = world();
    at(61);
    await expect(w.ask(calls(['a']))).resolves.toEqual({ answer: 'NO_CHARGE' });
    // A recorded proof would read as "tried", and the walk would pass this provider by for good.
    expect(w.ledger.all()).toEqual([]);
    await expect(w.gateway.charge(TENANT, { reference: KEY, idempotencyKey: KEY, method: 'PIX', amount: { amountCents: 9900, currency: 'BRL' }, customer: { name: 'C', email: 'c@example.com' } }))
      .resolves.toMatchObject({ providerChargeId: 'a_1' });
  });

  it('gives the lookup the first call, the last call and now', async () => {
    const w = world();
    at(90);
    await w.ask(calls(['a'], 0, 25));
    expect(w.lookups).toEqual([{ provider: 'a', lookup: {
      attemptedFrom: minute(0), attemptedUntil: minute(25), alsoAround: { at: minute(90), required: true }, askedAt: minute(90), aroundNow: 'ALSO',
    } }]);
  });

  it('asks every marked provider, the second of a Pix too', async () => {
    const w = world({ a: nothing, b: has('b', 'PENDING') });
    await w.left('FAILED_OVER', PROVEN);
    at(61);
    await expect(w.ask(calls(['a', 'b']))).resolves.toMatchObject({ answer: 'CHARGE', charge: { provider: 'b' } });
    expect(w.lookups.map((one) => one.provider)).toEqual(['a', 'b']);
  });

  it.each<[string, Find, string]>([['does not answer', silent, 'LOOKUP_FAILED'], ['has no lookup', 'NONE', 'LOOKUP_UNSUPPORTED']])(
    'is unknown when one provider %s, whatever the other says', async (_name, find, reason) => {
      const oneMute = world({ a: nothing, b: find });
      at(61);
      await expect(oneMute.ask(calls(['a', 'b']))).resolves.toMatchObject({ answer: 'CANNOT_SAY', reason, provider: 'b' });
      expect(oneMute.charged).toEqual([]);
    });

  it('is unknown at a provider that is gone, disconnected, or confirmed by hand', async () => {
    const w = world();
    await expect(w.ask(calls(['nobody']))).resolves.toMatchObject({ reason: 'PROVIDER_UNREGISTERED' });
    await expect(w.ask(calls(['stripe']))).resolves.toMatchObject({ reason: 'PROVIDER_NOT_CONNECTED' });
    await expect(world(undefined, { confirmation: 'MANUAL' }).ask(calls(['a']))).resolves.toMatchObject({ reason: 'CONFIRMED_BY_HAND' });
  });

  it('is unknown when the mark names nobody', async () => {
    await expect(world().ask(calls([]))).resolves.toMatchObject({ answer: 'CANNOT_SAY', reason: 'ATTEMPT_UNPROVEN' });
  });

  it('is more than one charge when two providers hold one', async () => {
    const w = world({ a: has('a'), b: has('b', 'PENDING') });
    await expect(w.ask(calls(['a', 'b']))).resolves.toMatchObject({ answer: 'CANNOT_SAY', reason: 'MORE_THAN_ONE_CHARGE', message: expect.stringMatching(/a_1.*b_1/) });
    expect(w.ledger.all()).toEqual([]);
  });
});

describe('a marked call beside recorded attempts', () => {
  it('is asked about though a later attempt is proven to have charged nothing', async () => {
    const w = world({ a: has('a') });
    await w.left('FAILED_OVER', PROVEN);
    await expect(w.ask(calls(['a'], 0, 30))).resolves.toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'a_1' } });
  });

  it('is asked about once, with its stop, from the earliest of them to the latest', async () => {
    const w = world();
    at(40);
    await w.left('STOPPED', STOPPED);
    at(90);
    await expect(w.ask(calls(['a'], 0, 25))).resolves.toEqual({ answer: 'NO_CHARGE' });
    expect(w.lookups).toHaveLength(1);
    expect(w.lookups[0]!.lookup).toMatchObject({ attemptedFrom: minute(0), attemptedUntil: minute(40) });
    // The stop is answered, as it always was.
    expect(w.ledger.all().map((row) => row.probeResult)).toEqual(['PROBE_FAILED', 'NOT_CHARGED']);
  });

  it('does not speak for an open stop at a provider the mark does not name', async () => {
    const elsewhere = world({ a: nothing, b: has('b') });
    await elsewhere.left('STOPPED', { ...STOPPED, provider: 'b' });
    await expect(elsewhere.ask(calls(['a']))).resolves.toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'b_1' } });
  });

  it('does not join a stop made with another reference, which is never asked about', async () => {
    const other = world();
    await other.left('STOPPED', { ...STOPPED, reference: 'another' });
    await expect(other.ask(calls(['a']))).resolves.toMatchObject({ answer: 'CANNOT_SAY', reason: 'REFERENCE_MISMATCH' });
    expect(other.ledger.all()).toHaveLength(1);
  });

  it('is asked about beside a charge that was created and never stored', async () => {
    const w = world({ a: nothing, b: has('b') });
    w.reads.set('a_9', snapshot('a', 'PENDING', 'a_9'));
    await w.left('SUCCEEDED', { providerChargeId: 'a_9' });
    await expect(w.ask(calls(['a', 'b']))).resolves.toMatchObject({ reason: 'MORE_THAN_ONE_CHARGE', message: expect.stringMatching(/b_1 on b, a_9 on a/) });
  });

  it('adopts the created charge when it is the only one, and counts it once when the lookup finds it too', async () => {
    const w = world({ a: has('a', 'PENDING', 'a_9'), b: nothing });
    w.reads.set('a_9', snapshot('a', 'PENDING', 'a_9'));
    await w.left('SUCCEEDED', { providerChargeId: 'a_9' });
    await expect(w.ask(calls(['a', 'b']))).resolves.toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'a_9' } });
    expect(w.ledger.all()).toHaveLength(1);
  });
});

describe('a marked call beside a stored charge', () => {
  it.each(['PAID', 'PENDING', 'EXPIRED'] as const)('is not asked about when the stored one is %s', async (status) => {
    const stored = world({ a: has('a', 'PAID', 'a_2') });
    await stored.store(snapshot('a', status));
    await expect(stored.ask(calls(['a']))).resolves.toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'a_1' } });
    expect(stored.lookups).toEqual([]);
  });

  it('is asked about when the stored one was declined: another charge is for a person', async () => {
    const w = world({ a: has('a', 'PAID', 'a_2') });
    await w.store(snapshot('a', 'DECLINED'));
    await expect(w.ask(calls(['a']))).resolves.toMatchObject({
      answer: 'CANNOT_SAY', reason: 'MORE_THAN_ONE_CHARGE', provider: 'a', message: expect.stringMatching(/a_2/),
    });
  });

  it('is the decline once every marked provider shows nothing else', async () => {
    for (const find of [nothing, has('a', 'DECLINED')]) {
      const w = world({ a: find });
      await w.store(snapshot('a', 'DECLINED'));
      await w.left('DECLINED', { providerChargeId: 'a_1' });
      await expect(w.ask(calls(['a']))).resolves.toMatchObject({ answer: 'CHARGE', charge: { snapshot: { status: 'DECLINED' } } });
      expect(w.ledger.all()).toHaveLength(1);
    }
  });

  it('is unknown beside a stored decline when the provider does not answer, or says that one was paid', async () => {
    const down = world({ a: silent });
    await down.store(snapshot('a', 'DECLINED'));
    await expect(down.ask(calls(['a']))).resolves.toMatchObject({ reason: 'LOOKUP_FAILED' });
    const paid = world({ a: has('a') });
    await paid.store(snapshot('a', 'DECLINED'));
    await expect(paid.ask(calls(['a']))).resolves.toMatchObject({ reason: 'ATTEMPT_UNPROVEN', message: expect.stringMatching(/a_1.*PAID/) });
  });

  it('does not read the stored decline again by its id', async () => {
    const kept = world();
    await kept.store(snapshot('a', 'DECLINED'));
    await kept.left('SUCCEEDED', { providerChargeId: 'a_1' });
    await expect(kept.ask(calls(['a']))).resolves.toMatchObject({ answer: 'CHARGE', charge: { snapshot: { status: 'DECLINED' } } });
  });

  it('sees a charge that lost its place in the store to the decline', async () => {
    const w = world({ a: nothing, b: nothing });
    await w.store(snapshot('a', 'DECLINED'));
    w.reads.set('b_7', snapshot('b', 'PAID', 'b_7'));
    await w.left('SUCCEEDED', { provider: 'b', providerChargeId: 'b_7' });
    await expect(w.ask(calls(['a', 'b']))).resolves.toMatchObject({ reason: 'MORE_THAN_ONE_CHARGE', message: expect.stringMatching(/b_7/) });
  });
});

describe('the two times at Stripe, whose lookup is by date', () => {
  const stripeWorld = () => { const made = world({}); made.connectStripe(); return made; };
  const chargeAt = (w: ReturnType<typeof world>, minutes: number) => w.stripe.add(KEY, T0_SECONDS + minutes * 60, KEY);

  it.each([-14, 0, 12, 25, 39, 76, 90, 91])('finds a charge made at minute %i', async (minutes) => {
    const late = stripeWorld();
    chargeAt(late, minutes);
    at(90);
    await expect(late.ask(calls(['stripe'], 0, 25))).resolves.toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'pi_1' } });
  });

  it('reads around now and from the first call to the last', async () => {
    const w = stripeWorld();
    at(90);
    await expect(w.ask(calls(['stripe'], 0, 25))).resolves.toEqual({ answer: 'NO_CHARGE' });
    expect(w.stripe.windows).toEqual([aroundNow(90), { gte: around(0).gte, lte: around(25).lte }]);
  });

  it.each([['around the calls', 10], ['around now', 88]])('never says "no charge" when it could not read all %s', async (_name, minutes) => {
    const unread = stripeWorld();
    for (let n = 0; n < 1001; n += 1) unread.stripe.add(`other-${n}`, T0_SECONDS + minutes * 60, `other-${n}`);
    at(90);
    await expect(unread.ask(calls(['stripe'], 0, 25))).resolves.toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
  });

  it('never says "no charge" for a mark whose times cannot be read', async () => {
    const w = stripeWorld();
    at(90);
    await expect(w.ask({ providers: ['stripe'], firstCallAt: new Date(Number.NaN), lastCallAt: minute(0) })).resolves.toMatchObject({ answer: 'CANNOT_SAY' });
  });

  it('KNOWN LIMIT: a charge stamped over 15 minutes after the last call and over 15 before now is not seen', async () => {
    // Decided, not an accident (FUT-9789). The lookup gets the mark's two times
    // and no more. It takes a provider call that hangs for over 15 minutes: a
    // host that cuts its calls sooner never meets it. Widening the span is a
    // choice: it reads more of a busy account, which then answers "cannot say".
    const w = stripeWorld();
    chargeAt(w, 50);
    at(90);
    await expect(w.ask(calls(['stripe'], 0, 25))).resolves.toEqual({ answer: 'NO_CHARGE' });
  });
});

describe('an ask with no mark', () => {
  it('answers as before: nothing recorded is no attempt, and a stored decline is the charge', async () => {
    const w = world({ a: has('a', 'PAID', 'a_2') });
    await expect(w.ask()).resolves.toEqual({ answer: 'NO_ATTEMPT' });
    await w.store(snapshot('a', 'DECLINED'));
    await expect(w.ask()).resolves.toMatchObject({ answer: 'CHARGE', charge: { snapshot: { status: 'DECLINED' } } });
    expect(w.lookups).toEqual([]);
  });
});

describe('who a charge may call', () => {
  const question = (method: 'PIX' | 'CARD', cardOwner?: string) => ({ method, currency: 'BRL', ...(cardOwner ? { cardOwner } : {}) });

  it('is every provider of the chain that takes the method and the currency, in order', async () => {
    const w = world({ a: nothing, b: nothing });
    w.connectStripe();
    await expect(w.gateway.providersFor!(TENANT, question('PIX'))).resolves.toEqual(['a', 'b', 'stripe']);
    await expect(w.gateway.providersFor!(TENANT, { method: 'PIX', currency: 'USD' })).resolves.toEqual([]);
  });

  it('leaves out who does not charge the currency by card', async () => {
    const dollars = world({ a: nothing }, { methods: ['CARD'], currencies: ['BRL'] });
    dollars.connectStripe();
    await expect(dollars.gateway.providersFor!(TENANT, { method: 'CARD', currency: 'USD' })).resolves.toEqual(['stripe']);
  });

  it('is the owner of a saved card, and whoever needs no card from us', async () => {
    const needs = world({ a: nothing, b: nothing }, { methods: ['CARD'], tokenization: 'SDK' });
    await expect(needs.gateway.providersFor!(TENANT, question('CARD', 'b'))).resolves.toEqual(['b']);
    const page = world({ a: nothing, b: nothing }, { methods: ['CARD'], tokenization: 'REDIRECT' });
    await expect(page.gateway.providersFor!(TENANT, question('CARD', 'b'))).resolves.toEqual(['a', 'b']);
  });
});
