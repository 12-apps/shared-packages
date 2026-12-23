import { afterEach, describe, expect, it, vi } from 'vitest';

import { flushReporter, scrub, sentryEnabled, sentryTransport } from '../index';

/**
 * Unit (FUT-716): what the error reporter is allowed to send, and when it
 * exists at all.
 *
 * Both halves are safety properties rather than features. Reporting that
 * cannot be switched off would have a test suite's deliberate failures filling
 * an issue tracker and a dev machine talking to a third party; reporting that
 * forwards whatever it was handed would ship the buyer's name, e-mail and tax
 * id along with the error that mentioned them — which is a real payload in this
 * codebase, not a hypothetical one (`ProviderRequestError` retains the
 * provider's parsed response body).
 */

// `vi.unstubAllEnvs` rather than deleting the key by hand: mutating
// `process.env` directly leaks into whatever runs next in the same worker,
// which is exactly the flakiness the gate refuses.
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('reporting is OFF unless a DSN is configured', () => {
  it('is disabled, and installs no transport, with no DSN', () => {
    expect(sentryEnabled()).toBe(false);
    expect(sentryTransport()).toBeNull();
  });

  it('an empty DSN counts as absent — not as "configured with nothing"', () => {
    vi.stubEnv('SENTRY_DSN', '');

    expect(sentryEnabled()).toBe(false);
    expect(sentryTransport()).toBeNull();
  });
});

describe('scrub — what may never leave the process', () => {
  it('redacts the buyer fields a provider payload carries', () => {
    // The exact shape a PagBank rejection comes back as.
    const event = {
      message: 'order creation failed',
      customer: { name: 'Ana Souza', email: 'ana@example.com', taxId: '529.982.247-25' },
    };

    expect(scrub(event)).toEqual({
      message: 'order creation failed',
      customer: '[redacted]',
    });
  });

  it('reaches PII nested inside an arbitrary structure', () => {
    const event = { extra: { response: { body: { buyerEmail: 'ana@example.com', id: 'ord_1' } } } };

    expect(scrub(event)).toEqual({
      extra: { response: { body: { buyerEmail: '[redacted]', id: 'ord_1' } } },
    });
  });

  it('redacts inside arrays too', () => {
    const event = { items: [{ phone: '11999998888', productId: 'p1' }] };

    expect(scrub(event)).toEqual({ items: [{ phone: '[redacted]', productId: 'p1' }] });
  });

  it('keeps everything an operator actually needs', () => {
    // The whole point of redacting by KEY rather than by value shape: an order
    // id, a charge id and an amount are what makes an event actionable, and a
    // tax id is eleven digits — so is plenty worth keeping.
    const event = {
      orderId: '89e40634-1234',
      providerChargeId: 'CHAR_1',
      amountCents: 1290,
      feature: 'payments',
    };

    expect(scrub(event)).toEqual(event);
  });

  it('redacts credentials, not only buyer data', () => {
    const event = { token: 'sk_live_abc', authorization: 'Bearer xyz', provider: 'infinitepay' };

    expect(scrub(event)).toEqual({
      token: '[redacted]',
      authorization: '[redacted]',
      provider: 'infinitepay',
    });
  });

  it.each(['http.query', 'url.query', 'query_string'])('redacts a secret parameter in %s, with or without its "?"', (field) => {
    const redacted = expect.stringMatching(/^order_id=1&auth%5Ftoken=\[redacted[^&]*\]&page=2$/);

    expect(scrub({ [field]: 'order_id=1&auth%5Ftoken=made-up&page=2' })).toEqual({ [field]: redacted });
    expect(scrub({ [field]: '?order_id=1&auth%5Ftoken=made-up&page=2' })).toEqual({
      [field]: expect.stringMatching(/^\?order_id=1&auth%5Ftoken=\[redacted[^&]*\]&page=2$/),
    });
  });

  it('redacts a query that does not decode whole, and keeps the address it was sent to', () => {
    // `%ZZ` hides the parameter's name, so nothing says which value is secret.
    expect(scrub({ 'http.query': 'order_id=1&toke%6E%ZZ=made-up' })).toEqual({ 'http.query': '[redacted]' });
    expect(scrub({ 'url.full': 'http://127.0.0.1/orders?toke%6E%ZZ=made-up' })).toEqual({
      'url.full': 'http://127.0.0.1/orders?[redacted]',
    });
  });

  it('leaves a query and a URL with no secret as they were', () => {
    const data = {
      url: 'http://127.0.0.1/orders/89e40634-1234',
      'http.query': '?order_id=1&note=a%20b',
      'http.target': '/orders?page=2',
      'url.query': '',
    };

    expect(scrub(data)).toEqual(data);
  });

  it.each(['Cookie', 'SET-COOKIE', 'Authorization', 'Proxy-Authorization'])('redacts the header %s in any letter case', (header) => {
    expect(scrub({ [header]: 'made-up', 'User-Agent': 'browser/1' })).toEqual({ [header]: '[redacted]', 'User-Agent': 'browser/1' });
  });

  it.each(['Referer', 'X-Forwarded-Uri', 'http.request.header.referer'])('redacts the query of the header %s', (header) => {
    expect(scrub({ [header]: 'http://127.0.0.1/start?page=2&token=made-up' })).toEqual({
      [header]: 'http://127.0.0.1/start?page=2&token=[redacted:secret:len=7]',
    });
  });

  it.each([
    '?order_id=1&auth_token=made-up&page=2',
    '?email=a%40example.com&note=%7B%22token%22%3A%22made-up%22%7D',
    '?card=4242424242424242&toke%6E=made-up',
    '?order_id=1&toke%6E%ZZ=made-up',
  ])('says the same after a second pass over %s', (query) => {
    const once = scrub({ 'http.query': query, url: `http://127.0.0.1/orders${query}` });

    expect(scrub(once)).toEqual(once);
  });

  it('still redacts a secret that arrives beside a marker', () => {
    expect(scrub({ 'http.query': '?a=[redacted:secret:len=3]&toke%6E=made-up' })).toEqual({
      'http.query': '?a=[redacted:secret:len=3]&toke%6E=[redacted:secret:len=7]',
    });
  });

  it('passes primitives through untouched', () => {
    expect(scrub('order creation failed')).toBe('order creation failed');
    expect(scrub(1290)).toBe(1290);
    expect(scrub(null)).toBeNull();
  });

  it('terminates on a self-referencing object instead of recursing forever', () => {
    // A logged error can hold a request that holds the client that holds the
    // request. The depth bound is what stops that taking the process with it.
    const loop: Record<string, unknown> = { orderId: 'ord_1' };
    loop['self'] = loop;

    expect(() => scrub(loop)).not.toThrow();
  });
});

describe('flushReporter — the drain before a deliberate exit', () => {
  /**
   * The SDK batches and sends asynchronously, so `log.error(…)` followed by
   * `process.exit(1)` tears the process down with the event still in memory.
   * That silently loses exactly the report worth having most: a process that
   * died on boot leaves nothing else behind. `server/index.ts` awaits this.
   */
  it('resolves true with reporting off, so a caller never has to ask', async () => {
    // The dev/CI/PR state. It must not hang, and must not make the caller
    // branch on whether a DSN happens to be set before it can exit.
    expect(sentryEnabled()).toBe(false);
    await expect(flushReporter()).resolves.toBe(true);
  });

  it('never rejects — a failed flush must not replace the real exit reason', async () => {
    // The caller is on its way to `process.exit(1)` because something ELSE
    // went wrong. A throw here would swap that cause for this one.
    vi.stubEnv('SENTRY_DSN', 'https://key@o0.ingest.sentry.io/1');
    await expect(flushReporter(1)).resolves.toEqual(expect.any(Boolean));
  });
});
