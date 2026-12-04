import { afterEach, describe, expect, it, vi } from 'vitest';

import { ChargeDeclinedError } from '../../core/errors';
import type { ResolvedCredentials } from '../../core/types';
import { pagbankProvider } from '../../providers/pagbank';
import { PT_BR_PAGBANK_COPY } from '../../providers/pt-BR';
import { PT_BR_CHECKOUT_COPY } from '../copy-pt-BR';
import { MERCHANT, call, setupCheckoutWorld, testAdapter } from './harness';

/**
 * FUT-6219 — a classified decline the adapter THREW reaches the buyer's browser
 * with its reason: asserted on the ACTUAL response body of the mounted route
 * (the default responder), not on `checkoutRefusalFor`'s return value.
 */

const CARD_PAYABLE = { method: 'CARD' as const };
const CHARGE = { orderId: 'inv_2024_0043', token: 'tok_fresh', saveCard: false };
const LIVE: ResolvedCredentials = { environment: 'SANDBOX', fields: { token: 'tok_live' } };
const card = (field: string) => `charges[0].payment_method.card.${field}`;
const refusal = (parameterName: string) => ({
  error_messages: [{ code: '40002', description: 'invalid_parameter', parameter_name: parameterName }],
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function pagbankWorld() {
  const world = setupCheckoutWorld({
    payable: CARD_PAYABLE,
    chain: [{ name: 'pagbank', adapter: pagbankProvider(PT_BR_PAGBANK_COPY) }],
    config: { copy: PT_BR_CHECKOUT_COPY },
  });
  world.credentials.set(MERCHANT, 'pagbank', LIVE);
  return world;
}

function pagbankAnswers(body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => body,
      text: async () => JSON.stringify(body),
    }),
  );
}

describe('POST /charge — a thrown decline on the wire', () => {
  it('a PagBank card-data 400 answers 400 CARD_DECLINED with declineReason INVALID_CARD', async () => {
    pagbankAnswers(refusal(card('security_code')));

    const charged = await call(pagbankWorld().routes, 'POST', '/charge', CHARGE);

    expect(charged.status).toBe(400);
    expect(charged.body).toEqual({
      error: PT_BR_CHECKOUT_COPY.cardRefused,
      code: 'CARD_DECLINED',
      field: null,
      declineReason: 'INVALID_CARD',
    });
  });

  it('a thrown INSUFFICIENT_FUNDS answers its own reason', async () => {
    const adapter = {
      ...testAdapter('alpha'),
      createCharge: async () => {
        throw new ChargeDeclinedError('alpha', 'INSUFFICIENT_FUNDS', 'no funds');
      },
    };
    const world = setupCheckoutWorld({
      payable: CARD_PAYABLE,
      chain: [{ name: 'alpha', adapter }],
      config: { copy: PT_BR_CHECKOUT_COPY },
    });

    const charged = await call(world.routes, 'POST', '/charge', CHARGE);

    expect(charged.status).toBe(400);
    expect(charged.body).toMatchObject({ code: 'CARD_DECLINED', declineReason: 'INSUFFICIENT_FUNDS' });
  });

  it('a pinned unexplained decline (thrown UNKNOWN) answers UNKNOWN', async () => {
    const adapter = {
      ...testAdapter('alpha'),
      createCharge: async () => {
        throw new ChargeDeclinedError('alpha', 'UNKNOWN', 'declined');
      },
    };
    const world = setupCheckoutWorld({
      payable: CARD_PAYABLE,
      chain: [{ name: 'alpha', adapter }],
      config: { copy: PT_BR_CHECKOUT_COPY },
    });

    const charged = await call(world.routes, 'POST', '/charge', CHARGE);

    expect(charged.body).toMatchObject({ code: 'CARD_DECLINED', declineReason: 'UNKNOWN' });
  });

  it('a non-card PagBank 400 keeps main\'s exact body: no declineReason, chain exhausted', async () => {
    pagbankAnswers(refusal('items[0].unit_amount'));

    const charged = await call(pagbankWorld().routes, 'POST', '/charge', CHARGE);

    expect(charged.status).toBe(502);
    expect(charged.body).toEqual({
      error: PT_BR_CHECKOUT_COPY.chainExhausted('CARD'),
      code: 'PAYMENT_UNAVAILABLE',
      field: null,
    });
  });
});
