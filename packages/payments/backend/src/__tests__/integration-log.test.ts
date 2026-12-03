import { afterEach, describe, expect, it, vi } from 'vitest';

import { createSettingsService } from '../config/service';
import type { CredentialStore } from '../core/credential-store';
import { inActivationExchange, withIntegrationLog } from '../core/exchange-adapters';
import type { ExchangeCapture, ExchangeMeta, PaymentsIntegrationLog } from '../core/exchange-log';
import { recordPaymentExchanges } from '../core/exchange-log';
import { createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import { recordedFetch } from '../core/traffic-recorder';
import type { ProviderName, ResolvedCredentials } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryProviderConfigStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { recordTraffic } from '../platform/evidence/record';
import { infinitePayProvider } from '../providers/infinitepay';
import { pagbankProvider } from '../providers/pagbank';
import { legacyNotificationKnown } from '../providers/pagbank-legacy-notifications';
import { PT_BR_INFINITEPAY_COPY, PT_BR_PAGBANK_COPY } from '../providers/pt-BR';
import { TENANT, pixInput } from './fixtures';

/**
 * FUT-572: every provider exchange reaches the host's integration-log
 * recorder, correlated to the payment, and recording can never fail a charge.
 * The REAL gateway and the REAL PagBank and InfinitePay adapters run; only
 * `fetch` is stubbed, with real `Response` objects, and the recorder is a stub
 * of the port that keeps what it is handed (redaction is the recorder's, and
 * `@12-apps/integration-log` is not a dependency this package may take).
 */

interface Recorded {
  direction: 'outbound' | 'inbound';
  meta: ExchangeMeta;
  capture: ExchangeCapture;
}

function stubLog(): PaymentsIntegrationLog & { records: Recorded[] } {
  const records: Recorded[] = [];
  return {
    records,
    recordExchange: (meta, capture) => records.push({ direction: 'outbound', meta, capture }),
    recordInbound: (meta, capture) => records.push({ direction: 'inbound', meta, capture }),
  };
}

/** What a recorder whose every sink is down looks like from here: it throws. */
const brokenLog: PaymentsIntegrationLog = {
  recordExchange: () => {
    throw new Error('every sink is down');
  },
  recordInbound: () => {
    throw new Error('every sink is down');
  },
};

/** The timeline a database reader would answer for one correlation id. */
function timeline(records: readonly Recorded[], kind: string, value: string): Recorded[] {
  return records.filter((record) => record.meta.correlation?.[kind] === value);
}

type Route = (url: string, init: RequestInit) => { status: number; body: unknown } | undefined;

function stubFetch(route: Route): string[] {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    urls.push(url);
    const answer = route(url, init) ?? { status: 404, body: { error: 'not routed' } };
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    });
  });
  return urls;
}

const PAGBANK: ResolvedCredentials = { environment: 'PRODUCTION', fields: { token: 'pagbank-secret-token-123', webhookToken: 'wh-secret' } };
const INFINITEPAY: ResolvedCredentials = { environment: 'PRODUCTION', fields: { handle: '$minhaloja' } };
const CREDS: Record<string, ResolvedCredentials> = { pagbank: PAGBANK, infinitepay: INFINITEPAY };

function chainOf(chain: ProviderName[]): CredentialStore {
  return {
    providerChain: async () => chain,
    defaultProvider: async () => chain[0] ?? null,
    getCredentials: async (_merchant, provider) => CREDS[provider] ?? null,
  };
}

function world(integrationLog?: PaymentsIntegrationLog) {
  const providers = defineProviders({
    pagbank: pagbankProvider(PT_BR_PAGBANK_COPY),
    infinitepay: infinitePayProvider(PT_BR_INFINITEPAY_COPY),
  } as const);
  const observed: string[] = [];
  const gateway = createPaymentsGateway({
    providers,
    credentials: chainOf(['pagbank', 'infinitepay']),
    charges: createMemoryChargeStore(),
    webhooks: createMemoryWebhookInbox(),
    attempts: createMemoryAttemptLedger(),
    webhookObserver: { refused: (provider, reason) => observed.push(`refused ${provider}: ${reason}`) },
    ...(integrationLog ? { integrationLog } : {}),
  });
  return { gateway, providers, observed };
}

/** PagBank answers the create with a 500 and the probe with no order; InfinitePay creates a link. */
const pagbankDownInfinitePayUp: Route = (url, init) => {
  if (url.includes('pagseguro') && url.includes('/orders?reference_id=')) return { status: 200, body: { orders: [] } };
  if (url.includes('pagseguro') && init.method === 'POST') return { status: 500, body: { error_messages: [{ code: 'internal' }] } };
  if (url.endsWith('/links')) return { status: 200, body: { url: 'https://checkout.infinitepay.io/abc', slug: 'sl-1' } };
  return undefined;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('integration log: a failing walk across two providers', () => {
  it('is ONE timeline by order reference, covering both attempts, numbered and tenant-scoped', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const log = stubLog();
    const walkWorld = world(log);

    const stored = await walkWorld.gateway.charge(TENANT, { ...pixInput('order-walk-1'), idempotencyKey: 'idem-walk-1' });
    expect(stored.snapshot.provider).toBe('infinitepay');

    await vi.waitFor(() => expect(timeline(log.records, 'order', 'order-walk-1')).toHaveLength(3));
    const steps = timeline(log.records, 'order', 'order-walk-1').map(({ meta, capture }) => ({
      integration: meta.integration,
      operation: meta.operation,
      attempt: meta.attempt,
      tenantId: meta.tenantId,
      status: capture.response?.status,
    }));
    expect(steps).toEqual(
      expect.arrayContaining([
        { integration: 'pagbank', operation: 'charge.create', attempt: 1, tenantId: 'tenant-1', status: 500 },
        { integration: 'pagbank', operation: 'charge.probe', attempt: 1, tenantId: 'tenant-1', status: 200 },
        { integration: 'infinitepay', operation: 'charge.create', attempt: 2, tenantId: 'tenant-1', status: 200 },
      ]),
    );
    // Every record of the walk carries its idempotency key too, and the
    // successful create carries the charge id its ANSWER minted.
    const creates = log.records.filter((record) => record.meta.operation === 'charge.create');
    expect(creates.every((record) => record.meta.correlation?.['idempotency'] === 'idem-walk-1')).toBe(true);
    const won = creates.find((record) => record.meta.integration === 'infinitepay');
    expect(won?.meta.correlation?.['charge']).toBe(stored.snapshot.providerChargeId);
  });

  it('keeps the request/response PAIR of the failed attempt: method, url, body sent, status and body received', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const log = stubLog();
    await world(log).gateway.charge(TENANT, pixInput('order-walk-2'));

    await vi.waitFor(() => expect(timeline(log.records, 'order', 'order-walk-2')).toHaveLength(3));
    const failed = log.records.find((record) => record.meta.integration === 'pagbank' && record.meta.operation === 'charge.create');
    expect(failed?.capture.request).toMatchObject({ method: 'POST', url: expect.stringContaining('/orders') });
    expect(JSON.parse(String(failed?.capture.request?.body))).toMatchObject({ reference_id: 'order-walk-2' });
    expect(failed?.capture.response?.status).toBe(500);
    expect(String(failed?.capture.response?.body)).toContain('internal');
  });

  it('records a refresh under the charge id, so the timeline by charge joins the create', async () => {
    stubFetch((address, init) => {
      if (address.endsWith('/links')) return { status: 200, body: { url: 'https://checkout.infinitepay.io/abc' } };
      if (address.endsWith('/payment_check')) return { status: 200, body: { success: true, paid: true, amount: 12_50, paid_amount: 12_50 } };
      return pagbankDownInfinitePayUp(address, init);
    });
    const log = stubLog();
    const refreshWorld = world(log);
    const stored = await refreshWorld.gateway.charge(TENANT, pixInput('order-refresh-1'), { provider: 'infinitepay' });
    await refreshWorld.gateway.refreshCharge(TENANT, 'infinitepay', stored.providerChargeId);

    await vi.waitFor(() => expect(timeline(log.records, 'charge', stored.providerChargeId).length).toBeGreaterThanOrEqual(2));
    const operations = timeline(log.records, 'charge', stored.providerChargeId).map((record) => record.meta.operation);
    expect(operations).toEqual(expect.arrayContaining(['charge.create', 'charge.refresh']));
  });
});

describe('integration log: credential verify', () => {
  it('records a REJECTED probe with its request/response pair, under the tenant', async () => {
    stubFetch((address) => (address.includes('verify-credentials-probe') ? { status: 401, body: { error_messages: [{ code: 'UNAUTHORIZED' }] } } : undefined));
    const log = stubLog();
    const configStore = createMemoryProviderConfigStore();
    const providers = withIntegrationLog(defineProviders({ pagbank: pagbankProvider(PT_BR_PAGBANK_COPY) } as const), log);
    const settings = createSettingsService(providers, configStore);
    await settings.saveCredentials(TENANT, 'pagbank', { environment: 'PRODUCTION', fields: { token: 'pagbank-secret-token-123' } });

    const verified = await settings.verify(TENANT, 'pagbank');
    expect(verified.probe.ok).toBe(false);

    await vi.waitFor(() => expect(log.records.some((record) => record.meta.operation === 'credential.verify')).toBe(true));
    const probe = log.records.find((record) => record.meta.operation === 'credential.verify');
    expect(probe?.meta).toMatchObject({ integration: 'pagbank', tenantId: 'tenant-1' });
    expect(probe?.capture.request).toMatchObject({ method: 'GET', url: expect.stringContaining('verify-credentials-probe') });
    expect(probe?.capture.response?.status).toBe(401);
    expect(String(probe?.capture.response?.body)).toContain('UNAUTHORIZED');
  });
});

describe('integration log: best-effort', () => {
  it('every sink down (a recorder that throws): the walk ends exactly as it does with no recorder', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const unlogged = await world().gateway.charge(TENANT, pixInput('order-broken-1'));
    stubFetch(pagbankDownInfinitePayUp);
    const logged = await world(brokenLog).gateway.charge(TENANT, pixInput('order-broken-1'));
    expect(logged.snapshot).toEqual(unlogged.snapshot);
    expect(logged.provider).toBe('infinitepay');
  });

  it('a recorder that never returns from its sinks holds nothing up', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const pending = new Promise<void>(() => undefined);
    const hanging = {
      recordExchange: () => pending,
      recordInbound: () => pending,
    } as unknown as PaymentsIntegrationLog;
    await expect(world(hanging).gateway.charge(TENANT, pixInput('order-hang-1'))).resolves.toMatchObject({ provider: 'infinitepay' });
  });

  it('an adapter response with no clone() (a hand-built stub) is still returned untouched', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, statusText: '', text: async () => JSON.stringify({ url: 'https://checkout.infinitepay.io/x' }) }));
    const log = stubLog();
    const stored = await world(log).gateway.charge(TENANT, pixInput('order-noclone-1'), { provider: 'infinitepay' });
    expect(stored.snapshot.hostedCheckoutUrl).toBe('https://checkout.infinitepay.io/x');
    await vi.waitFor(() => expect(timeline(log.records, 'order', 'order-noclone-1')).toHaveLength(1));
  });
});

describe('integration log: what leaves the package', () => {
  it('hands the recorder credentials only where its base redaction names them, and never in an id', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const log = stubLog();
    await world(log).gateway.charge(TENANT, pixInput('order-secret-1'));
    await vi.waitFor(() => expect(timeline(log.records, 'order', 'order-secret-1')).toHaveLength(3));

    for (const record of log.records) {
      // Correlation ids are stored UNREDACTED (they are what the timeline is
      // searched by): no credential, e-mail or tax id may be one.
      const ids = JSON.stringify(record.meta);
      for (const secret of ['pagbank-secret-token-123', 'ana@example.com', '12345678909', 'minhaloja']) {
        expect(ids).not.toContain(secret);
      }
      // The PagBank token travels in the Authorization header only — a
      // header every recorder redacts by name.
      const { headers, url, body } = record.capture.request ?? {};
      expect(String(url)).not.toContain('pagbank-secret-token-123');
      expect(String(body ?? '')).not.toContain('pagbank-secret-token-123');
      const carrying = Object.entries(headers ?? {}).filter(([, value]) => value.includes('pagbank-secret-token-123'));
      expect(carrying.map(([name]) => name).every((name) => name === 'authorization')).toBe(true);
    }
  });

  it('records the legacy notification lookup without its answer (the buyer record)', async () => {
    vi.stubGlobal('fetch', async () => new Response('<transaction><code>T1</code><sender><email>a@b.c</email></sender></transaction>', { status: 200, headers: { 'content-type': 'application/xml' } }));
    const log = stubLog();
    await recordPaymentExchanges(log, () => legacyNotificationKnown('NC-1', { environment: 'PRODUCTION', fields: { email: 'seller@example.com', token: 'legacy-token' } }), { integration: 'pagbank', operation: 'webhook.verify' });

    await vi.waitFor(() => expect(log.records).toHaveLength(1));
    expect(log.records[0]?.meta).toMatchObject({ integration: 'pagbank', operation: 'webhook.verify' });
    expect(log.records[0]?.capture.response).toEqual({ status: 200, headers: { 'content-type': 'application/xml' } });
  });
});

describe('integration log: inbound deliveries', () => {
  const delivery = (body: Record<string, unknown>) => ({ provider: 'infinitepay', rawBody: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

  it('records an ACCEPTED delivery with its order, and the payment_check it made as webhook.verify', async () => {
    stubFetch((address) => (address.endsWith('/payment_check') ? { status: 200, body: { success: true, paid: true, amount: 12_50 } } : undefined));
    const log = stubLog();
    await world(log).gateway.handleWebhook(TENANT, delivery({ order_nsu: 'order-hook-1', transaction_nsu: 'tx-1', slug: 'sl', invoice_slug: 'sl' }));

    await vi.waitFor(() => expect(log.records.some((record) => record.direction === 'inbound')).toBe(true));
    const inbound = log.records.find((record) => record.direction === 'inbound');
    expect(inbound?.meta).toMatchObject({ integration: 'infinitepay', operation: 'webhook.delivery', tenantId: 'tenant-1' });
    expect(inbound?.capture.request?.body).toContain('order-hook-1');
    expect(inbound?.capture.response?.status).toBe(200);
    expect(inbound?.capture.error).toBeUndefined();
    await vi.waitFor(() => expect(log.records.some((record) => record.meta.operation === 'webhook.verify')).toBe(true));
  });

  it('records a REFUSED delivery as refused, and the host observer still hears it', async () => {
    stubFetch((address) => (address.endsWith('/payment_check') ? { status: 200, body: { success: false, paid: false } } : undefined));
    const log = stubLog();
    const refusing = world(log);
    await expect(refusing.gateway.handleWebhook(TENANT, delivery({ order_nsu: 'order-hook-2', paid: true }))).rejects.toThrow();

    const inbound = log.records.find((record) => record.direction === 'inbound');
    expect(inbound?.capture.outcome).toBe('refused');
    expect(inbound?.capture.error).toBeDefined();
    expect(refusing.observed).toHaveLength(1);
  });

  it('a recorder that throws on a delivery changes nothing about the answer', async () => {
    stubFetch((address) => (address.endsWith('/payment_check') ? { status: 200, body: { success: false, paid: false } } : undefined));
    const plain = world();
    const broken = world(brokenLog);
    const reasonOf = async (run: Promise<unknown>) => run.then(() => 'accepted', (error: unknown) => String(error));
    expect(await reasonOf(broken.gateway.handleWebhook(TENANT, delivery({ order_nsu: 'order-hook-3' })))).toBe(
      await reasonOf(plain.gateway.handleWebhook(TENANT, delivery({ order_nsu: 'order-hook-3' }))),
    );
    expect(broken.observed).toEqual(plain.observed);
  });
});

describe('integration log: the homologação traffic recorder keeps working beside it', () => {
  it('a recorded run returns the same calls, and the log still gets its own record', async () => {
    stubFetch((address) => (address.endsWith('/links') ? { status: 200, body: { url: 'https://checkout.infinitepay.io/abc' } } : undefined));
    const log = stubLog();
    const adapter = withIntegrationLog(defineProviders({ infinitepay: infinitePayProvider(PT_BR_INFINITEPAY_COPY) } as const), log).get('infinitepay');

    const outcome = await recordTraffic(() => adapter.createCharge(pixInput('order-traffic-1'), INFINITEPAY));
    expect(outcome.ok).toBe(true);
    expect(outcome.calls).toHaveLength(1);
    expect(outcome.calls[0]).toMatchObject({ method: 'POST', status: 200, url: 'https://api.checkout.infinitepay.io/links' });
    await vi.waitFor(() => expect(timeline(log.records, 'order', 'order-traffic-1')).toHaveLength(1));
  });
});

describe('integration log: naming', () => {
  it('an activation step is named under activation.*', async () => {
    stubFetch((address) => (address.endsWith('/links') ? { status: 200, body: { url: 'https://checkout.infinitepay.io/abc' } } : undefined));
    const log = stubLog();
    const adapter = withIntegrationLog(defineProviders({ infinitepay: infinitePayProvider(PT_BR_INFINITEPAY_COPY) } as const), log).get('infinitepay');

    await inActivationExchange(TENANT, () => adapter.createCharge(pixInput('order-activation-1'), INFINITEPAY));
    await vi.waitFor(() => expect(log.records).toHaveLength(1));
    expect(log.records[0]?.meta).toMatchObject({ operation: 'activation.charge.create', tenantId: 'tenant-1' });
  });

  it('a wire call an adapter leaves running after it returns is still recorded, under its ids', async () => {
    stubFetch(() => ({ status: 200, body: {} }));
    const log = stubLog();
    const lingering = {
      name: 'lingering',
      createCharge: async (input: { reference: string }) => {
        queueMicrotask(() => void recordedFetch('https://api.example.test/late', { method: 'POST' }));
        return { provider: 'lingering', providerChargeId: 'ch-late', reference: input.reference };
      },
    } as unknown as PaymentProviderAdapter;
    const adapter = withIntegrationLog(defineProviders({ lingering } as const), log).get('lingering');

    await adapter.createCharge(pixInput('order-late-1'), INFINITEPAY);
    await vi.waitFor(() => expect(timeline(log.records, 'order', 'order-late-1')).toHaveLength(1));
    expect(log.records[0]?.meta).toMatchObject({ integration: 'lingering', operation: 'charge.create' });
  });

  it('wrapping a registry twice records each exchange once', async () => {
    stubFetch((address) => (address.endsWith('/links') ? { status: 200, body: { url: 'https://checkout.infinitepay.io/abc' } } : undefined));
    const log = stubLog();
    const once = withIntegrationLog(defineProviders({ infinitepay: infinitePayProvider(PT_BR_INFINITEPAY_COPY) } as const), log);
    expect(withIntegrationLog(once, log).get('infinitepay')).toBe(once.get('infinitepay'));
    const twiceGateway = createPaymentsGateway({
      providers: once,
      credentials: chainOf(['infinitepay']),
      charges: createMemoryChargeStore(),
      webhooks: createMemoryWebhookInbox(),
      attempts: createMemoryAttemptLedger(),
      integrationLog: log,
    });
    await twiceGateway.charge(TENANT, pixInput('order-twice-1'));
    await vi.waitFor(() => expect(timeline(log.records, 'order', 'order-twice-1')).toHaveLength(1));
  });
});
