import { describe, expect, it } from 'vitest';

import { declineMayCascade } from '../core/charge-attempt';
import { ChargeDeclinedError, ProviderRequestError } from '../core/errors';
import { createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeInput, ChargeSnapshot, DeclineReason } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { STUB_CREDS, TENANT, pixInput } from './fixtures';

/**
 * A KNOWN refusal is shown, never cascaded (FUT-6189).
 *
 * A card with no limit, cascaded to the next provider, landed the buyer on a
 * hosted page of a second provider without ever reading "sem limite". Under
 * `TECHNICAL_AND_DECLINE`, only a decline nobody can explain may move on.
 */

const KNOWN: DeclineReason[] = [
  'INSUFFICIENT_FUNDS',
  'INVALID_CARD',
  'EXPIRED_CARD',
  'FRAUD_SUSPECTED',
  'CARD_DECLINED',
  // A wrong CVV once reached production as PROVIDER_ERROR (FUT-4401).
  'PROVIDER_ERROR',
];
const UNEXPLAINED: (DeclineReason | undefined)[] = [undefined, 'UNKNOWN'];

type Answer = (input: ChargeInput) => Promise<ChargeSnapshot>;

function provider(
  name: string,
  answer?: Answer,
  probe?: (reference: string) => Promise<ChargeSnapshot | null>,
): { adapter: PaymentProviderAdapter; calls: string[] } {
  const calls: string[] = [];
  const snapshot = (input: ChargeInput): ChargeSnapshot => ({
    provider: name,
    providerChargeId: `${name}_${input.reference}`,
    status: 'PENDING',
    amount: input.amount,
    method: input.method,
  });
  const adapter: PaymentProviderAdapter = {
    name,
    displayName: name,
    capabilities: {
      methods: ['PIX', 'CARD', 'BOLETO'],
      savedCards: false,
      refunds: false,
      partialRefunds: false,
      splits: false,
      webhooks: true,
      tokenization: 'PUBLIC_KEY',
    },
    credentialSchema: [],
    verifyCredentials: async () => ({ ok: true }),
    createCharge: async (input) => {
      calls.push(input.reference);
      return answer ? answer(input) : snapshot(input);
    },
    getCharge: async (id) => ({ ...snapshot(pixInput()), providerChargeId: id }),
    webhook: { verify: async () => true, parse: async () => [] },
    clientConfig: () => ({ provider: name, tokenization: 'PUBLIC_KEY' }),
  };
  if (probe) adapter.findChargeByReference = probe;
  return { adapter, calls };
}

function cascadingWorld(first: PaymentProviderAdapter, second: PaymentProviderAdapter) {
  const credentials = createMemoryCredentialStore();
  const charges = createMemoryChargeStore();
  const gateway = createPaymentsGateway({
    providers: defineProviders({ [first.name]: first, [second.name]: second }),
    credentials,
    charges,
    webhooks: createMemoryWebhookInbox(),
    attempts: createMemoryAttemptLedger(),
    failoverPolicy: 'TECHNICAL_AND_DECLINE',
  });
  credentials.set(TENANT, first.name, STUB_CREDS);
  credentials.set(TENANT, second.name, STUB_CREDS);
  return { gateway, charges };
}

const declinedSnapshot = (reason: DeclineReason | undefined): Answer => async (input) => ({
  provider: 'alpha',
  providerChargeId: `alpha_${input.reference}`,
  status: 'DECLINED',
  amount: input.amount,
  method: input.method,
  ...(reason === undefined ? {} : { declineReason: reason }),
});

describe('declineMayCascade', () => {
  it.each(KNOWN)('refuses to cascade a known %s', (reason) => {
    expect(declineMayCascade(reason)).toBe(false);
  });

  it.each(UNEXPLAINED)('lets an unexplained %s cascade', (reason) => {
    expect(declineMayCascade(reason)).toBe(true);
  });
});

describe('a known decline under TECHNICAL_AND_DECLINE', () => {
  it.each(KNOWN)('ends a %s returned as a snapshot, with its reason, on the first provider', async (reason) => {
    const first = provider('alpha', declinedSnapshot(reason));
    const second = provider('beta');
    const w = cascadingWorld(first.adapter, second.adapter);

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('alpha');
    expect(charge.snapshot.status).toBe('DECLINED');
    expect(charge.snapshot.declineReason).toBe(reason);
    expect(second.calls).toHaveLength(0);
    expect(w.charges.all()).toHaveLength(1);
  });

  it.each(KNOWN)('ends a %s thrown as ChargeDeclinedError, keeping its reason', async (reason) => {
    const first = provider('alpha', async () => {
      throw new ChargeDeclinedError('alpha', reason, `declined: ${reason}`);
    });
    const second = provider('beta');
    const w = cascadingWorld(first.adapter, second.adapter);

    await expect(w.gateway.charge(TENANT, pixInput())).rejects.toMatchObject({
      name: 'ChargeDeclinedError',
      reason,
    });
    expect(second.calls).toHaveLength(0);
  });
});

describe('an unexplained decline under TECHNICAL_AND_DECLINE', () => {
  it.each(UNEXPLAINED)('still moves a %s snapshot on to the next provider', async (reason) => {
    const first = provider('alpha', declinedSnapshot(reason));
    const second = provider('beta');
    const w = cascadingWorld(first.adapter, second.adapter);

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('beta');
    expect(second.calls).toHaveLength(1);
  });

  it.each(['UNKNOWN'] as const)('still moves a thrown %s on to the next provider', async (reason) => {
    const first = provider('alpha', async () => {
      throw new ChargeDeclinedError('alpha', reason, `declined: ${reason}`);
    });
    const second = provider('beta');
    const w = cascadingWorld(first.adapter, second.adapter);

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('beta');
  });
});

/** On the wire and lost: the walk must probe before it may move on. */
function headersTimeout(): Error {
  return Object.assign(new TypeError('fetch failed'), {
    cause: Object.assign(new Error('headers timeout'), { code: 'UND_ERR_HEADERS_TIMEOUT' }),
  });
}

describe('the other paths into a decline under TECHNICAL_AND_DECLINE', () => {
  const lostThenFound = (reason: DeclineReason | undefined) =>
    provider(
      'alpha',
      async () => {
        throw headersTimeout();
      },
      async (reference) => ({
        provider: 'alpha',
        providerChargeId: `alpha_${reference}`,
        status: 'DECLINED',
        amount: pixInput().amount,
        method: 'PIX',
        ...(reason === undefined ? {} : { declineReason: reason }),
      }),
    );

  it('ends a known decline the probe found, persisted on the first provider', async () => {
    const first = lostThenFound('INSUFFICIENT_FUNDS');
    const second = provider('beta');
    const w = cascadingWorld(first.adapter, second.adapter);

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('alpha');
    expect(charge.snapshot.declineReason).toBe('INSUFFICIENT_FUNDS');
    expect(w.charges.all()).toHaveLength(1);
    expect(second.calls).toHaveLength(0);
  });

  it('moves an unexplained decline the probe found on to the next provider', async () => {
    const first = lostThenFound(undefined);
    const second = provider('beta');
    const w = cascadingWorld(first.adapter, second.adapter);

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('beta');
  });

  it('moves a bare 402, which names no reason, on to the next provider', async () => {
    const first = provider('alpha', async () => {
      throw new ProviderRequestError('alpha', 'payment required', { httpStatus: 402 });
    });
    const second = provider('beta');
    const w = cascadingWorld(first.adapter, second.adapter);

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('beta');
  });
});
