import { describe, expect, it } from 'vitest';

import { chainInCurrency, chargesCurrency, currenciesOf, methodTakesCurrency } from '../core/currency';
import { UnsupportedOperationError } from '../core/errors';
import { createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeInput, MerchantRef, ProviderCapabilities } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { pagbankProvider } from '../providers/pagbank';
import { sharedSecretWebhook, stubCharge, stubPendingSnapshot, stubRefund } from '../providers/shared';
import { stripeProvider } from '../providers/stripe';
import { PT_BR_PAGBANK_COPY, PT_BR_STRIPE_COPY } from '../providers/pt-BR';

import { STUB_CREDS } from './fixtures';

/**
 * A CHARGE IN A SECOND CURRENCY (FUT-5898): a host selling plans in US dollars
 * next to reais. The amount's currency used to reach every adapter unchecked,
 * so a dollar charge could land on an acquirer that only settles reais, or a
 * Pix QR be asked for in dollars. Both are refused before anything is sent.
 */

const PLATFORM: MerchantRef = { kind: 'PLATFORM', id: 'platform' };

function adapter(name: string, currencies?: readonly string[]): PaymentProviderAdapter {
  return {
    name,
    displayName: name,
    capabilities: {
      methods: ['PIX', 'CARD'],
      savedCards: true,
      refunds: true,
      partialRefunds: true,
      splits: false,
      webhooks: true,
      tokenization: 'SDK',
      ...(currencies ? { currencies } : {}),
    },
    credentialSchema: [],
    async verifyCredentials() {
      return { ok: true };
    },
    async createCharge(input) {
      return stubCharge(name, input);
    },
    async getCharge(id) {
      return stubPendingSnapshot(name, id);
    },
    async refund(input) {
      return stubRefund(name, input);
    },
    webhook: sharedSecretWebhook(name),
    clientConfig: () => ({ provider: name, tokenization: 'SDK' }),
  };
}

/** Reais at the head of the chain, dollars second — the platform's own shape. */
function world(chain: readonly string[] = ['reais', 'dollars']) {
  const credentials = createMemoryCredentialStore();
  const gateway = createPaymentsGateway({
    providers: defineProviders({ reais: adapter('reais'), dollars: adapter('dollars', ['BRL', 'usd']) } as const),
    credentials,
    charges: createMemoryChargeStore(),
    webhooks: createMemoryWebhookInbox(),
    attempts: createMemoryAttemptLedger(),
  });
  for (const name of chain) credentials.set(PLATFORM, name, STUB_CREDS);
  return gateway;
}

function charge(currency: string, method: 'CARD' | 'PIX' = 'CARD', reference = `ref-${currency}-${method}`): ChargeInput {
  return {
    reference,
    idempotencyKey: reference,
    amount: { amountCents: 9_900, currency },
    method,
    customer: { name: 'Acme Inc', email: 'billing@acme.example' },
    card: { token: 'tok_ok', installments: 1 },
  };
}

describe('what a provider declares', () => {
  it('reads no declaration as reais only, never as any currency', () => {
    const silent = adapter('silent').capabilities;
    expect(currenciesOf(silent)).toEqual(['BRL']);
    expect(chargesCurrency(silent, 'BRL')).toBe(true);
    expect(chargesCurrency(silent, 'USD')).toBe(false);
  });

  it('compares currencies whatever their case', () => {
    const caps: ProviderCapabilities = { ...adapter('x').capabilities, currencies: ['usd'] };
    expect(chargesCurrency(caps, 'USD')).toBe(true);
    expect(chargesCurrency(caps, ' usd ')).toBe(true);
  });

  it('takes Pix and boleto in reais only, and a card in any currency', () => {
    expect(methodTakesCurrency('PIX', 'BRL')).toBe(true);
    expect(methodTakesCurrency('PIX', 'USD')).toBe(false);
    expect(methodTakesCurrency('BOLETO', 'USD')).toBe(false);
    expect(methodTakesCurrency('CARD', 'USD')).toBe(true);
  });

  it('declares dollars on Stripe and nothing but reais on PagBank', () => {
    expect(chargesCurrency(stripeProvider(PT_BR_STRIPE_COPY).capabilities, 'USD')).toBe(true);
    expect(chargesCurrency(pagbankProvider(PT_BR_PAGBANK_COPY).capabilities, 'USD')).toBe(false);
    expect(chargesCurrency(pagbankProvider(PT_BR_PAGBANK_COPY).capabilities, 'BRL')).toBe(true);
  });
});

describe('the charge walk', () => {
  it('sends a dollar card charge past a reais-only head to the provider that charges dollars', async () => {
    const stored = await world().charge(PLATFORM, charge('USD'));
    expect(stored.provider).toBe('dollars');
  });

  it('leaves a reais charge where it always went, at the head', async () => {
    const stored = await world().charge(PLATFORM, charge('BRL'));
    expect(stored.provider).toBe('reais');
  });

  it('refuses a dollar charge when no provider of the chain charges dollars', async () => {
    await expect(world(['reais']).charge(PLATFORM, charge('USD'))).rejects.toBeInstanceOf(UnsupportedOperationError);
  });

  it('refuses a Pix in dollars even where a provider charges dollars', async () => {
    await expect(world().charge(PLATFORM, charge('USD', 'PIX'))).rejects.toThrow(/PIX in USD/);
  });

  it('refuses a provider pinned by name that does not charge the currency', async () => {
    await expect(world().charge(PLATFORM, charge('USD'), { provider: 'reais' })).rejects.toBeInstanceOf(UnsupportedOperationError);
  });
});

describe('chainInCurrency', () => {
  it('hands an empty chain back untouched, so the walk still reports no provider', () => {
    const providers = defineProviders({ reais: adapter('reais') } as const);
    expect(chainInCurrency(providers, [], 'CARD', 'USD')).toEqual([]);
  });
});

describe('providerFor', () => {
  it('names the first provider of the chain that charges the currency by the method', async () => {
    expect(await world().providerFor?.(PLATFORM, 'USD', 'CARD')).toBe('dollars');
    expect(await world().providerFor?.(PLATFORM, 'BRL', 'CARD')).toBe('reais');
  });

  it('answers null when nobody does, or the method has no such currency', async () => {
    expect(await world(['reais']).providerFor?.(PLATFORM, 'USD', 'CARD')).toBeNull();
    expect(await world().providerFor?.(PLATFORM, 'USD', 'PIX')).toBeNull();
  });
});
