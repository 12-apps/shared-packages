import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Worker } from 'node:worker_threads';

import * as Sentry from '@sentry/node';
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
  message?: string;
  exception?: { values?: { value?: string; stacktrace?: { frames?: { filename?: string; function?: string }[] } }[] };
  extra?: Record<string, unknown>;
  request?: { headers?: Record<string, string>; cookies?: unknown };
  breadcrumbs?: { category?: string; message?: string; data?: Record<string, unknown> }[];
  contexts?: { trace?: { data?: Record<string, unknown> }; runtime?: { name?: string; version?: string } };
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

function getOverHttp(url: string, headers: http.OutgoingHttpHeaders = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    // eslint-disable-next-line test-flakiness/no-unmocked-network -- the SDK instruments the real client; the server is on loopback
    const request = http.get(url, { headers }, (response) => {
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
  /** Log an error with the `Error` that caused it, as Winston hands it over. */
  fail(message: string, cause: Error): Promise<void>;
  /** Serve one request with these headers, and log a warning while serving it. */
  receive(headers: http.OutgoingHttpHeaders): Promise<void>;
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

  const warn = (message: string): Promise<void> =>
    new Promise((resolve) => transport.log?.({ level: 'warn', message }, () => resolve()));

  return {
    fail: (message, cause) =>
      new Promise((resolve) => transport.log?.({ level: 'error', message, [Symbol.for('splat')]: [cause] }, () => resolve())),
    async receive(headers) {
      const server = http.createServer((_request, response) => {
        void warn('the request could not be served').then(() => response.end('ok'));
      });
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const { port } = server.address() as AddressInfo;
      await getOverHttp(`http://127.0.0.1:${port}/panel`, headers);
      server.close();
    },
    async call(client, query) {
      const url = `http://127.0.0.1:${providerPort}/order/detail?${query}`;
      if (client === 'node:http') return getOverHttp(url);
      // eslint-disable-next-line test-flakiness/no-unmocked-network -- the SDK instruments the real client; the server is on loopback
      await (await fetch(url)).text();
    },
    warn,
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

/** What a browser sends with a signed-in request; the values that may never leave start with `made-up`. */
export const SIGNED_IN_HEADERS = {
  Cookie: 'app.session_token=made-up-session; visitor=made-up-visitor',
  Authorization: 'Bearer made-up-bearer',
  'Proxy-Authorization': 'Basic made-up-proxy',
  Referer: 'http://127.0.0.1/start?page=2&token=made-up-referer',
  'X-Forwarded-Uri': '/panel?page=2&token=made-up-forwarded',
  'User-Agent': 'loopback-browser/1',
};

/** The request on an event kept what helps and lost every credential. */
export function expectRequestWithoutCredentials(event: SentryEvent): void {
  expect(event.request).not.toHaveProperty('cookies');
  expect(event.request?.headers).toMatchObject({
    cookie: '[redacted]',
    authorization: '[redacted]',
    'proxy-authorization': '[redacted]',
    referer: expect.stringMatching(/^http:\/\/127\.0\.0\.1\/start\?page=2&token=\[redacted/) as string,
    'x-forwarded-uri': expect.stringMatching(/^\/panel\?page=2&token=\[redacted/) as string,
    'user-agent': 'loopback-browser/1',
  });
}

/** Where an event names the parts of it that were left out. */
export const LEFT_OUT = '@12-apps/observability-backend:left_out';

/** An object that no code can read whole: a property beside its secret throws. */
export function unreadable(): Record<string, unknown> {
  return {
    note: 'made-up-note',
    get state(): string {
      throw new Error('not ready');
    },
  };
}

/** A proxy whose every read throws. */
export function revokedProxy(): Record<string, unknown> {
  const { proxy, revoke } = Proxy.revocable<Record<string, unknown>>({ note: 'made-up-note' }, {});
  revoke();
  return proxy;
}

/** Run with values on the scope that every event carries and that may never leave in clear. */
export async function withPrivateScope(run: () => Promise<void> | void): Promise<void> {
  await Sentry.withIsolationScope(async (scope) => {
    scope.setExtra('cpf', 'made-up-extra');
    scope.setUser({ id: 'user-1', email: 'made-up-email' });
    await run();
  });
}
