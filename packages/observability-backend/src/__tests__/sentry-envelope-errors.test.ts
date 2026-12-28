/* eslint-disable test-flakiness/no-test-isolation --
 * the SDK initialises once per process, so its loopback ingest is shared by
 * design; `beforeEach` empties it and the breadcrumbs before every case. */
import * as Sentry from '@sentry/node';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  attributeOf,
  CLIENTS,
  expectOneRedacted,
  expectRequestWithoutCredentials,
  LEFT_OUT,
  revokedProxy,
  secretsIn,
  SECRET_QUERY,
  SIGNED_IN_HEADERS,
  startLoopback,
  unreadable,
  withPrivateScope,
} from './loopback-sentry';

/**
 * Unit (FUT-7893): an error event carries a breadcrumb for each outgoing call,
 * with the call's raw query in `http.query`. Read here from the envelope that
 * reached a loopback ingest, with tracing at its default of 0.
 */

const loopback = await startLoopback('0');

afterAll(() => loopback.stop());

beforeEach(() => {
  Sentry.getIsolationScope().clearBreadcrumbs();
  loopback.reset();
});

describe('an error event after an outgoing call, with traces at 0', () => {
  it.each(CLIENTS)('redacts the secrets in the breadcrumb of a %s call', async (client) => {
    await loopback.call(client, SECRET_QUERY);
    await loopback.warn('the provider refused the call');

    const { event, raw } = await loopback.delivered('event');

    expectOneRedacted(attributeOf(event.breadcrumbs ?? [], 'http.query'));
    expect(secretsIn(raw)).toEqual([]);
  });

  it.each(CLIENTS)('redacts an encoded name and an encoded value of a %s call', async (client) => {
    await loopback.call(client, 'order_id=1&auth%5Ftoken=made%2Dup%2Fencoded');
    await loopback.warn('the provider refused the call');

    const { event, raw } = await loopback.delivered('event');

    expect(attributeOf(event.breadcrumbs ?? [], 'http.query')).toEqual([
      expect.stringMatching(/^\?order_id=1&auth%5Ftoken=\[redacted[^&]*\]$/),
    ]);
    expect(raw).not.toMatch(/made(?:%2D|-)up/);
  });

  it.each(CLIENTS)('still delivers the event when the query of a %s call is malformed', async (client) => {
    await loopback.call(client, 'order_id=1&auth%5Ftoke%6E%ZZ=made-up-token');
    await loopback.warn('the provider refused the call');

    const { event, raw } = await loopback.delivered('event');

    expect(attributeOf(event.breadcrumbs ?? [], 'http.query')).toEqual(['?[redacted]']);
    expect(secretsIn(raw)).toEqual([]);
  });

  it("redacts a query inside a breadcrumb's url, which the SDK strips today", async () => {
    Sentry.addBreadcrumb({ category: 'http', data: { url: `http://127.0.0.1/order/detail?${SECRET_QUERY}` } });
    await loopback.warn('the provider refused the call');

    const { event, raw } = await loopback.delivered('event');

    expectOneRedacted(attributeOf(event.breadcrumbs ?? [], 'url'));
    expect(secretsIn(raw)).toEqual([]);
  });

  it("never walks the SDK's own metadata, where a getter may throw and drop the event", async () => {
    const broken = {
      get state(): string {
        throw new Error('not ready');
      },
    };
    await Sentry.withIsolationScope(async (scope) => {
      scope.setSDKProcessingMetadata({ host: { client: { broken } } });
      await loopback.warn('the provider refused the call');
    });

    const { event } = await loopback.delivered('event');

    expect(event).toMatchObject({ message: 'the provider refused the call' });
  });

  it('keeps the environment and the release', async () => {
    await loopback.warn('the provider refused the call');

    const { event } = await loopback.delivered('event');

    expect(event).toMatchObject({ environment: 'loopback', release: 'loopback-1.0.0' });
  });

  it.each(CLIENTS)("redacts the breadcrumb of a %s call on the SDK's own report of a broken processor", async (client) => {
    await loopback.call(client, SECRET_QUERY);
    await Sentry.withScope(async (scope) => {
      scope.addEventProcessor(() => {
        throw new Error('the processor broke');
      });
      await loopback.warn('the provider refused the call');
    });

    const { event, raw } = await loopback.delivered('event');

    expect(event.exception?.values?.[0]?.value).toBe('the processor broke');
    expectOneRedacted(attributeOf(event.breadcrumbs ?? [], 'http.query'));
    expect(secretsIn(raw)).toEqual([]);
  });

  it("reports the secret's own length, though a breadcrumb is redacted twice", async () => {
    await loopback.call('fetch', 'order_id=1&auth_token=made-up-token');
    await loopback.warn('the provider refused the call');

    const { event } = await loopback.delivered('event');

    expect(attributeOf(event.breadcrumbs ?? [], 'http.query')).toEqual(['?order_id=1&auth_token=[redacted:secret:len=13]']);
  });

  it('never walks a live object in a breadcrumb, where a getter may throw in the host', () => {
    const logged = {
      nested: {
        get state(): string {
          throw new Error('not ready');
        },
      },
    };

    expect(() => Sentry.addBreadcrumb({ category: 'console', data: { arguments: [logged] } })).not.toThrow();
  });

  it.each([
    ['a getter that throws', unreadable],
    ['a revoked proxy', revokedProxy],
  ])('keeps a breadcrumb whose data is %s, without the data and without a throw in the host', async (_case, data) => {
    expect(() => Sentry.addBreadcrumb({ category: 'host', message: 'before the call', data: data() })).not.toThrow();
    await loopback.warn('the provider refused the call');

    const { event, raw } = await loopback.delivered('event');

    expect(event.message).toBe('the provider refused the call');
    expect(event.breadcrumbs).toEqual([
      expect.objectContaining({ category: 'host', message: 'before the call', data: { unreadable: true } }),
    ]);
    expect(raw).not.toContain('made-up');
  });

  it('delivers the event without the part it cannot read, names that part, and sends nothing in clear', async () => {
    await withPrivateScope(async () => {
      Sentry.getIsolationScope().addEventProcessor((event) => ({ ...event, request: { method: 'GET', data: unreadable() } }));
      await loopback.warn('the provider refused the call');
    });

    const { event, raw } = await loopback.delivered('event');

    expect(event.message).toBe('the provider refused the call');
    expect(event).not.toHaveProperty('request');
    expect(event.extra).toEqual({ cpf: '[redacted]', [LEFT_OUT]: ['request'] });
    expect(raw).not.toContain('made-up');
    expect(raw).not.toContain('not ready');
  });

  it("names each part left out, beside the host's own extras", async () => {
    await Sentry.withIsolationScope(async (scope) => {
      scope.setExtras({ left_out: 'of the host', unreadable: 'of the host' });
      scope.addEventProcessor((event) => Object.assign(event, { request: unreadable(), tags: unreadable() }));
      await loopback.warn('the provider refused the call');
    });

    const { event } = await loopback.delivered('event');

    expect(event.extra).toMatchObject({ left_out: 'of the host', unreadable: 'of the host' });
    expect(new Set(event.extra?.[LEFT_OUT] as string[])).toEqual(new Set(['request', 'tags']));
    expect(Object.keys(event.extra ?? {})).toHaveLength(3);
  });

  it('names the extras themselves when they are the part it cannot read', () => {
    // On the installed hook: the SDK makes the extras plain before it, so only a fault in the scrubber gets here.
    const beforeSend = Sentry.getClient()?.getOptions().beforeSend;

    expect(beforeSend?.({ type: undefined, extra: unreadable() }, {})).toEqual({ extra: { [LEFT_OUT]: ['extra'] } });
  });

  it('delivers a logged error with its value, its frames and the runtime, and names no part left out', async () => {
    await loopback.fail('the order could not be read', new Error('the lamp is wet'));

    const { event } = await loopback.delivered('event');
    const thrown = event.exception?.values?.[0];

    expect(thrown?.value).toBe('the lamp is wet');
    expect(thrown?.stacktrace?.frames?.at(-1)?.filename).toContain('sentry-envelope-errors.test.ts');
    expect(event.contexts?.runtime).toEqual({ name: 'node', version: process.version });
    expect(event).not.toHaveProperty('request');
    expect(event.extra).toEqual({ log: 'the order could not be read' });
  });

  it('sends no cookie and no credential header of the request being served', async () => {
    await loopback.receive(SIGNED_IN_HEADERS);

    const { event, raw } = await loopback.delivered('event');

    expectRequestWithoutCredentials(event);
    expect(raw).not.toContain('made-up');
  });
});
