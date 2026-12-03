import { afterEach, describe, expect, it, vi } from 'vitest';

import { verifyProviderCharge } from '../activation/verify-charge';
import { applePayEnrolmentFor } from '../apple-pay/enrolment';
import { validateApplePayMerchant } from '../apple-pay/validate';
import { call, setupCheckoutWorld, testAdapter } from '../checkout/__tests__/harness';
import { mintBrowserKey } from '../config/browser-key';
import { createOAuthConnectService } from '../config/oauth';
import { withIntegrationLog } from '../core/exchange-adapters';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeSnapshot } from '../core/types';
import { createMemoryProviderConfigStore } from '../memory';
import { selfSignedIdentity } from '../providers/__tests__/pki';
import { ACME, activationAdapter, activationContextFor, activationRegistry, connectedConfig } from './activation-fixtures';
import { TENANT } from './fixtures';
import { PAGBANK, chainOf, ofOperation, stubFetch, stubLog, wire } from './integration-log-fixtures';
import { createPaymentsGateway } from '../core/gateway';
import { createMemoryAttemptLedger, createMemoryChargeStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';

/**
 * FUT-572, review round 1: the provider calls made OUTSIDE the gateway are
 * recorded too, under the merchant's tenant — the checkout runtime's 3DS
 * session and browser-key mint, the Apple Pay enrolment and merchant
 * validation, the OAuth connect, the activation charge — and the logged
 * registry keeps an adapter's own `this` and refuses a second log.
 */

afterEach(() => {
  vi.unstubAllGlobals();
});

const answeredEmpty = () => stubFetch(() => ({ status: 200, body: {} }));

describe('the checkout runtime records its own provider calls', () => {
  it('a 3DS session through the checkout handler is recorded as debit.3ds-session, under the tenant', async () => {
    answeredEmpty();
    const log = stubLog();
    const debiting: PaymentProviderAdapter = {
      ...testAdapter('debiting'),
      capabilities: { ...testAdapter('debiting').capabilities, debit: true },
      debit: {
        createSession: async () => {
          await wire('3ds/sessions');
          return { session: 'sess-1', expiresAt: 1, environment: 'SANDBOX' };
        },
      },
    };
    const { routes } = setupCheckoutWorld({
      chain: [{ name: 'debiting', adapter: debiting }],
      config: { providers: defineProviders({ debiting }), integrationLog: log },
    });

    expect((await call(routes, 'POST', '/3ds-session', { orderId: 'inv_2024_0043' })).status).toBe(200);
    await vi.waitFor(() => expect(ofOperation(log.records, 'debit.3ds-session')).toHaveLength(1));
    expect(ofOperation(log.records, 'debit.3ds-session')[0]?.meta).toMatchObject({ integration: 'debiting', tenantId: 'merchant-1' });
  });

  it('a browser-key mint is recorded as public-key.mint, under the tenant', async () => {
    answeredEmpty();
    const log = stubLog();
    const minting = {
      ...testAdapter('minting'),
      browserKey: {
        field: 'publicKey',
        mint: async () => {
          await wire('public-keys');
          return 'pk-1';
        },
      },
    };
    const providers = withIntegrationLog(defineProviders({ minting }), log);
    await expect(mintBrowserKey({ providers, connections: createMemoryProviderConfigStore() }, TENANT, 'minting', PAGBANK)).resolves.toBe('pk-1');

    await vi.waitFor(() => expect(ofOperation(log.records, 'public-key.mint')).toHaveLength(1));
    expect(ofOperation(log.records, 'public-key.mint')[0]?.meta.tenantId).toBe('tenant-1');
  });
});

describe('Apple Pay', () => {
  it('the certificate round trip is recorded under the tenant when the enrolment is given the log', async () => {
    answeredEmpty();
    const log = stubLog();
    const enrolling = {
      ...testAdapter('enrolling'),
      applePay: {
        requestCsr: async () => {
          await wire('apple-pay/csr');
          return { csr: 'CSR' };
        },
        activateCertificate: async () => ({ active: true }),
      },
    } as unknown as PaymentProviderAdapter;
    const enrolment = await applePayEnrolmentFor(
      { providers: defineProviders({ enrolling }), credentials: { getCredentials: async () => PAGBANK }, integrationLog: log },
      TENANT,
      'enrolling',
    );
    expect(enrolment).not.toBeNull();
    await enrolment?.requestCsr();

    await vi.waitFor(() => expect(ofOperation(log.records, 'apple-pay.csr')).toHaveLength(1));
    expect(ofOperation(log.records, 'apple-pay.csr')[0]?.meta.tenantId).toBe('tenant-1');
  });

  it('merchant validation is recorded once, under the tenant, over an injected transport', async () => {
    const log = stubLog();
    const pki = selfSignedIdentity('merchant.com.example');
    const session = { merchantSessionIdentifier: 'opaque' };
    const result = await validateApplePayMerchant(
      { validationURL: 'https://apple-pay-gateway.apple.com/paymentservices/startSession', domain: 'loja.example.com', merchant: TENANT },
      {
        identity: { merchantIdentity: async () => ({ merchantIdentifier: 'merchant.com.example', displayName: 'Loja', certificate: pki.cert, privateKey: pki.key }) },
        transport: () => async () => Response.json(session),
        integrationLog: log,
      },
    );
    expect(result).toEqual({ status: 'VALIDATED', session });

    await vi.waitFor(() => expect(log.records).toHaveLength(1));
    expect(log.records[0]?.meta).toMatchObject({ integration: 'apple-pay', operation: 'apple-pay.merchant-validation', tenantId: 'tenant-1' });
    expect(log.records[0]?.capture.request).toMatchObject({ method: 'POST', url: expect.stringContaining('startSession') });
  });
});

describe('the connect and activation flows', () => {
  it('an OAuth code exchange is recorded as oauth.complete, under the tenant', async () => {
    answeredEmpty();
    const log = stubLog();
    const connecting = {
      ...testAdapter('connecting'),
      authMode: 'oauth',
      credentialSchema: [],
      oauth: {
        buildAuthorizeUrl: async () => ({ url: 'https://connecting.test/authorize', state: 's' }),
        exchangeCode: async () => {
          await wire('oauth/token');
          return { fields: { accessToken: 'at_1' }, expiresAt: new Date('2030-01-01T00:00:00Z') };
        },
        refresh: async () => ({ fields: {} }),
        revoke: async () => undefined,
      },
    } as unknown as PaymentProviderAdapter;
    const oauth = createOAuthConnectService(
      withIntegrationLog(defineProviders({ connecting }), log),
      createMemoryProviderConfigStore(),
      () => ({ environment: 'PRODUCTION', fields: { clientId: 'cid' } }),
    );
    await oauth.complete(TENANT, 'connecting', { code: 'abc', redirectUri: 'https://host.test/cb' });

    await vi.waitFor(() => expect(ofOperation(log.records, 'oauth.complete')).toHaveLength(1));
    expect(ofOperation(log.records, 'oauth.complete')[0]?.meta.tenantId).toBe('tenant-1');
  });

  it('the activation cent, charged and refunded through verifyProviderCharge, is one timeline by charge', async () => {
    answeredEmpty();
    const log = stubLog();
    const adapter = activationAdapter('pagbank', {
      createCharge: async () => {
        await wire('charges');
        return { status: 'PAID', providerChargeId: 'CHAR_ACT_1' } as ChargeSnapshot;
      },
      refund: async () => {
        await wire('refunds');
        return { status: 'REFUNDED' } as never;
      },
    });
    const context = activationContextFor({
      providers: withIntegrationLog(activationRegistry({ pagbank: adapter }), log),
      config: connectedConfig(),
      webhookUrl: async () => 'https://host.test/webhooks',
    });
    const card = { token: 'tok_1', taxId: '12345678909', holderName: 'Ana', email: 'a@x.com' };
    await expect(verifyProviderCharge(context, ACME, 'pagbank', card)).resolves.toEqual({ ok: true, refunded: true });

    await vi.waitFor(() => expect(ofOperation(log.records, 'activation.refund')).toHaveLength(1));
    const steps = log.records.map((record) => [record.meta.operation, record.meta.tenantId, record.meta.correlation?.['charge']]);
    expect(steps).toEqual([
      ['activation.charge.create', 'client-1', 'CHAR_ACT_1'],
      ['activation.refund', 'client-1', 'CHAR_ACT_1'],
    ]);
  });
});

describe('the logged registry', () => {
  it("calls any other method with the adapter's own this, so a class adapter's #private fields resolve", () => {
    class Sealed {
      readonly name = 'sealed';
      readonly #key = 'pk_live_1';
      clientConfig(): { provider: string; key: string } {
        return { provider: this.name, key: this.#key };
      }
    }
    const sealed = new Sealed() as unknown as PaymentProviderAdapter;
    const logged = withIntegrationLog(defineProviders({ sealed }), stubLog()).get('sealed');
    expect(logged.clientConfig?.(PAGBANK)).toEqual({ provider: 'sealed', key: 'pk_live_1' });
  });

  it('wrapping again with the SAME log is a no-op; with ANOTHER log it throws, rather than drop one', () => {
    const first = stubLog();
    const registry = withIntegrationLog(defineProviders({ alpha: testAdapter('alpha') }), first);
    expect(withIntegrationLog(registry, first)).toBe(registry);
    expect(() => withIntegrationLog(registry, stubLog())).toThrow(/another integration log/);
    expect(() =>
      createPaymentsGateway({
        providers: registry,
        credentials: chainOf(['alpha']),
        charges: createMemoryChargeStore(),
        webhooks: createMemoryWebhookInbox(),
        attempts: createMemoryAttemptLedger(),
        integrationLog: stubLog(),
      }),
    ).toThrow(/another integration log/);
  });
});
