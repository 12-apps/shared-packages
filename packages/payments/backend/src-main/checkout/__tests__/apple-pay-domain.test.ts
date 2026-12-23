import { describe, expect, it, vi } from 'vitest';

import type { ApplePayIdentityPort, ApplePayMerchantIdentity } from '../../apple-pay/types';
import type { ClientProviderConfig } from '../../core/client-view';
import type { PaymentsGateway } from '../../core/gateway';
import type { CredentialStore } from '../../core/ports';
import { buyerCheckoutConfig, type CheckoutConfigDeps } from '../config';

/**
 * FUT-5370: no Apple Pay button on a domain the identity does not serve. With
 * the page's `domain`, the buyer config declares APPLE_PAY only when the
 * identity's `domains` include it — the same `servesDomain` check the merchant
 * validation refuses with, so a button is never drawn whose sheet would fail
 * with INVALID_DOMAIN. Google Pay is untouched.
 */

const MERCHANT = { kind: 'TENANT', id: 'store-1' } as const;

const ENTRY: ClientProviderConfig = {
  provider: 'pagbank',
  displayName: 'PagBank',
  tokenization: 'PUBLIC_KEY',
  publicKey: 'pk',
  customerSchema: [],
  methods: ['PIX', 'CARD'],
  wallets: ['GOOGLE_PAY', 'APPLE_PAY'],
  googlePay: { gateway: 'pagbank', gatewayMerchantId: 'ACCO_1', environment: 'PRODUCTION' },
  checkoutScreen: null,
  confirmation: 'AUTOMATIC',
};

const IDENTITY: ApplePayMerchantIdentity = {
  merchantIdentifier: 'store-1',
  displayName: 'Loja',
  certificate: 'cert',
  privateKey: 'key',
  domains: ['menu.loja.com.br'],
};

/** A LIVE (non-stub) connection, so Apple Pay rests on the identity alone. */
function deps(applePay: ApplePayIdentityPort): CheckoutConfigDeps {
  return {
    gateway: { clientConfigChain: async () => [ENTRY] } as unknown as PaymentsGateway,
    credentials: { getCredentials: async () => ({ environment: 'PRODUCTION', fields: {}, stub: false }) } as unknown as CredentialStore,
    connections: { get: async () => null, save: async () => undefined },
    applePay,
  };
}

describe('buyerCheckoutConfig — Apple Pay only on a domain the identity serves', () => {
  it('declares Apple Pay on a registered domain, and hands the domain to the port', async () => {
    const merchantIdentity = vi.fn(async () => IDENTITY);

    const config = await buyerCheckoutConfig(deps({ merchantIdentity }), MERCHANT, { domain: 'Menu.Loja.com.br' });

    expect(config.chain[0]?.wallets).toEqual(['GOOGLE_PAY', 'APPLE_PAY']);
    expect(merchantIdentity).toHaveBeenCalledWith(MERCHANT, { domain: 'menu.loja.com.br' });
  });

  it('drops Apple Pay, and keeps Google Pay, on a domain that is not registered', async () => {
    const config = await buyerCheckoutConfig(deps({ merchantIdentity: async () => IDENTITY }), MERCHANT, { domain: 'outra.loja.com.br' });

    expect(config.chain[0]?.wallets).toEqual(['GOOGLE_PAY']);
  });

  it('drops Apple Pay on a store whose identity lists no registered domain yet', async () => {
    const config = await buyerCheckoutConfig(deps({ merchantIdentity: async () => ({ ...IDENTITY, domains: [] }) }), MERCHANT, { domain: 'menu.loja.com.br' });

    expect(config.chain[0]?.wallets).toEqual(['GOOGLE_PAY']);
  });

  it('without a domain the read answers as before: any identity declares Apple Pay', async () => {
    const merchantIdentity = vi.fn(async () => IDENTITY);

    const config = await buyerCheckoutConfig(deps({ merchantIdentity }), MERCHANT);

    expect(config.chain[0]?.wallets).toEqual(['GOOGLE_PAY', 'APPLE_PAY']);
    expect(merchantIdentity).toHaveBeenCalledWith(MERCHANT);
  });
});
