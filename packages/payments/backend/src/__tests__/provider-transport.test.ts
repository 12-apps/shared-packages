import { afterEach, describe, expect, it, vi } from 'vitest';

import { recordPaymentExchanges, type PaymentsIntegrationLog } from '../core/exchange-log';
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
