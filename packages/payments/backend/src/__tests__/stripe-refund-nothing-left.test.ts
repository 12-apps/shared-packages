import { afterEach, describe, expect, it, vi } from 'vitest';

import { isNothingToRefund, refundRefusalOf } from '../core/refund-retry';
import type { ResolvedCredentials } from '../core/types';
import { refund } from '../providers/stripe-operations';

/**
 * FUT-8058: Stripe answers a refund of a charge that has nothing left with 400
 * `charge_already_refunded`. That is the money BACK, not a refusal: read by its
 * code, so the retrier adopts it instead of telling the store it was refused.
 */

const CREDS: ResolvedCredentials = { environment: 'SANDBOX', fields: { secretKey: 'sk_test_x' } };

const refused = (status: number, body: string) => {
  vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'content-type': 'application/json' } }));
  return refund({ providerChargeId: 'pi_1' }, CREDS).then(
    () => null,
    (error: unknown) => error,
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a Stripe refund with nothing left to refund', () => {
  it('is told by its code', async () => {
    const error = await refused(400, JSON.stringify({ error: { code: 'charge_already_refunded', message: 'x', type: 'invalid_request_error' } }));
    expect(isNothingToRefund(error)).toBe(true);
  });

  it.each([
    ['another code whose message says so', 400, JSON.stringify({ error: { code: 'resource_missing', message: 'Charge has already been refunded.' } })],
    ['no code', 400, JSON.stringify({ error: { message: 'charge_already_refunded' } })],
    ['no JSON', 400, 'charge_already_refunded'],
  ])('not by %s: a refusal as before', async (_what, status, body) => {
    const error = await refused(status, body);
    expect(isNothingToRefund(error)).toBe(false);
    expect(refundRefusalOf(error)).toBe('REFUSED');
  });
});
