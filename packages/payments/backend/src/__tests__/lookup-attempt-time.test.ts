import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AmbiguousChargeError } from '../core/errors';
import { createPaymentsGateway } from '../core/gateway';
import type { AttemptLedger, ChargeAttemptRecord } from '../core/ports';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeInput, MerchantRef } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';
import { stripeProvider } from '../providers/stripe';
import { fakeStripe } from './stripe-http-fake';

/**
 * A lookup of a lost charge is told WHEN the charge was tried (FUT-9790).
 *
 * Stripe used to read the 15 minutes before NOW, whenever the question was
 * asked: an hour later "nothing in the window" was recorded as proof that
 * nothing was charged, and the buyer could be charged again. The gateway and
 * the Stripe adapter here are the real ones; only Stripe's HTTP is faked.
 */

const STORE: MerchantRef = { kind: 'TENANT', id: 'store-1' };
const KEY = 'order-1';
const ASK = { idempotencyKey: KEY, reference: KEY };
const CREDS = { environment: 'PRODUCTION' as const, fields: { secretKey: 'sk_live_x' } };
const T0 = new Date('2026-12-31T12:00:00Z').getTime();
const T0_SECONDS = T0 / 1000;
const at = (minutes: number) => vi.setSystemTime(T0 + minutes * 60_000);

const order: ChargeInput = {
  reference: KEY,
  idempotencyKey: KEY,
  method: 'CARD',
  amount: { amountCents: 9900, currency: 'BRL' },
  customer: { name: 'Cliente', email: 'c@example.com' },
  card: { token: 'pm_1', tokenProvider: 'stripe' },
};

/** The store's second provider, a hosted page: any order given to it is charged. */
function secondProvider(charged: string[]): PaymentProviderAdapter {
  return {
    name: 'pagbank',
    displayName: 'pagbank',
    capabilities: {
      methods: ['CARD'], savedCards: false, refunds: false, partialRefunds: false,
      splits: false, webhooks: true, tokenization: 'REDIRECT',
    },
    credentialSchema: [],
    verifyCredentials: async () => ({ ok: true }),
    async createCharge(input) {
      charged.push(input.reference);
      return { provider: 'pagbank', providerChargeId: 'pb_1', status: 'PENDING', amount: input.amount, method: input.method };
    },
    getCharge: async () => { throw new Error('not used'); },
    webhook: { verify: async () => true, parse: async () => [] },
    clientConfig: () => ({ provider: 'pagbank', tokenization: 'REDIRECT' }),
  };
}

function world(chain: 'STRIPE' | 'STRIPE_THEN_PAGE' = 'STRIPE_THEN_PAGE', over: Partial<AttemptLedger> = {}) {
  const stripe = fakeStripe();
  const atSecond: string[] = [];
  const credentials = createMemoryCredentialStore();
  credentials.set(STORE, 'stripe', CREDS);
  if (chain === 'STRIPE_THEN_PAGE') credentials.set(STORE, 'pagbank', CREDS);
  const ledger = createMemoryAttemptLedger();
  const gateway = createPaymentsGateway({
    providers: defineProviders({ stripe: stripeProvider(PT_BR_STRIPE_COPY), pagbank: secondProvider(atSecond) }),
    credentials,
    charges: createMemoryChargeStore(),
    webhooks: createMemoryWebhookInbox(),
    attempts: { ...ledger, ...over },
  });
  return {
    gateway, ledger, stripe, atSecond,
    ask: () => gateway.resolveAttempt!(STORE, ASK),
    charge: () => gateway.charge(STORE, order),
    provenAbsent: () => ledger.all().filter((row) => row.probeResult === 'NOT_CHARGED'),
  };
}

/** Stripe took the money, the answer was lost, and the lookup right after it was down too. */
async function lostCharge(w = world()) {
  await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
  expect(w.ledger.all().map((row) => row.outcome)).toEqual(['STOPPED']);
  expect(w.stripe.intents).toHaveLength(1);
  w.stripe.recover();
  return w;
}

/** The same stop, and no charge at Stripe: the request never took the money. */
async function lostWithNoCharge(w = world()) {
  await lostCharge(w);
  w.stripe.intents.length = 0;
  return w;
}

const stoppedRow = (over: Partial<ChargeAttemptRecord> = {}): ChargeAttemptRecord => ({
  merchant: STORE, idempotencyKey: KEY, reference: KEY, provider: 'stripe',
  attemptNo: 2, outcome: 'STOPPED', failureBucket: 'AMBIGUOUS', probeResult: 'PROBE_FAILED', ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a lost Stripe charge, asked about later', () => {
  it.each([['20 minutes', 20], ['2 hours', 120], ['3 days', 4320]])('is found %s later', async (_when, minutes) => {
    const lost = await lostCharge();
    at(minutes);
    expect(await lost.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'pi_1' } });
    expect(lost.provenAbsent()).toEqual([]);
  });

  it('is found when Stripe made it 12 minutes before the stop was recorded', async () => {
    const w = world();
    w.stripe.state.answerTakesMinutes = 12;
    await lostCharge(w);
    at(120);
    expect(await w.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'pi_1' } });
  });

  it('is found at the first of two open stops, hours apart', async () => {
    const w = await lostCharge();
    at(180);
    await w.ledger.record(stoppedRow());
    at(200);
    expect(await w.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'pi_1' } });
    expect(w.stripe.windows).toEqual([{ gte: T0_SECONDS - 900, lte: T0_SECONDS + 180 * 60 + 900 }]);
  });

  it('a stop already answered does not widen the window of the one still open', async () => {
    const w = await lostWithNoCharge();
    at(30);
    expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
    at(180);
    await w.ledger.record(stoppedRow({ attemptNo: 3 }));
    at(200);
    expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
    expect(w.stripe.windows[1]).toEqual({ gte: T0_SECONDS + 180 * 60 - 900, lte: T0_SECONDS + 180 * 60 + 900 });
  });
});

describe('a lost Stripe charge, charged again with the same key', () => {
  it.each([['20 minutes', 20], ['60 minutes', 60], ['3 days', 4320]])(
    'is adopted %s later, and the second provider is not called',
    async (_when, minutes) => {
      const lost = await lostCharge();
      at(minutes);
      expect(await lost.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
      expect(lost.stripe.intents).toHaveLength(1);
      expect(lost.atSecond).toEqual([]);
      expect(lost.provenAbsent()).toEqual([]);
    },
  );

  it('the same charge sent twice has one effect', async () => {
    const w = await lostCharge();
    at(120);
    const first = await w.charge();
    const second = await w.charge();
    expect(second.id).toBe(first.id);
    expect(w.stripe.intents).toHaveLength(1);
    expect(w.atSecond).toEqual([]);
    expect(w.ledger.all().map((row) => row.outcome)).toEqual(['STOPPED', 'ADOPTED']);
  });

  it('looks from the first open stop to the last', async () => {
    const w = await lostCharge();
    at(180);
    await w.ledger.record(stoppedRow());
    at(200);
    expect(await w.charge()).toMatchObject({ providerChargeId: 'pi_1' });
    expect(w.atSecond).toEqual([]);
  });

  it('a stop already answered does not widen the window of the one still open', async () => {
    const w = await lostWithNoCharge();
    at(30);
    expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
    at(180);
    await w.ledger.record(stoppedRow({ attemptNo: 3 }));
    at(200);
    await w.charge();
    expect(w.stripe.windows[1]).toEqual({ gte: T0_SECONDS + 180 * 60 - 900, lte: T0_SECONDS + 180 * 60 + 900 });
  });

  it('with every stop answered, looks around them once more and goes on', async () => {
    const w = await lostWithNoCharge();
    at(30);
    expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
    at(40);
    expect(await w.charge()).toMatchObject({ provider: 'pagbank' });
    const around = { gte: T0_SECONDS - 900, lte: T0_SECONDS + 900 };
    expect(w.stripe.windows).toEqual([around, around]);
  });

  it('proven absent, goes on to the second provider', async () => {
    const w = await lostWithNoCharge();
    at(120);
    expect(await w.charge()).toMatchObject({ provider: 'pagbank' });
    expect(w.atSecond).toEqual([KEY]);
    expect(w.provenAbsent()).toHaveLength(1);
  });
});

describe('a time nobody knows', () => {
  /** A host's own ledger that returns no time, for the rows `untimed` picks. */
  function timelessWorld(untimed: (row: ChargeAttemptRecord) => boolean = () => true) {
    const ledger = createMemoryAttemptLedger();
    const made = world('STRIPE_THEN_PAGE', {
      record: async (attempt) => ledger.record(attempt),
      listByIdempotencyKey: async (merchant, key) => {
        const rows = await ledger.listByIdempotencyKey(merchant, key);
        return rows.map(({ createdAt, ...row }) => (untimed(row) ? row : { ...row, createdAt }));
      },
    });
    return { ...made, ledger, provenAbsent: () => ledger.all().filter((row) => row.probeResult === 'NOT_CHARGED') };
  }

  it('is not proof: the ask cannot say, and Stripe is not read', async () => {
    const w = await lostCharge(timelessWorld());
    at(120);
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED', provider: 'stripe' });
    expect(w.provenAbsent()).toEqual([]);
    expect(w.stripe.windows).toEqual([]);
  });

  it('is not proof: the next charge stops, and nobody is charged', async () => {
    const w = await lostCharge(timelessWorld());
    at(120);
    await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
    expect(w.provenAbsent()).toEqual([]);
    expect([w.stripe.intents.length, w.atSecond.length]).toEqual([1, 0]);
  });

  it('of one stop out of two makes the whole window unknown', async () => {
    const w = await lostCharge(timelessWorld((row) => row.attemptNo === 1));
    at(180);
    await w.ledger.record(stoppedRow());
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
    expect(w.provenAbsent()).toEqual([]);
  });
});

describe('what stays as it was', () => {
  it('no charge, and the window read whole, is NO_CHARGE', async () => {
    const w = await lostWithNoCharge();
    at(10);
    expect(await w.ask()).toEqual({ answer: 'NO_CHARGE' });
    expect(w.provenAbsent()).toHaveLength(1);
  });

  it('a page budget spent before the end is not proof', async () => {
    const w = await lostWithNoCharge();
    for (let n = 0; n < 501; n += 1) w.stripe.add(`other-${n}`, T0_SECONDS, `other-${n}`);
    at(10);
    expect(await w.ask()).toMatchObject({ answer: 'CANNOT_SAY', reason: 'LOOKUP_FAILED' });
    expect(w.provenAbsent()).toEqual([]);
  });

  it('a charge on the last page the budget allows is found', async () => {
    const w = await lostCharge();
    for (let n = 0; n < 499; n += 1) w.stripe.add(`other-${n}`, T0_SECONDS + 1, `other-${n}`);
    at(10);
    expect(await w.ask()).toMatchObject({ answer: 'CHARGE', charge: { providerChargeId: 'pi_1' } });
  });

  it('the lookup right after the failure settles the charge', async () => {
    const w = world();
    w.stripe.state.listDown = false;
    expect(await w.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
    expect(w.ledger.all().map((row) => row.outcome)).toEqual(['ADOPTED']);
    expect(w.atSecond).toEqual([]);
  });
});

describe('the lookup right after a failed create', () => {
  it('looks around the moment the create began, however long it hung', async () => {
    const w = world();
    w.stripe.state.listDown = false;
    w.stripe.state.answerTakesMinutes = 20;
    expect(await w.charge()).toMatchObject({ provider: 'stripe', providerChargeId: 'pi_1' });
    expect(w.stripe.windows).toEqual([{ gte: T0_SECONDS - 900, lte: T0_SECONDS + 900 }]);
    expect(w.atSecond).toEqual([]);
  });
});

describe('the Stripe lookup by reference', () => {
  const find = (lookup?: { attemptedFrom?: Date; attemptedUntil?: Date }) =>
    stripeProvider(PT_BR_STRIPE_COPY).findChargeByReference!(KEY, CREDS, lookup);
  const tried = { attemptedFrom: new Date(T0), attemptedUntil: new Date(T0) };

  function stripeUp() {
    const stripe = fakeStripe();
    stripe.recover();
    return stripe;
  }

  it('finds a charge Stripe made 2 minutes after the time it was given', async () => {
    stripeUp().add(KEY, T0_SECONDS + 120, KEY);
    at(120);
    await expect(find(tried)).resolves.toMatchObject({ providerChargeId: 'pi_1', status: 'PAID' });
  });

  it.each([['15 minutes before', -900], ['15 minutes after', 900]])('reads up to %s', async (_side, seconds) => {
    stripeUp().add(KEY, T0_SECONDS + seconds, KEY);
    at(120);
    await expect(find(tried)).resolves.toMatchObject({ providerChargeId: 'pi_1' });
  });

  it.each([
    ['no time', undefined],
    ['no end', { attemptedFrom: new Date(T0) }],
    ['no start', { attemptedUntil: new Date(T0) }],
    ['a time that is no date', { attemptedFrom: new Date('x'), attemptedUntil: new Date('x') }],
  ])('throws when given %s, and asks Stripe nothing', async (_what, lookup) => {
    const stripe = stripeUp();
    await expect(find(lookup)).rejects.toThrow(/when it was tried is not known/);
    expect(stripe.windows).toEqual([]);
  });

  it('does not take a page with nothing on it, and more to come, for the end', async () => {
    vi.stubGlobal('fetch', async () =>
      new Response(JSON.stringify({ data: [], has_more: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    await expect(find(tried)).rejects.toThrow(/undetermined, not absent/);
  });
});
