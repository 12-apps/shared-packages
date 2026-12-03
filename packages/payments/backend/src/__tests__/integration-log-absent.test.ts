import { afterEach, describe, expect, it, vi } from 'vitest';

import { exchangeContextEnabled, MAX_RECORDED_BODY_BYTES, recordPaymentExchanges } from '../core/exchange-log';
import { recordedFetch } from '../core/traffic-recorder';
import { TENANT, pixInput } from './fixtures';
import { pagbankDownInfinitePayUp, stubFetch, stubLog, world } from './integration-log-fixtures';

/**
 * FUT-572, review round 1. Its own FILE on purpose: the context storage is a
 * module-level singleton, and vitest gives each file fresh modules, so "no
 * recorder ever configured" is only observable before any test configures one.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('no recorder configured', () => {
  it('a whole walk and a delivery create no context storage at all', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const plain = world();
    await plain.gateway.charge(TENANT, pixInput('order-absent-1'));
    await plain.gateway.handleWebhook(TENANT, { provider: 'infinitepay', rawBody: '{"order_nsu":"order-absent-1"}', headers: {} }).catch(() => undefined);
    expect(exchangeContextEnabled()).toBe(false);
  });
});

describe('a runtime with no AsyncLocalStorage', () => {
  it('says so ONCE when a recorder is configured, rather than record nothing in silence', async () => {
    vi.resetModules();
    vi.stubGlobal('process', { ...process, getBuiltinModule: undefined });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fresh = await import('../core/exchange-log');

    fresh.enableExchangeContext();
    fresh.enableExchangeContext();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    expect(String(warn.mock.calls[0]?.[0])).toContain('Node >= 22.3');
  });
});

/** A body whose source says when it is cancelled: the clone's tee only cancels it once BOTH branches let go. */
function streamed(chunk: Uint8Array, contentType: string, forever: boolean) {
  const cancelled = vi.fn();
  // A CONTAINER, not a reassigned binding (the flakiness lane).
  const state = { sent: false };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.sent && !forever) return controller.close();
      state.sent = true;
      controller.enqueue(chunk);
    },
    cancel: cancelled,
  });
  vi.stubGlobal('fetch', async () => new Response(body, { status: 200, headers: { 'content-type': contentType } }));
  return cancelled;
}

describe('a response body is read within a byte cap', () => {
  it('an endless textual body is recorded as a marker, and its clone is let go', async () => {
    const cancelled = streamed(new Uint8Array(16 * 1024).fill(97), 'application/json', true);
    const log = stubLog();
    const response = await recordPaymentExchanges(log, () => recordedFetch('https://api.example.test/huge', { method: 'GET' }), { integration: 'x', operation: 'huge' });

    await vi.waitFor(() => expect(log.records).toHaveLength(1));
    expect(log.records[0]?.capture.response?.body).toBe(`[body over ${MAX_RECORDED_BODY_BYTES} bytes, not recorded]`);
    await response.body?.cancel();
    await vi.waitFor(() => expect(cancelled).toHaveBeenCalled());
  });

  it('a non-textual body is not read, and its clone is let go at once', async () => {
    const cancelled = streamed(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 'image/png', true);
    const log = stubLog();
    const response = await recordPaymentExchanges(log, () => recordedFetch('https://api.example.test/png', { method: 'GET' }), { integration: 'x', operation: 'png' });

    await vi.waitFor(() => expect(log.records).toHaveLength(1));
    expect(log.records[0]?.capture.response?.body).toBeUndefined();
    await response.body?.cancel();
    await vi.waitFor(() => expect(cancelled).toHaveBeenCalled());
  });
});
