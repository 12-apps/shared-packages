import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { probeLostCardAttempt } from '../activation/card-attempt';
import { reconcileActivationCharges, type ActivationReconcileContext } from '../activation/reconcile';
import { verifyProviderCharge } from '../activation/verify-charge';
import { pollRedirectVerification } from '../activation/verify-redirect';
import { PT_BR_STRIPE_COPY } from '../providers/pt-BR';
import { stripeProvider } from '../providers/stripe';
import { ACME, activationAdapter, activationContextFor, activationRegistry, connectedConfig, fakeSettings } from './activation-fixtures';
import { fakeStripe } from './stripe-http-fake';

/**
 * The verification cent whose answer was lost (FUT-9790). The row written
 * before the create says when it was tried, and every later question about it
 * passes that time on. The Stripe adapter is the real one; only HTTP is faked.
 */

const T0 = new Date('2026-12-31T12:00:00Z').getTime();
const at = (minutes: number) => vi.setSystemTime(T0 + minutes * 60_000);
const CARD = { token: 'pm_1', taxId: '12345678909', holderName: 'Loja', email: 'loja@example.com' };

function world() {
  const stripe = fakeStripe();
  const rows = fakeSettings();
  const ctx = activationContextFor({
    providers: activationRegistry({ stripe: stripeProvider(PT_BR_STRIPE_COPY) }),
    config: connectedConfig({ provider: 'stripe', environments: { SANDBOX: {}, PRODUCTION: { secretKey: 'sk_live_x' } } }),
    settings: rows,
  });
  const applied: boolean[] = [];
  const pending = () => rows.pendingOf(ACME, 'stripe');
  const sweepContext: ActivationReconcileContext = {
    providers: ctx.providers,
    settings: {
      ...rows,
      applyChargeVerification: async (merchant, provider, passed) => {
        applied.push(passed);
        await rows.setPendingVerification(merchant, provider, null);
        return {} as never;
      },
    },
    config: ctx.config,
    charges: { findByProviderChargeId: async () => null },
    proofs: {
      listOutstanding: async () => {
        const row = pending();
        return row ? [{ merchant: ACME, provider: 'stripe', reference: row.reference }] : [];
      },
      findProcessedDeliveryPayload: async () => null,
    },
  };
  return {
    stripe, rows, applied, pending,
    verify: () => verifyProviderCharge(ctx, ACME, 'stripe', CARD),
    probe: () => probeLostCardAttempt(
      stripeProvider(PT_BR_STRIPE_COPY), pending()!, { environment: 'PRODUCTION', fields: { secretKey: 'sk_live_x' } }),
    sweep: () => reconcileActivationCharges(sweepContext),
  };
}

/** The cent was taken and nobody heard: the row written before the create stays. */
async function lostCent(w = world()) {
  expect((await w.verify()).ok).toBe(false);
  expect(w.stripe.intents).toHaveLength(1);
  expect(w.pending()?.phase).toBe('CARD');
  w.stripe.recover();
  return w;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a verification cent whose answer was lost', () => {
  it('is found and given back by a retry 20 minutes later, and no second one is charged', async () => {
    const w = await lostCent();
    at(20);
    expect(await w.verify()).toEqual({ ok: true, refunded: true });
    expect(w.stripe.refunded).toEqual(['pi_1']);
    expect(w.stripe.intents).toHaveLength(1);
    expect(w.pending()).toBeNull();
  });

  it('is found and given back by the sweep 20 minutes later', async () => {
    const w = await lostCent();
    at(20);
    expect(await w.sweep()).toEqual({ checked: 1, stamped: 1 });
    expect(w.stripe.refunded).toEqual(['pi_1']);
    expect(w.applied).toEqual([true]);
  });

  it('is settled at once when the lookup right after the failure answers', async () => {
    const w = world();
    w.stripe.state.listDown = false;
    w.stripe.state.answerTakesMinutes = 20;
    expect(await w.verify()).toEqual({ ok: true, refunded: true });
    expect(w.stripe.refunded).toEqual(['pi_1']);
  });
});

describe('a verification cent stamped 20 minutes after its row, when the create hung that long', () => {
  /** The create hangs 20 minutes, and Stripe takes the cent only at the end of them. */
  function hungCreate() {
    const hung = world();
    Object.assign(hung.stripe.state, { answerTakesMinutes: 20, stampedMinutesLater: 20 });
    return hung;
  }

  it('is given back at once by the lookup right after the failure', async () => {
    const w = hungCreate();
    w.stripe.state.listDown = false;
    expect(await w.verify()).toEqual({ ok: true, refunded: true });
    expect(w.stripe.refunded).toEqual(['pi_1']);
    expect(w.pending()).toBeNull();
  });

  it('is found proven', async () => {
    const w = await lostCent(hungCreate());
    await expect(w.probe()).resolves.toEqual({ kind: 'PROVEN', providerChargeId: 'pi_1', alreadyRefunded: false });
  });

  it('is given back by the retry, which charges no second one', async () => {
    const w = await lostCent(hungCreate());
    expect(await w.verify()).toEqual({ ok: true, refunded: true });
    expect(w.stripe.intents).toHaveLength(1);
    expect(w.stripe.refunded).toEqual(['pi_1']);
    expect(w.pending()).toBeNull();
  });

  it('is given back by the sweep', async () => {
    const w = await lostCent(hungCreate());
    expect(await w.sweep()).toEqual({ checked: 1, stamped: 1 });
    expect(w.stripe.refunded).toEqual(['pi_1']);
  });
});

describe('a verification that took no cent', () => {
  async function lostWithNoCent() {
    const lost = await lostCent();
    lost.stripe.intents.length = 0;
    at(20);
    return lost;
  }

  it('lets the retry charge its own', async () => {
    const w = await lostWithNoCent();
    expect(await w.verify()).toEqual({ ok: true, refunded: true });
    expect(w.stripe.intents).toHaveLength(1);
  });

  it('is released by the sweep', async () => {
    const w = await lostWithNoCent();
    expect(await w.sweep()).toEqual({ checked: 1, stamped: 0 });
    expect(w.pending()).toBeNull();
    expect(w.stripe.refunded).toEqual([]);
  });
});

describe('a row whose time cannot be read', () => {
  it('is kept, and neither the retry nor the sweep charges or releases it', async () => {
    const w = await lostCent();
    const row = w.pending()!;
    await w.rows.setPendingVerification(ACME, 'stripe', { ...row, startedAt: 'not a date' });
    at(20);
    expect((await w.verify()).ok).toBe(false);
    expect(await w.sweep()).toEqual({ checked: 1, stamped: 0 });
    expect(w.stripe.intents).toHaveLength(1);
    expect(w.pending()?.reference).toBe(row.reference);
  });
});

describe('the redirect poll', () => {
  const asked = vi.fn(async () => null);
  const context = (settings = fakeSettings()) => activationContextFor({
    providers: activationRegistry({ infinitepay: activationAdapter('infinitepay', { findChargeByReference: asked as never }) }),
    config: connectedConfig({ provider: 'infinitepay' }),
    settings,
  });

  beforeEach(() => asked.mockClear());

  it('passes the time the link was made, beside what the provider handed back', async () => {
    const settings = fakeSettings();
    await settings.setPendingVerification(ACME, 'infinitepay', {
      reference: 'verify-infinitepay-client-1--k9x', checkoutUrl: 'https://pay.example/x',
      startedAt: new Date(T0).toISOString(), slug: 'INV123',
    });
    await pollRedirectVerification(context(settings), ACME, 'infinitepay', { transactionNsu: 'nsu-1' });
    expect(asked).toHaveBeenCalledWith('verify-infinitepay-client-1--k9x', expect.anything(), {
      slug: 'INV123', transactionNsu: 'nsu-1', attemptedFrom: new Date(T0), attemptedUntil: new Date(T0),
    });
  });

  it('with no pending row, gives no time', async () => {
    await pollRedirectVerification(context(), ACME, 'infinitepay');
    expect(asked).toHaveBeenCalledWith('verify-infinitepay-client-1', expect.anything(), {});
  });
});
