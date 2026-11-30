import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ResolvedCredentials } from '../core/types';
import { refund } from '../providers/stripe-operations';

/**
 * A full Stripe refund reports the currency Stripe returned it in (FUT-5898):
 * a dollar subscription refunded in full used to be labelled reais.
 */

const CREDS: ResolvedCredentials = { environment: 'SANDBOX', fields: { secretKey: 'sk_test_x' } };

function stripeAnswers(body: unknown): void {
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    status: 200,
    statusText: '',
    text: async () => JSON.stringify(body),
    json: async () => body,
  }) as unknown as Response);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a full refund', () => {
  it('carries the currency Stripe returned, upper-case', async () => {
    stripeAnswers({ id: 're_1', status: 'succeeded', amount: 9_900, currency: 'usd' });
    const snapshot = await refund({ providerChargeId: 'pi_1' }, CREDS);
    expect(snapshot.amount).toEqual({ amountCents: 9_900, currency: 'USD' });
  });

  it('falls back to reais when Stripe names no currency', async () => {
    stripeAnswers({ id: 're_2', status: 'succeeded', amount: 500 });
    const snapshot = await refund({ providerChargeId: 'pi_2' }, CREDS);
    expect(snapshot.amount).toEqual({ amountCents: 500, currency: 'BRL' });
  });
});
