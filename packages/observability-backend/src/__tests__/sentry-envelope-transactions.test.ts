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
  secretsIn,
  SECRET_QUERY,
  SIGNED_IN_HEADERS,
  startLoopback,
  unreadable,
  withPrivateScope,
} from './loopback-sentry';

/**
 * Unit (FUT-7893): with tracing on, each outgoing call is also a span whose
 * attributes hold the full URL. Sentry does not run `beforeSend` for a
 * transaction, so it needs the same redaction through its own hook.
 */

const loopback = await startLoopback('1');

afterAll(() => loopback.stop());

beforeEach(() => {
  Sentry.getIsolationScope().clearBreadcrumbs();
  loopback.reset();
});

/** The attributes each client's span is known to hold a query in. */
const SPAN_KEYS = {
  fetch: ['url.full', 'url.query', 'http.query'],
  'node:http': ['url.full', 'http.query', 'http.url', 'http.target'],
} as const;

describe('a transaction with an outgoing call, with traces at 1', () => {
  it.each(CLIENTS)('redacts the secrets of a %s call made inside a span', async (client) => {
    await Sentry.startSpan({ name: 'sync orders' }, () => loopback.call(client, SECRET_QUERY));

    const { event, raw } = await loopback.delivered('transaction');

    for (const key of SPAN_KEYS[client]) {
      expectOneRedacted(attributeOf(event.spans ?? [], key));
    }
    expectOneRedacted(attributeOf(event.breadcrumbs ?? [], 'http.query'));
    expect(secretsIn(raw)).toEqual([]);
  });

  it('redacts the root span, whose attributes leave on the trace context', async () => {
    const attributes = Object.fromEntries(
      ['url.full', 'http.url', 'http.target'].map((key) => [key, `http://127.0.0.1/orders?${SECRET_QUERY}`]),
    );

    Sentry.startSpan({ name: 'sync orders', attributes: { ...attributes, 'url.query': SECRET_QUERY } }, () => undefined);

    const { event, raw } = await loopback.delivered('transaction');
    const root = [event.contexts?.trace ?? {}];
    for (const key of [...Object.keys(attributes), 'url.query']) {
      expectOneRedacted(attributeOf(root, key));
    }
    expect(secretsIn(raw)).toEqual([]);
  });

  it.each(CLIENTS)('redacts the breadcrumb of an error raised beside a %s call', async (client) => {
    await loopback.call(client, SECRET_QUERY);
    await loopback.warn('the provider refused the call');

    const { event, raw } = await loopback.delivered('event');

    expectOneRedacted(attributeOf(event.breadcrumbs ?? [], 'http.query'));
    expect(secretsIn(raw)).toEqual([]);
  });

  it.each(CLIENTS)('still delivers the transaction when the query of a %s call is malformed', async (client) => {
    await Sentry.startSpan({ name: 'sync orders' }, () =>
      loopback.call(client, 'order_id=1&auth%5Ftoke%6E%ZZ=made-up-token'),
    );

    const { event, raw } = await loopback.delivered('transaction');

    expect(attributeOf(event.spans ?? [], 'url.full')).toEqual([expect.stringMatching(/\/order\/detail\?\[redacted\]$/)]);
    expect(secretsIn(raw)).toEqual([]);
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

  it('delivers the transaction without the part it cannot read, names that part, and sends nothing in clear', async () => {
    await withPrivateScope(() => {
      Sentry.getIsolationScope().addEventProcessor((event) => ({ ...event, request: { method: 'GET', data: unreadable() } }));
      Sentry.startSpan({ name: 'sync orders' }, () => undefined);
    });

    const { event, raw } = await loopback.delivered('transaction');

    expect(event).not.toHaveProperty('request');
    expect(event.extra).toEqual({ cpf: '[redacted]', [LEFT_OUT]: ['request'] });
    expect(raw).not.toContain('made-up');
    expect(raw).not.toContain('not ready');
  });

  it('delivers the runtime of a transaction, and names no part left out', async () => {
    Sentry.startSpan({ name: 'sync orders' }, () => undefined);

    const { event } = await loopback.delivered('transaction');

    expect(event.contexts?.runtime).toEqual({ name: 'node', version: process.version });
    expect(event).not.toHaveProperty('extra');
  });

  it('sends no cookie and no credential header of the request being served', async () => {
    await loopback.receive(SIGNED_IN_HEADERS);

    const { event, raw } = await loopback.delivered('event');

    expectRequestWithoutCredentials(event);
    const transaction = await loopback.delivered('transaction');
    expectRequestWithoutCredentials(transaction.event);
    const root = [transaction.event.contexts?.trace ?? {}];
    expect(attributeOf(root, 'http.request.header.cookie.visitor')).toEqual(['[redacted]']);
    expect(attributeOf(root, 'http.request.header.referer')).toEqual([expect.stringMatching(/\?page=2&token=\[redacted/)]);
    expect(attributeOf(root, 'http.request.header.user_agent')).toEqual(['loopback-browser/1']);
    expect(transaction.raw).not.toContain('made-up');
    expect(raw).not.toContain('made-up');
  });
});
