import { describe, expect, it, vi } from 'vitest';

import { servesDomain } from '../serves-domain';
import { platformApplePayIdentities } from '../platform-identity';

/**
 * Review finding on FUT-5370: the integrator identity must never claim a
 * domain Apple did not register — neither on a read that names no domain nor
 * through a platform identity with no `APPLE_PAY_DOMAINS` list.
 */

const STORE = { kind: 'TENANT', id: 'tenant-future-drink' } as const;
const INTEGRATOR = {
  APPLE_PAY_PLATFORM_INTEGRATOR_ID: 'platformintegrator.com.paladira',
  APPLE_PAY_PLATFORM_CERT: 'integrator-certificate',
  APPLE_PAY_PLATFORM_KEY: 'integrator-key',
};
const MERCHANT = {
  APPLE_PAY_MERCHANT_ID: 'merchant.com.paladira',
  APPLE_PAY_MERCHANT_CERT: 'merchant-certificate',
  APPLE_PAY_MERCHANT_KEY: 'merchant-key',
};

function identities(env: Record<string, string>, registered: string[]) {
  const registeredDomains = vi.fn(async () => registered);
  return platformApplePayIdentities({ env, storeName: async () => 'Future Drink', registrations: { registeredDomains } });
}

describe('an integrator next to no domain list', () => {
  it('given only the integrator and nothing registered, then a read with no domain finds no identity', async () => {
    expect(await identities(INTEGRATOR, []).merchantIdentity(STORE)).toBeNull();
  });

  it('given only the integrator and a registered domain, then a read with no domain gets the store identity', async () => {
    const identity = await identities(INTEGRATOR, ['menu.futuredrink.com.br']).merchantIdentity(STORE);
    expect(identity?.merchantIdentifier).toBe(STORE.id);
  });

  it('given a platform identity with no APPLE_PAY_DOMAINS, then an unregistered store domain is refused', async () => {
    const port = identities({ ...MERCHANT, ...INTEGRATOR }, []);
    const identity = await port.merchantIdentity(STORE, { domain: 'menu.futuredrink.com.br' });
    expect(identity === null || !servesDomain(identity, 'menu.futuredrink.com.br')).toBe(true);
  });

  it('given a platform identity with no APPLE_PAY_DOMAINS, then a registered store domain gets the store identity', async () => {
    const port = identities({ ...MERCHANT, ...INTEGRATOR }, ['Menu.FutureDrink.com.br']);
    const identity = await port.merchantIdentity(STORE, { domain: 'menu.futuredrink.com.br' });
    expect(identity?.merchantIdentifier).toBe(STORE.id);
  });
});
