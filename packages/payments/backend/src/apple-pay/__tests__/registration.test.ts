import { describe, expect, it } from 'vitest';

import type { ProviderHttpInit } from '../../providers/http';
import type { ClientIdentity } from '../../providers/mtls';
import { selfSignedIdentity } from '../../providers/__tests__/pki';
import {
  ApplePayRegistrationError,
  createApplePayRegistrationClient,
  type ApplePayPlatformIntegrator,
  type ApplePayRegistrationDeps,
} from '../registration';

/**
 * The Web Merchant Registration API client (FUT-5370), with Apple MOCKED at
 * the transport seam: what is sent, to which host, with which certificate, and
 * how each of Apple's answers is classified (a final refusal vs one worth
 * retrying).
 */

const PKI = selfSignedIdentity('platform.integrator.example');
const INTEGRATOR: ApplePayPlatformIntegrator = {
  integratorId: 'platformintegrator.com.example',
  certificate: PKI.cert,
  privateKey: PKI.key,
  environment: 'sandbox',
};
const STORE = '7d0c3a52-58d1-4bc2-9a3e-1f7f4f7f7f7f';

interface Sent {
  url: string;
  body: Record<string, unknown>;
  presented: ClientIdentity;
}

function client(answer: (url: string, init: ProviderHttpInit) => Promise<Response>, over: Partial<ApplePayRegistrationDeps> = {}, integrator = INTEGRATOR) {
  const sent: Sent[] = [];
  const deps: ApplePayRegistrationDeps = {
    transport: (presented) => async (url, init) => {
      sent.push({ url, body: JSON.parse(String(init.body)) as Record<string, unknown>, presented });
      return answer(url, init);
    },
    ...over,
  };
  return { sent, api: createApplePayRegistrationClient(integrator, deps) };
}

const ok = async (): Promise<Response> => new Response(null, { status: 200 });

async function failureOf(promise: Promise<unknown>): Promise<ApplePayRegistrationError> {
  const error = await promise.then(() => null, (caught: unknown) => caught);
  if (!(error instanceof ApplePayRegistrationError)) throw new Error(`expected a registration error, got ${String(error)}`);
  return error;
}

describe('registerMerchant', () => {
  it('posts Apple\'s documented body to the sandbox host, encrypting to the integrator, over the integrator certificate', async () => {
    const { sent, api } = client(ok);

    await api.registerMerchant({
      partnerInternalMerchantIdentifier: STORE,
      partnerMerchantName: 'Future Drink',
      domainNames: ['Menu.FutureDrink.com.br', 'menu.futuredrink.com.br', 'www.futuredrink.com.br'],
      merchantUrl: 'https://menu.futuredrink.com.br',
    });

    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe('https://apple-pay-gateway-cert.apple.com/paymentservices/registerMerchant');
    expect(sent[0]!.body).toEqual({
      domainNames: ['menu.futuredrink.com.br', 'www.futuredrink.com.br'],
      encryptTo: 'platformintegrator.com.example',
      partnerInternalMerchantIdentifier: STORE,
      partnerMerchantName: 'Future Drink',
      merchantUrl: 'https://menu.futuredrink.com.br',
    });
    expect(sent[0]!.presented).toEqual({ cert: PKI.cert, key: PKI.key });
  });

  it('uses the production host in production', async () => {
    const { sent, api } = client(ok, {}, { ...INTEGRATOR, environment: 'production' });

    await api.registerMerchant({ partnerInternalMerchantIdentifier: STORE, partnerMerchantName: 'Loja', domainNames: ['loja.example.com'] });

    expect(sent[0]!.url).toBe('https://apple-pay-gateway.apple.com/paymentservices/registerMerchant');
    expect(sent[0]!.body).not.toHaveProperty('merchantUrl');
  });

  it('a 4xx is a final REJECTED carrying Apple\'s answer for the operator, not retryable', async () => {
    const { api } = client(async () => new Response('{"statusMessage":"Domain verification failed"}', { status: 400 }));

    const error = await failureOf(api.registerMerchant({ partnerInternalMerchantIdentifier: STORE, partnerMerchantName: 'Loja', domainNames: ['loja.example.com'] }));

    expect(error.code).toBe('REJECTED');
    expect(error.httpStatus).toBe(400);
    expect(error.detail).toBe('HTTP 400: {"statusMessage":"Domain verification failed"}');
    expect(error.retryable).toBe(false);
  });

  it('a 5xx, a timeout and a dropped connection are retryable', async () => {
    const upstream = await failureOf(client(async () => new Response('', { status: 503 })).api.registerMerchant({ partnerInternalMerchantIdentifier: STORE, partnerMerchantName: 'Loja', domainNames: ['loja.example.com'] }));
    const slow = await failureOf(
      client(() => new Promise<Response>(() => undefined), { timeoutMs: 20 }).api.registerMerchant({ partnerInternalMerchantIdentifier: STORE, partnerMerchantName: 'Loja', domainNames: ['loja.example.com'] }),
    );
    const reset = await failureOf(
      client(async () => {
        throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
      }).api.registerMerchant({ partnerInternalMerchantIdentifier: STORE, partnerMerchantName: 'Loja', domainNames: ['loja.example.com'] }),
    );

    expect([upstream.code, slow.code, reset.code]).toEqual(['UPSTREAM_ERROR', 'TIMEOUT', 'UNREACHABLE']);
    expect([upstream.retryable, slow.retryable, reset.retryable]).toEqual([true, true, true]);
  });

  it('refuses before sending: no domain, a domain with a scheme, an identifier outside Apple\'s set, an empty name', async () => {
    const { sent, api } = client(ok);
    const base = { partnerInternalMerchantIdentifier: STORE, partnerMerchantName: 'Loja', domainNames: ['loja.example.com'] };

    const codes = await Promise.all([
      failureOf(api.registerMerchant({ ...base, domainNames: [] })),
      failureOf(api.registerMerchant({ ...base, domainNames: ['https://loja.example.com'] })),
      failureOf(api.registerMerchant({ ...base, partnerInternalMerchantIdentifier: 'a b' })),
      failureOf(api.registerMerchant({ ...base, partnerMerchantName: '  ' })),
    ]);

    expect(codes.map((error) => error.code)).toEqual(['INVALID_REQUEST', 'INVALID_REQUEST', 'INVALID_REQUEST', 'INVALID_REQUEST']);
    expect(sent).toHaveLength(0);
  });

  it('refuses an unusable integrator certificate without sending', async () => {
    const { sent, api } = client(ok, {}, { ...INTEGRATOR, privateKey: selfSignedIdentity('other.example').key });

    const error = await failureOf(api.registerMerchant({ partnerInternalMerchantIdentifier: STORE, partnerMerchantName: 'Loja', domainNames: ['loja.example.com'] }));

    expect(error.code).toBe('IDENTITY_UNUSABLE');
    expect(sent).toHaveLength(0);
  });
});

describe('unregisterMerchant', () => {
  it('posts the domains and the reason, with no encryptTo', async () => {
    const { sent, api } = client(ok);

    await api.unregisterMerchant({ partnerInternalMerchantIdentifier: STORE, domainNames: ['menu.futuredrink.com.br'], reason: 'Domain removed by the store' });

    expect(sent[0]!.url).toBe('https://apple-pay-gateway-cert.apple.com/paymentservices/unregisterMerchant');
    expect(sent[0]!.body).toEqual({
      domainNames: ['menu.futuredrink.com.br'],
      partnerInternalMerchantIdentifier: STORE,
      reason: 'Domain removed by the store',
    });
  });

  it('needs a reason', async () => {
    const { sent, api } = client(ok);

    const error = await failureOf(api.unregisterMerchant({ partnerInternalMerchantIdentifier: STORE, domainNames: ['loja.example.com'], reason: '' }));

    expect(error.code).toBe('INVALID_REQUEST');
    expect(sent).toHaveLength(0);
  });
});
