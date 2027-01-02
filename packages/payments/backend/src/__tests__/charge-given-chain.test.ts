import { describe, expect, it, vi } from 'vitest';

import { createPaymentsGateway, type ChargeOptions } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeInput, ChargeSnapshot } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { STUB_CREDS, TENANT, pixInput } from './fixtures';

/** `ChargeOptions.chain` beside the other options of `gateway.charge` (FUT-9789). The store's own chain is `saved`. */

function adapter(name: string, called: string[]): PaymentProviderAdapter {
  return {
    name, displayName: name, credentialSchema: [],
    capabilities: {
      methods: ['PIX'], savedCards: false, refunds: false, partialRefunds: false, splits: false, webhooks: true, tokenization: 'PUBLIC_KEY',
      ...(name === 'byhand' ? { confirmation: 'MANUAL' } : {}),
    },
    verifyCredentials: async () => ({ ok: true }),
    async createCharge(input: ChargeInput): Promise<ChargeSnapshot> {
      called.push(name);
      return { provider: name, providerChargeId: `${name}_1`, status: 'PENDING', amount: input.amount, method: input.method };
    },
    getCharge: async () => { throw new Error('nobody reads a charge here'); },
    webhook: { verify: async () => false, parse: async () => [] },
  } as unknown as PaymentProviderAdapter;
}

function world() {
  const called: string[] = [];
  const names = ['saved', 'given', 'byhand', 'pinned'];
  const credentials = createMemoryCredentialStore();
  for (const name of names) credentials.set(TENANT, name, STUB_CREDS);
  credentials.setChain(TENANT, ['saved']);
  const reads = vi.spyOn(credentials, 'providerChain');
  const gateway = createPaymentsGateway({
    providers: defineProviders(Object.fromEntries(names.map((name) => [name, adapter(name, called)]))),
    credentials, charges: createMemoryChargeStore(), attempts: createMemoryAttemptLedger(), webhooks: createMemoryWebhookInbox(),
  });
  return { called, reads, charge: (options: ChargeOptions) => gateway.charge(TENANT, pixInput(), options) };
}

describe('a charge given its chain', () => {
  it('still leaves out the provider only a person confirms, when nobody is watching', async () => {
    const { charge, called } = world();
    await charge({ chain: ['byhand', 'given'], confirmation: 'AUTOMATIC' });
    expect(called).toEqual(['given']);
  });

  it('goes to the pinned provider, when one is named too', async () => {
    const { charge, called } = world();
    await charge({ chain: ['given'], provider: 'pinned' });
    expect(called).toEqual(['pinned']);
  });

  it('is refused when that chain is empty, and never falls back to the saved one', async () => {
    const { charge, called, reads } = world();
    await expect(charge({ chain: [] })).rejects.toThrow('No payment provider configured');
    expect(called).toEqual([]);
    expect(reads).not.toHaveBeenCalled();
  });
});
