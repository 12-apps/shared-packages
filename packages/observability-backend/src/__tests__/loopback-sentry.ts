import { once } from 'node:events';
import http from 'node:http';
import { Worker } from 'node:worker_threads';

import { expect, vi } from 'vitest';

import { flushReporter, sentryTransport } from '../index';

/**
 * A provider to call and a Sentry ingest to report to, both on 127.0.0.1, so a
 * suite reads the envelope that really left the process. Every value is made up.
 */

/** One JSON object of an envelope: its header, an item header or an event. */
interface SentryEvent {
  type?: string;
  environment?: string;
  release?: string;
  breadcrumbs?: { data?: Record<string, unknown> }[];
  contexts?: { trace?: { data?: Record<string, unknown> } };
  spans?: { data?: Record<string, unknown> }[];
}

type Client = 'fetch' | 'node:http';

export const CLIENTS: readonly Client[] = ['fetch', 'node:http'];

/** The parameter names today's integrations send a secret under. */
const SECRET_NAMES = ['auth_token', 'client_secret', 'code', 'input_token', 'api_secret', 'token'] as const;

const madeUpSecret = (name: string): string => `made-up-${name.replaceAll('_', '-')}`;

/** Readable parameters around the six secret ones. */
export const SECRET_QUERY = [
  'order_id=1',
  ...SECRET_NAMES.map((name) => `${name}=${madeUpSecret(name)}`),
  'page=2',
].join('&');

function getOverHttp(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // eslint-disable-next-line test-flakiness/no-unmocked-network -- the SDK instruments the real client; the server is on loopback
    const request = http.get(url, (response) => {
      response.resume();
      response.on('end', () => resolve());
    });
    request.on('error', reject);
  });
}

interface Loopback {
  /** Call the provider with this raw query. */
  call(client: Client, query: string): Promise<void>;
  /** Log a warning through the package's own transport, as a host does. */
  warn(message: string): Promise<void>;
  /** The one event of this kind that arrived, and every byte that arrived with it. */
  delivered(type: 'event' | 'transaction'): Promise<{ event: SentryEvent; raw: string }>;
  reset(): void;
  stop(): Promise<void>;
}

/** Start both servers and point `SENTRY_*` at the ingest. */
export async function startLoopback(tracesSampleRate: string): Promise<Loopback> {
  const envelopes: string[] = [];
  const servers = new Worker(new URL('./loopback-servers.mjs', import.meta.url));
  const [{ providerPort, ingestPort }] = (await once(servers, 'message')) as [{ providerPort: number; ingestPort: number }];
  servers.on('message', ({ envelope }: { envelope: string }) => envelopes.push(envelope));
  vi.stubEnv('SENTRY_DSN', `http://loopbackkey@127.0.0.1:${ingestPort}/42`);
  vi.stubEnv('SENTRY_ENVIRONMENT', 'loopback');
  vi.stubEnv('SENTRY_RELEASE', 'loopback-1.0.0');
  vi.stubEnv('SENTRY_TRACES_SAMPLE_RATE', tracesSampleRate);
  const transport = sentryTransport();
  if (!transport) throw new Error('a DSN is set, so the transport must exist');

  const eventsOf = (type: string): { event: SentryEvent; raw: string }[] =>
    envelopes.flatMap((raw) => {
      const [, item, payload] = raw.split('\n');
      const matches = (JSON.parse(item ?? '{}') as { type?: string }).type === type;
      return matches ? [{ event: JSON.parse(payload ?? '{}') as SentryEvent, raw }] : [];
    });

  return {
    async call(client, query) {
      const url = `http://127.0.0.1:${providerPort}/order/detail?${query}`;
      if (client === 'node:http') return getOverHttp(url);
      // eslint-disable-next-line test-flakiness/no-unmocked-network -- the SDK instruments the real client; the server is on loopback
      await (await fetch(url)).text();
    },
    warn: (message) => new Promise((resolve) => transport.log?.({ level: 'warn', message }, () => resolve())),
    async delivered(type) {
      await flushReporter(4000);
      await vi.waitFor(() => expect(eventsOf(type)).toHaveLength(1));
      return eventsOf(type)[0]!;
    },
    reset: () => void envelopes.splice(0),
    async stop() {
      vi.unstubAllEnvs();
      await servers.terminate();
    },
  };
}

/** Every string attribute under this key, wherever the event holds spans or breadcrumbs. */
export function attributeOf(holders: readonly { data?: Record<string, unknown> }[], key: string): string[] {
  return holders.map((holder) => holder.data?.[key]).filter((value): value is string => typeof value === 'string');
}

/** The made-up secrets that this text still holds in clear. */
export const secretsIn = (text: string): string[] => SECRET_NAMES.map(madeUpSecret).filter((secret) => text.includes(secret));

/** One value, whose secret parameters kept their name and lost their value; the others are readable. */
export function expectOneRedacted(values: readonly string[]): void {
  expect(values).toHaveLength(1);
  const value = values[0]!;
  expect(secretsIn(value)).toEqual([]);
  expect(value).toContain('order_id=1');
  expect(value).toContain('page=2');
  for (const name of SECRET_NAMES) expect(value).toMatch(new RegExp(`(?:^|[?&])${name}=\\[redacted`));
}
