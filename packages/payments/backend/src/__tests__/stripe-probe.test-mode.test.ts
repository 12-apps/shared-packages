import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ProbeCheck, ResolvedCredentials } from '../core/types';
import { stripeProvider } from '../providers/stripe';
import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';

/**
 * "Testar conexão" on a sandbox connection whose Stripe account has not
 * finished activation.
 *
 * Stripe accepts test-mode charges before activation, so `charges_enabled:
 * false` predicts nothing about a sandbox checkout. The probe used to fail on
 * it in every mode, which blocked the sandbox runs that come before activation.
 */

function stubAccount(body: unknown): void {
  vi.stubGlobal('fetch', async () => {
    return {
      ok: true,
      status: 200,
      statusText: '',
      text: async () => JSON.stringify(body),
      json: async () => body,
    } as unknown as Response;
  });
}

const NOT_ACTIVATED = { id: 'acct_test_1', charges_enabled: false, payouts_enabled: false };

function connection(
  environment: ResolvedCredentials['environment'],
  fields: Record<string, string>,
): ResolvedCredentials {
  return { environment, fields: { webhookSecret: 'whsec_abc', ...fields } };
}

const checkFor = (checks: readonly ProbeCheck[] | undefined, key: string) =>
  checks?.find((check) => check.key === key);

afterEach(() => vi.unstubAllGlobals());

describe('stripe credential probe before account activation', () => {
  it('given test keys on a sandbox connection, then charges not yet enabled is not a failure', async () => {
    stubAccount(NOT_ACTIVATED);

    const probe = await stripeProvider(PT_BR_STRIPE_COPY).verifyCredentials(
      connection('SANDBOX', { secretKey: 'sk_test_abc', publishableKey: 'pk_test_abc' }),
    );

    expect(checkFor(probe.checks, 'secretKey')?.status).toBe('PASS');
    expect(probe.ok).toBe(true);
  });

  it('given live keys on a production connection, then charges not yet enabled still fails', async () => {
    stubAccount(NOT_ACTIVATED);

    const probe = await stripeProvider(PT_BR_STRIPE_COPY).verifyCredentials(
      connection('PRODUCTION', { secretKey: 'sk_live_abc', publishableKey: 'pk_live_abc' }),
    );

    expect(probe.ok).toBe(false);
    expect(checkFor(probe.checks, 'secretKey')?.status).toBe('FAIL');
    expect(probe.message).toMatch(/não liberou cobranças/i);
  });

  it('given a key with no recognised prefix, then the connection environment decides', async () => {
    stubAccount(NOT_ACTIVATED);
    const provider = stripeProvider(PT_BR_STRIPE_COPY);

    const sandbox = await provider.verifyCredentials(
      connection('SANDBOX', { secretKey: 'opaque_key', publishableKey: 'pk_test_abc' }),
    );
    const production = await provider.verifyCredentials(
      connection('PRODUCTION', { secretKey: 'opaque_key', publishableKey: 'pk_live_abc' }),
    );

    expect(checkFor(sandbox.checks, 'secretKey')?.status).toBe('PASS');
    expect(checkFor(production.checks, 'secretKey')?.status).toBe('FAIL');
  });
});
