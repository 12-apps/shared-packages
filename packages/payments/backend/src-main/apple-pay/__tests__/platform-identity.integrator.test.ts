import { describe, expect, it, vi } from 'vitest';

import type { ProviderHttpInit } from '../../providers/http';
import type { ClientIdentity } from '../../providers/mtls';
import { selfSignedIdentity } from '../../providers/__tests__/pki';
import { platformApplePayIdentities, platformApplePayIntegrator } from '../platform-identity';
import { ApplePayValidationError, validateApplePayMerchant } from '../validate';

/**
 * The merchant session PER DOMAIN (FUT-5370), Apple mocked at the transport:
 * the platform's own domain keeps the platform Merchant ID and certificate; a
 * store domain the host's record says Apple registered is validated as the
 * store (`partnerInternalMerchantIdentifier` = tenant id) over the INTEGRATOR
 * certificate; any other store domain is refused before Apple is asked.
 */

const MERCHANT_PKI = selfSignedIdentity('merchant.com.paladira');
const INTEGRATOR_PKI = selfSignedIdentity('platform.integrator.example');
const STORE = { kind: 'TENANT', id: 'tenant-future-drink' } as const;
const VALIDATION_URL = 'https://apple-pay-gateway.apple.com/paymentservices/paymentSession';

const ENV = {
  APPLE_PAY_MERCHANT_ID: 'merchant.com.paladira',
  APPLE_PAY_MERCHANT_CERT: MERCHANT_PKI.cert,
  APPLE_PAY_MERCHANT_KEY: MERCHANT_PKI.key,
  APPLE_PAY_DOMAINS: 'app.paladira.com',
  APPLE_PAY_PLATFORM_INTEGRATOR_ID: 'platformintegrator.com.paladira',
  APPLE_PAY_PLATFORM_CERT: INTEGRATOR_PKI.cert,
  APPLE_PAY_PLATFORM_KEY: INTEGRATOR_PKI.key,
};

function port(env: Record<string, string | undefined> = ENV, registered: string[] = ['menu.futuredrink.com.br']) {
  const registeredDomains = vi.fn(async () => registered);
  return {
    registeredDomains,
    identities: platformApplePayIdentities({ env, storeName: async () => 'Future Drink', registrations: { registeredDomains } }),
  };
}

async function validate(domain: string, identities = port().identities) {
  const sent: { body: Record<string, unknown>; presented: ClientIdentity }[] = [];
  const result = await validateApplePayMerchant(
    { validationURL: VALIDATION_URL, domain, merchant: STORE },
    {
      identity: identities,
      transport: (presented) => async (_url: string, init: ProviderHttpInit) => {
        sent.push({ body: JSON.parse(String(init.body)) as Record<string, unknown>, presented });
        return Response.json({ merchantSessionIdentifier: 'opaque' });
      },
    },
  );
  return { result, sent };
}

describe('Apple Pay merchant session per domain', () => {
  it('app.paladira.com keeps merchant.com.paladira and its own certificate, never reading the registry', async () => {
    const { identities, registeredDomains } = port();

    const { result, sent } = await validate('app.paladira.com', identities);

    expect(result.status).toBe('VALIDATED');
    expect(sent[0]!.body).toMatchObject({ merchantIdentifier: 'merchant.com.paladira', initiativeContext: 'app.paladira.com', displayName: 'Future Drink' });
    expect(sent[0]!.presented).toEqual({ cert: MERCHANT_PKI.cert.trim(), key: MERCHANT_PKI.key.trim() });
    expect(registeredDomains).not.toHaveBeenCalled();
  });

  it('a registered store domain validates as the store, over the integrator certificate', async () => {
    const { result, sent } = await validate('menu.futuredrink.com.br');

    expect(result.status).toBe('VALIDATED');
    expect(sent[0]!.body).toMatchObject({ merchantIdentifier: 'tenant-future-drink', initiativeContext: 'menu.futuredrink.com.br' });
    expect(sent[0]!.presented).toEqual({ cert: INTEGRATOR_PKI.cert.trim(), key: INTEGRATOR_PKI.key.trim() });
  });

  it('a store domain Apple has not registered is refused with INVALID_DOMAIN, before Apple is asked', async () => {
    const error = await validate('alimentsabor.com.br').then(() => null, (caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApplePayValidationError);
    expect((error as ApplePayValidationError).code).toBe('INVALID_DOMAIN');
  });

  it('with only the integrator configured, an unregistered domain is still refused, and a registered one served', async () => {
    const env = { ...ENV, APPLE_PAY_MERCHANT_ID: undefined };

    const refused = await validate('elsewhere.example.com', port(env).identities).then(() => null, (caught: unknown) => caught);
    const served = await validate('menu.futuredrink.com.br', port(env).identities);

    expect((refused as ApplePayValidationError).code).toBe('INVALID_DOMAIN');
    expect(served.sent[0]!.body).toMatchObject({ merchantIdentifier: 'tenant-future-drink' });
  });

  it('without a registry the integrator is never used (the pre-FUT-5370 behaviour)', async () => {
    const identities = platformApplePayIdentities({ env: ENV, storeName: async () => 'Future Drink' });

    const identity = await identities.merchantIdentity(STORE, { domain: 'menu.futuredrink.com.br' });

    expect(identity?.merchantIdentifier).toBe('merchant.com.paladira');
    expect(identity?.domains).toEqual(['app.paladira.com']);
  });

  it('nothing configured, or a merchant that is not a store, answers null', async () => {
    const none = platformApplePayIdentities({ env: {}, storeName: async () => 'X', registrations: { registeredDomains: async () => ['a.example.com'] } });

    expect(await none.merchantIdentity(STORE, { domain: 'a.example.com' })).toBeNull();
    expect(await port().identities.merchantIdentity({ kind: 'PLATFORM', id: 'platform' } as never, { domain: 'app.paladira.com' })).toBeNull();
  });
});

describe('platformApplePayIntegrator', () => {
  it('reads the integrator, production by default and sandbox when asked', () => {
    expect(platformApplePayIntegrator(ENV)?.environment).toBe('production');
    expect(platformApplePayIntegrator({ ...ENV, APPLE_PAY_PLATFORM_ENVIRONMENT: 'Sandbox' })).toMatchObject({
      integratorId: 'platformintegrator.com.paladira',
      environment: 'sandbox',
    });
    expect(platformApplePayIntegrator({ ...ENV, APPLE_PAY_PLATFORM_KEY: ' ' })).toBeNull();
  });
});
