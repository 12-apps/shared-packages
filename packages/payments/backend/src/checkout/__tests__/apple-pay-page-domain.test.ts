import { describe, expect, it } from 'vitest';

import type { ApplePayIdentityPort, ApplePayMerchantIdentity } from '../../apple-pay/types';
import type { ClientProviderConfig } from '../../core/client-view';
import type { PaymentsGateway } from '../../core/gateway';
import type { MerchantRef } from '../../core/types';
import { buyerCheckoutConfig, type CheckoutConfigDeps } from '../config';

/**
 * FUT-5370: Apple opens an Apple Pay session only for a domain registered on
 * the Merchant ID. A store's own custom domain (`menu.futuredrink.com.br`) is
 * not, so the config read for a page on it must not declare `APPLE_PAY`: the
 * button (and its QR path) would draw, and every tap would fail validation
 * with `INVALID_DOMAIN`.
 */

const MERCHANT: MerchantRef = { kind: 'TENANT', id: 'store-1' };

const IDENTITY: ApplePayMerchantIdentity = {
  merchantIdentifier: 'merchant.com.example',
  displayName: 'Loja Exemplo',
  certificate: 'cert',
  privateKey: 'key',
  domains: ['app.example.com'],
};

/** One live card acquirer declaring both wallets, as the PagBank adapter does. */
const ENTRY: ClientProviderConfig = {
  provider: 'alpha',
  displayName: 'Alpha',
  tokenization: 'PUBLIC_KEY',
  publicKey: 'pk_live',
  customerSchema: [],
  methods: ['CARD', 'PIX'],
  wallets: ['GOOGLE_PAY', 'APPLE_PAY'],
  debit: false,
  googlePay: null,
  checkoutScreen: null,
  confirmation: 'AUTOMATIC',
} as ClientProviderConfig;

function deps(applePay: ApplePayIdentityPort): CheckoutConfigDeps {
  return {
    gateway: { clientConfigChain: async () => [ENTRY] } as unknown as PaymentsGateway,
    credentials: {
      getCredentials: async () => ({ environment: 'PRODUCTION', fields: {}, stub: false }),
    } as unknown as CheckoutConfigDeps['credentials'],
    connections: { get: async () => null, save: async () => undefined } as unknown as CheckoutConfigDeps['connections'],
    applePay,
  };
}

const identity = (value: ApplePayMerchantIdentity | null): ApplePayIdentityPort => ({ merchantIdentity: async () => value });

async function wallets(port: ApplePayIdentityPort, domain?: string): Promise<readonly string[] | undefined> {
  const config = await buyerCheckoutConfig(deps(port), MERCHANT, domain === undefined ? {} : { domain });
  return config.chain[0]?.wallets;
}

describe('buyerCheckoutConfig — Apple Pay only on a domain registered with Apple (FUT-5370)', () => {
  it('declares APPLE_PAY on a registered domain', async () => {
    expect(await wallets(identity(IDENTITY), 'app.example.com')).toEqual(['GOOGLE_PAY', 'APPLE_PAY']);
  });

  it('matches the registered domain whatever its case', async () => {
    expect(await wallets(identity(IDENTITY), 'App.Example.COM')).toEqual(['GOOGLE_PAY', 'APPLE_PAY']);
  });

  it('leaves APPLE_PAY out on a custom domain Apple does not know, Google Pay untouched', async () => {
    expect(await wallets(identity(IDENTITY), 'menu.store.com.br')).toEqual(['GOOGLE_PAY']);
  });

  it('leaves APPLE_PAY out on a subdomain of a registered one (Apple matches exact names)', async () => {
    expect(await wallets(identity(IDENTITY), 'shop.app.example.com')).toEqual(['GOOGLE_PAY']);
  });

  it('leaves APPLE_PAY out on an empty domain', async () => {
    expect(await wallets(identity(IDENTITY), '')).toEqual(['GOOGLE_PAY']);
  });

  it('keeps the declaration when no domain is given (callers that do not know the page)', async () => {
    expect(await wallets(identity(IDENTITY))).toEqual(['GOOGLE_PAY', 'APPLE_PAY']);
  });

  it('keeps the declaration when the identity lists no domains (nothing to check against)', async () => {
    const unlisted: ApplePayMerchantIdentity = { ...IDENTITY, domains: undefined };
    expect(await wallets(identity(unlisted),'menu.store.com.br')).toEqual(['GOOGLE_PAY', 'APPLE_PAY']);
  });

  it('fails closed when the identity port throws, whatever the domain', async () => {
    const throwing: ApplePayIdentityPort = { merchantIdentity: async () => Promise.reject(new Error('vault down')) };
    expect(await wallets(throwing, 'app.example.com')).toEqual(['GOOGLE_PAY']);
  });

  it('declares nothing without an identity, whatever the domain', async () => {
    expect(await wallets(identity(null), 'app.example.com')).toEqual(['GOOGLE_PAY']);
  });
});
