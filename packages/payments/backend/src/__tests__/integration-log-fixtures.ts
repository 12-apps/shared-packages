import { vi } from 'vitest';

import type { CredentialStore } from '../core/credential-store';
import type { ExchangeCapture, ExchangeMeta, PaymentsIntegrationLog, PaymentsIntegrationLogSource } from '../core/exchange-log';
import { createPaymentsGateway } from '../core/gateway';
import { defineProviders } from '../core/registry';
import { recordedFetch } from '../core/traffic-recorder';
import type { ProviderName, ResolvedCredentials } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { infinitePayProvider } from '../providers/infinitepay';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_INFINITEPAY_COPY, PT_BR_PAGBANK_COPY } from '../providers/pt-BR';

/**
 * The FUT-572 integration-log tests' shared world: a stub of the recorder port
 * that keeps what it is handed, a `fetch` stub answering real `Response`s, and
 * the real gateway over the real PagBank and InfinitePay adapters.
 */

interface Recorded {
  direction: 'outbound' | 'inbound';
  meta: ExchangeMeta;
  capture: ExchangeCapture;
}

export function stubLog(): PaymentsIntegrationLog & { records: Recorded[] } {
  const records: Recorded[] = [];
  return {
    records,
    recordExchange: (meta, capture) => records.push({ direction: 'outbound', meta, capture }),
    recordInbound: (meta, capture) => records.push({ direction: 'inbound', meta, capture }),
  };
}

/** What a recorder whose every sink is down looks like from here: it throws. */
export const brokenLog: PaymentsIntegrationLog = {
  recordExchange: () => {
    throw new Error('every sink is down');
  },
  recordInbound: () => {
    throw new Error('every sink is down');
  },
};

/** The timeline a database reader would answer for one correlation id. */
export function timeline(records: readonly Recorded[], kind: string, value: string): Recorded[] {
  return records.filter((record) => record.meta.correlation?.[kind] === value);
}

type Route = (url: string, init: RequestInit) => { status: number; body: unknown } | undefined;

export function stubFetch(route: Route): string[] {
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

export const PAGBANK: ResolvedCredentials = { environment: 'PRODUCTION', fields: { token: 'pagbank-secret-token-123', webhookToken: 'wh-secret' } };
export const INFINITEPAY: ResolvedCredentials = { environment: 'PRODUCTION', fields: { handle: '$minhaloja' } };
const CREDS: Record<string, ResolvedCredentials> = { pagbank: PAGBANK, infinitepay: INFINITEPAY };

export function chainOf(chain: ProviderName[]): CredentialStore {
  return {
    providerChain: async () => chain,
    defaultProvider: async () => chain[0] ?? null,
    getCredentials: async (_merchant, provider) => CREDS[provider] ?? null,
  };
}

export function world(integrationLog?: PaymentsIntegrationLogSource) {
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
export const pagbankDownInfinitePayUp: Route = (url, init) => {
  if (url.includes('pagseguro') && url.includes('/orders?reference_id=')) return { status: 200, body: { orders: [] } };
  if (url.includes('pagseguro') && init.method === 'POST') return { status: 500, body: { error_messages: [{ code: 'internal' }] } };
  if (url.endsWith('/links')) return { status: 200, body: { url: 'https://checkout.infinitepay.io/abc', slug: 'sl-1' } };
  return undefined;
};

/** One wire call to a host nobody answers but the `fetch` stub: what a hand-built adapter's operation does. */
export function wire(path: string, method = 'POST'): Promise<Response> {
  return recordedFetch(`https://api.example.test/${path}`, { method });
}

/** Every record of one operation. */
export function ofOperation(records: readonly Recorded[], operation: string): Recorded[] {
  return records.filter((record) => record.meta.operation === operation);
}
