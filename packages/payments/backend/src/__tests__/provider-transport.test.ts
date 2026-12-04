import { afterEach, describe, expect, it, vi } from 'vitest';

import { AmbiguousChargeError } from '../core/errors';
import { recordPaymentExchanges, type PaymentsIntegrationLog } from '../core/exchange-log';
import { classifyFailure, isPreSendNetworkError, isRequestTimeout, isTransportError } from '../core/failover';
import { createPaymentsGateway } from '../core/gateway';
import { defineProviders } from '../core/registry';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_PAGBANK_COPY } from '../providers/pt-BR';
import { chargelessAdapter, pixInput, STUB_CREDS, TENANT } from './fixtures';
import { installProviderTransport, type ProviderWire, type ProviderWireInit } from '../core/provider-transport';
import { recordedFetch } from '../core/traffic-recorder';
import type { ResolvedCredentials } from '../core/types';
import { buildPlatformHomologacaoAnexo } from '../platform/homologacao-anexo';
import { consultConnectApplication } from '../platform/connect-application';
import { PT_BR_CONNECT_APPLICATION_COPY } from '../platform/pt-BR';
import { providerFetch } from '../providers/http';
import { createPagbankThreeDSecureSession } from '../providers/pagbank-3ds';
import { pagbankRequest } from '../providers/pagbank-http';
import { resolvePagbankNotification } from '../providers/pagbank-legacy-notifications';
import { fetchPagbankCardPublicKey } from '../providers/pagbank-public-key';

/**
 * The host's transport in front of every outbound provider request (FUT-6126).
 * Pinned:
 *
 *  - with nothing installed, each site calls global `fetch` once, as before,
 *    and the package's own pre-send retry is intact;
 *  - an installed transport receives every site's request, and each call it
 *    makes to `wire` is one attempt and one integration-log exchange;
 *  - a transport that retries itself turns the package's retry off;
 *  - PagBank's idempotency key still rides a charge create.
 */

const PAGBANK: ResolvedCredentials = { environment: 'SANDBOX', fields: { token: 'seller-token' } };
const LEGACY: ResolvedCredentials = { environment: 'PRODUCTION', fields: { email: 'loja@example.com', token: 'legacy-token' } };

const LEGACY_XML = `<?xml version="1.0" encoding="ISO-8859-1"?>
<transaction><code>T-1</code><reference>order-1</reference><type>1</type><status>3</status>
<lastEventDate>2026-08-08T10:12:00.000-03:00</lastEventDate><paymentMethod><type>1</type></paymentMethod>
<grossAmount>10.00</grossAmount></transaction>`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** A failure that provably never left: a refused connection. */
function connectRefused(): TypeError {
  return Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
}

/** A transport that sends each request once on the package's wire, and says what it saw. */
function passThrough(retries?: boolean) {
  const send = vi.fn((url: string, init: ProviderWireInit, wire: ProviderWire) => wire(url, init));
  installProviderTransport({ send, ...(retries === undefined ? {} : { retries }) });
  return send;
}

/** A host client's typed error: its own name and message, the wire's error as its cause (an integration client's typed error). */
class WrappedError extends Error {
  constructor(cause: unknown) {
    super('pagbank POST failed', { cause });
    this.name = 'IntegrationError';
  }
}

/** A transport that sends once and rejects with a wrapper of the wire's own error, as an integration client does. */
function wrapping(retries = true) {
  const send = vi.fn(async (url: string, init: ProviderWireInit, wire: ProviderWire) => {
    try {
      return await wire(url, init);
    } catch (error) {
      throw new WrappedError(error);
    }
  });
  installProviderTransport({ send, retries });
  return send;
}

/** PagBank first, a stub gateway after it: the walk a failover moves along. */
function pagbankThenBeta() {
  const credentials = createMemoryCredentialStore();
  const attempts = createMemoryAttemptLedger();
  const beta = chargelessAdapter('beta');
  const betaCharge = vi.spyOn(beta, 'createCharge');
  const gateway = createPaymentsGateway({
    providers: defineProviders({ pagbank: pagbankProvider(PT_BR_PAGBANK_COPY), beta }),
    credentials,
    charges: createMemoryChargeStore(),
    webhooks: createMemoryWebhookInbox(),
    attempts,
  });
  credentials.set(TENANT, 'pagbank', PAGBANK);
  credentials.set(TENANT, 'beta', STUB_CREDS);
  return { gateway, attempts, betaCharge };
}

function sentUrls(send: ReturnType<typeof passThrough>): string[] {
  return send.mock.calls.map((call) => String(call[0]));
}

afterEach(() => {
  installProviderTransport(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Every outbound site, each answering what its parser expects. */
const SITES: ReadonlyArray<{ name: string; answer: () => Response; call: () => Promise<unknown>; url: RegExp }> = [
  { name: 'providerFetch (Stone, Stripe, InfinitePay, PagBank OAuth, Itaú)', answer: () => json({ id: 'ch_1' }), call: () => providerFetch('stone', 'Stone', 'https://api.example.test/charges', { method: 'POST', headers: {}, body: '{}' }), url: /api\.example\.test\/charges$/u },
  { name: 'pagbankRequest (Orders)', answer: () => json({ id: 'ORDE_1' }), call: () => pagbankRequest('/orders/ORDE_1', PAGBANK, { method: 'GET' }), url: /\/orders\/ORDE_1$/u },
  { name: '3-D Secure session', answer: () => json({ session: 'S-1', expires_at: 1 }), call: () => createPagbankThreeDSecureSession(PAGBANK), url: /checkout-sdk\/sessions$/u },
  { name: 'card public key', answer: () => json({ public_key: 'PK' }), call: () => fetchPagbankCardPublicKey({ apiBase: 'https://sandbox.api.example.test', token: 'seller-token' }), url: /\/public-keys$/u },
  { name: 'Connect application consult', answer: () => json({ client_id: 'app-1', redirect_uri: 'https://x' }), call: () => consultConnectApplication({ appCredentials: (_p, environment) => ({ environment, fields: { clientId: 'app-1', accountToken: 'acct' } }), expectedRedirectUri: 'https://x', copy: PT_BR_CONNECT_APPLICATION_COPY }, 'SANDBOX'), url: /oauth2\/application\/app-1$/u },
  { name: 'legacy notification lookup', answer: () => new Response(LEGACY_XML, { status: 200 }), call: () => resolvePagbankNotification('CODE-1', LEGACY), url: /\/v3\/transactions\/notifications\/CODE-1\?/u },
];

describe('with no transport installed', () => {
  it.each(SITES)('$name calls global fetch once, as before', async ({ answer, call, url }) => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => answer());
    vi.stubGlobal('fetch', fetchMock);

    await call();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(url);
  });

  it("keeps the package's own retry of a refused connection: three attempts", async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const fetchMock = vi.fn(async () => Promise.reject(connectRefused()));
    vi.stubGlobal('fetch', fetchMock);

    const failed = providerFetch('stone', 'Stone', 'https://api.example.test/charges', { method: 'POST', headers: {}, body: '{}' }).catch((error: unknown) => error);
    await vi.runAllTimersAsync();

    expect(await failed).toBeInstanceOf(TypeError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('with a transport installed', () => {
  it.each(SITES)("$name is handed to it, and its wire reaches global fetch", async ({ answer, call, url }) => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => answer());
    vi.stubGlobal('fetch', fetchMock);
    const send = passThrough();

    await call();

    expect(sentUrls(send)).toHaveLength(1);
    expect(sentUrls(send)[0]).toMatch(url);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('is handed the homologação anexo calls, every one', async () => {
    const fetchMock = vi.fn(async (target: string) => (target.endsWith('/orders') ? json({ id: 'ORDE_1' }, 201) : json({ id: 'ORDE_1' })));
    vi.stubGlobal('fetch', fetchMock);
    const send = passThrough();

    await buildPlatformHomologacaoAnexo({ sandboxToken: 'sandbox-token', brandName: 'Aurora', publicBaseUrl: 'https://app.example.com', demoStoreUrl: 'https://app.example.com/menu', webhookUrl: 'https://app.example.com/hook', integrationSummary: 'summary' });

    expect(send.mock.calls.length).toBeGreaterThan(0);
    expect(send.mock.calls.length).toBe(fetchMock.mock.calls.length);
  });

  it('keeps the PagBank idempotency key on a charge create', async () => {
    const fetchMock = vi.fn(async () => json({ id: 'ORDE_1' }));
    vi.stubGlobal('fetch', fetchMock);
    const send = passThrough();

    await pagbankRequest('/orders', PAGBANK, { method: 'POST', body: { reference_id: 'order-1' }, idempotencyKey: 'order-1' });

    const headers = send.mock.calls[0]?.[1].headers ?? {};
    expect(headers['x-idempotency-key']).toBeTruthy();
  });

  it('logs each attempt it makes on the wire as its own exchange', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ok: true })));
    installProviderTransport({
      send: async (url, init, wire) => {
        await wire(url, init);
        return wire(url, init);
      },
    });
    const log: PaymentsIntegrationLog = { recordExchange: vi.fn(), recordInbound: vi.fn() };

    await recordPaymentExchanges(log, () => recordedFetch('https://api.example.test/x', { method: 'GET' }), { integration: 'stone', operation: 'probe' });

    await vi.waitFor(() => expect(log.recordExchange).toHaveBeenCalledTimes(2));
  });
});

describe('the retry handoff', () => {
  it("a transport that retries itself makes the package's retry ONE attempt", async () => {
    const fetchMock = vi.fn(async () => Promise.reject(connectRefused()));
    vi.stubGlobal('fetch', fetchMock);
    passThrough(true);

    await expect(providerFetch('stone', 'Stone', 'https://api.example.test/charges', { method: 'POST', headers: {}, body: '{}' })).rejects.toBeInstanceOf(TypeError);
    await expect(pagbankRequest('/orders', PAGBANK, { method: 'POST', body: {} })).rejects.toBeInstanceOf(TypeError);
    expect(await fetchPagbankCardPublicKey({ apiBase: 'https://sandbox.api.example.test', token: 't' })).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('a transport that does not say so keeps the package retry', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const fetchMock = vi.fn(async () => Promise.reject(connectRefused()));
    vi.stubGlobal('fetch', fetchMock);
    const send = passThrough();

    const failed = pagbankRequest('/orders', PAGBANK, { method: 'POST', body: {} }).catch((error: unknown) => error);
    await vi.runAllTimersAsync();

    expect(await failed).toBeInstanceOf(TypeError);
    expect(send).toHaveBeenCalledTimes(3);
  });
});

describe('a transport that wraps the wire\'s error (review N1)', () => {
  it('reads a wrapped refused connection as never sent, and a wrapped deadline as a timeout', () => {
    const refused = new WrappedError(connectRefused());
    const lost = new WrappedError(new DOMException('cut', 'TimeoutError'));

    expect(isPreSendNetworkError(refused)).toBe(true);
    expect(isTransportError(refused)).toBe(true);
    expect(classifyFailure(refused)).toBe('DEFINITELY_NOT_CHARGED');
    expect(isRequestTimeout(lost)).toBe(true);
    expect(classifyFailure(lost)).toBe('AMBIGUOUS');
  });

  it('fails a wrapped ECONNREFUSED on a PagBank create over to the next gateway, with no probe', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Promise.reject(connectRefused()));
    vi.stubGlobal('fetch', fetchMock);
    const send = wrapping();
    const w = pagbankThenBeta();

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('beta');
    expect(w.betaCharge).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.map((call) => call[1]?.method)).toEqual(['POST']);
    expect(w.attempts.all().map((a) => [a.provider, a.outcome, a.failureBucket])).toEqual([
      ['pagbank', 'FAILED_OVER', 'DEFINITELY_NOT_CHARGED'],
      ['beta', 'SUCCEEDED', undefined],
    ]);
  });

  it('keeps a wrapped timeout on a PagBank create as possibly charged: probed, never failed over', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (_url, init) =>
      Promise.reject(init?.method === 'POST' ? new DOMException('cut', 'TimeoutError') : connectRefused()),
    );
    vi.stubGlobal('fetch', fetchMock);
    wrapping();
    const w = pagbankThenBeta();

    await expect(w.gateway.charge(TENANT, pixInput())).rejects.toBeInstanceOf(AmbiguousChargeError);

    const methods = fetchMock.mock.calls.map((call) => call[1]?.method ?? 'GET');
    expect(methods[0]).toBe('POST');
    expect(methods.filter((method) => method === 'POST')).toHaveLength(1);
    expect(methods.slice(1).length).toBeGreaterThan(0);
    expect(w.betaCharge).not.toHaveBeenCalled();
    expect(w.attempts.all()[0]?.failureBucket).toBe('AMBIGUOUS');
  });
});

describe('the retry handoff, per site (review N6)', () => {
  it('the card public key makes ONE call on a network failure when the transport retries', async () => {
    const fetchMock = vi.fn(async () => Promise.reject(connectRefused()));
    vi.stubGlobal('fetch', fetchMock);
    const send = wrapping();

    expect(await fetchPagbankCardPublicKey({ apiBase: 'https://sandbox.api.example.test', token: 't' })).toBeNull();

    expect(send).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
