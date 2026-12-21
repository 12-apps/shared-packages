/* eslint-disable test-flakiness/no-test-isolation --
 * the SDK initialises once per process, so its loopback ingest is shared by
 * design; `beforeEach` empties it and the breadcrumbs before every case. */
import * as Sentry from '@sentry/node';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { attributeOf, CLIENTS, expectOneRedacted, secretsIn, SECRET_QUERY, startLoopback } from './loopback-sentry';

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
});
