import { expect, vi } from 'vitest';

import { AmbiguousChargeError } from '../core/errors';
import { type ChargeOptions, createPaymentsGateway } from '../core/gateway';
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
 * A store whose Stripe charge lost its answer (FUT-9790): the real gateway and
 * the real Stripe adapter over a faked HTTP, and a second provider that charges
 * any order given to it. The test's clock must have faked the date.
 */

const STORE: MerchantRef = { kind: 'TENANT', id: 'store-1' };
export const KEY = 'order-1';
const ASK = { idempotencyKey: KEY, reference: KEY };
export const CREDS = { environment: 'PRODUCTION' as const, fields: { secretKey: 'sk_live_x' } };
export const T0 = new Date('2026-12-31T12:00:00Z').getTime();
export const T0_SECONDS = T0 / 1000;
export const at = (minutes: number) => vi.setSystemTime(T0 + minutes * 60_000);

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

export function world(chain: 'STRIPE' | 'STRIPE_THEN_PAGE' = 'STRIPE_THEN_PAGE', over: Partial<AttemptLedger> = {}) {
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
    gateway, ledger, stripe, atSecond, credentials,
    ask: () => gateway.resolveAttempt!(STORE, ASK),
    charge: (options?: ChargeOptions<'stripe' | 'pagbank'>) => gateway.charge(STORE, order, options),
    provenAbsent: () => ledger.all().filter((row) => row.probeResult === 'NOT_CHARGED'),
  };
}

/** Stripe took the money, the answer was lost, and the lookup right after it was down too. */
export async function lostCharge(w = world()) {
  await expect(w.charge()).rejects.toBeInstanceOf(AmbiguousChargeError);
  expect(w.ledger.all().map((row) => row.outcome)).toEqual(['STOPPED']);
  expect(w.stripe.intents).toHaveLength(1);
  w.stripe.recover();
  return w;
}

/** The same stop, and no charge at Stripe: the request never took the money. */
export async function lostWithNoCharge(w = world()) {
  await lostCharge(w);
  w.stripe.intents.length = 0;
  return w;
}

export const stoppedRow = (over: Partial<ChargeAttemptRecord> = {}): ChargeAttemptRecord => ({
  merchant: STORE, idempotencyKey: KEY, reference: KEY, provider: 'stripe',
  attemptNo: 2, outcome: 'STOPPED', failureBucket: 'AMBIGUOUS', probeResult: 'PROBE_FAILED', ...over,
});

/** The window Stripe is asked for around a moment this many minutes after T0. */
export const around = (minutes: number) => ({
  gte: T0_SECONDS + minutes * 60 - 900,
  lte: T0_SECONDS + minutes * 60 + 900,
});

/** The window around now, when now is this many minutes after T0: it has no upper limit. */
export const aroundNow = (minutes: number) => ({ ...around(minutes), lte: Number.MAX_SAFE_INTEGER });

/** The window around a moment, read only up to where the one around now begins. */
export const aroundBeforeNow = (minutes: number, now: number) => ({
  ...around(minutes),
  lte: Math.min(around(minutes).lte, around(now).gte - 1),
});

type World = ReturnType<typeof world>;

/** This many charges of other buyers, from this minute on. */
export function othersFrom(w: Pick<World, 'stripe'>, minutes: number, count: number, secondsApart: number): void {
  for (let n = 0; n < count; n += 1) w.stripe.add(`other-${n}`, T0_SECONDS + minutes * 60 + n * secondsApart, `other-${n}`);
}

/** More charges of other buyers than one lookup reads, all in this minute. */
export const tooManyAt = (w: Pick<World, 'stripe'>, minutes: number) => othersFrom(w, minutes, 1001, 0);

/** This key's charge, made at Stripe in this minute, with no row here. */
export const chargedAt = (w: Pick<World, 'stripe'>, minutes: number) => w.stripe.add(KEY, T0_SECONDS + minutes * 60, 'the-charge');

/** From here on each read of the credentials moves the clock on by this much. */
export function credentialsTake({ credentials }: Pick<World, 'credentials'>, seconds: number): void {
  const read = credentials.getCredentials.bind(credentials);
  vi.spyOn(credentials, 'getCredentials').mockImplementation(async (...ofWhom) => {
    const found = await read(...ofWhom);
    vi.setSystemTime(vi.getMockedSystemTime()!.getTime() + seconds * 1000);
    return found;
  });
}
