/**
 * The vault's `begin` gets the connection's browser key the way the checkout
 * does (FUT-5999): an adapter declaring `browserKey` (PagBank's card public
 * key) may store none, and the key is minted with the connection's OWN
 * credentials instead of the vault refusing a connection every checkout uses.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  createMemoryAttemptLedger,
  createMemoryChargeStore,
  createMemoryCredentialStore,
  createMemoryWebhookInbox,
  createPaymentsGateway,
  defineProviders,
} from '..';
import type { ResolvedCredentials } from '../core/types';
import { TENANT, chargelessAdapter } from './fixtures';

const INPUT = { reference: 'sub-1', customer: { name: 'Loja', email: 'l@x.com' } };

function world(creds: ResolvedCredentials, mint: (c: ResolvedCredentials) => Promise<string | null>) {
  const begin = vi.fn(async (_input: unknown, used: ResolvedCredentials) => ({
    provider: 'keyed',
    tokenization: 'PUBLIC_KEY' as const,
    publicKey: used.fields['publicKey'],
  }));
  const credentials = createMemoryCredentialStore();
  const providers = defineProviders({
    keyed: {
      ...chargelessAdapter('keyed'),
      vault: { begin, complete: () => Promise.reject(new Error('not part of this test')) },
      browserKey: { field: 'publicKey', mint },
    },
  } as const);
  const gateway = createPaymentsGateway({
    providers,
    credentials,
    charges: createMemoryChargeStore(),
    webhooks: createMemoryWebhookInbox(),
    attempts: createMemoryAttemptLedger(),
  });
  credentials.set(TENANT, 'keyed', creds);
  return { gateway, begin };
}

describe('beginVault and the browser key', () => {
  it('mints the key with the connection’s own credentials when none is stored', async () => {
    const mint = vi.fn(async (c: ResolvedCredentials) => `minted-for-${c.fields['token']}`);
    const { gateway, begin } = world({ environment: 'PRODUCTION', fields: { token: 'own-token' }, stub: false }, mint);

    await expect(gateway.beginVault(TENANT, INPUT, 'keyed')).resolves.toMatchObject({ publicKey: 'minted-for-own-token' });
    expect(mint).toHaveBeenCalledTimes(1);
    expect(begin.mock.calls[0]![1].fields).toEqual({ token: 'own-token', publicKey: 'minted-for-own-token' });
  });

  it('keeps a stored key and mints nothing', async () => {
    const mint = vi.fn(async () => 'should-not-be-used');
    const { gateway } = world({ environment: 'PRODUCTION', fields: { token: 't', publicKey: 'pasted' }, stub: false }, mint);

    await expect(gateway.beginVault(TENANT, INPUT, 'keyed')).resolves.toMatchObject({ publicKey: 'pasted' });
    expect(mint).not.toHaveBeenCalled();
  });

  it('leaves the credentials as they were when the mint fails, so the adapter’s own refusal stands', async () => {
    const { gateway, begin } = world({ environment: 'PRODUCTION', fields: { token: 't' }, stub: false }, () =>
      Promise.reject(new Error('network down')),
    );

    await gateway.beginVault(TENANT, INPUT, 'keyed');
    expect(begin.mock.calls[0]![1].fields).toEqual({ token: 't' });
  });

  it('mints nothing for a stub connection', async () => {
    const mint = vi.fn(async () => 'should-not-be-used');
    const { gateway } = world({ environment: 'SANDBOX', fields: {}, stub: true }, mint);

    await gateway.beginVault(TENANT, INPUT, 'keyed');
    expect(mint).not.toHaveBeenCalled();
  });
});
