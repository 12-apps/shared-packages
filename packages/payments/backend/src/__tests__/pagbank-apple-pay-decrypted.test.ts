import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApplePayTokenError, type ApplePayDecryptedToken } from '../apple-pay/payment-token';
import { ChargeDeclinedError } from '../core/errors';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_PAGBANK_COPY } from '../providers/pt-BR';
import { cardInput } from './fixtures';

/**
 * FUT-5370: an Apple Pay token encrypted to the PLATFORM's processing
 * certificate (a registered store domain's) is decrypted and charged as a
 * network token — `network_token` + `token_data { wallet, cryptogram }` and
 * the ECI as `authentication_method` — while every other Apple Pay token
 * still passes through as `card.wallet.key`. The decryptor is a stub here:
 * the cryptography is `apple-pay/__tests__/payment-token.test.ts`'s.
 */

const LIVE = { environment: 'SANDBOX' as const, fields: { token: 'tok_live', webhookToken: 'wh' } };
const OURS = '{"version":"EC_v1","ours":true}';
const THEIRS = '{"version":"EC_v1","ours":false}';

const DECRYPTED: ApplePayDecryptedToken = {
  applicationPrimaryAccountNumber: '4817499999999999',
  applicationExpirationDate: '291231',
  currencyCode: '986',
  transactionAmount: 2590,
  deviceManufacturerIdentifier: '040010030273',
  paymentDataType: '3DSecure',
  paymentData: { onlinePaymentCryptogram: 'AOGhB4bv4KHjAAJ+3x5sAoABFA==', eciIndicator: '05' },
};

function mockFetch() {
  const spy = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ id: 'ORDE_A', charges: [{ id: 'CHAR_A', status: 'PAID' }] }),
    text: async () => '{}',
  });
  vi.stubGlobal('fetch', spy);
  return spy;
}

function sentPaymentMethod(spy: ReturnType<typeof mockFetch>): Record<string, unknown> | undefined {
  const body = JSON.parse((spy.mock.calls[0] as [string, RequestInit])[1].body as string) as {
    charges: Array<{ payment_method: Record<string, unknown> }>;
  };
  return body.charges[0]?.payment_method;
}

function adapter(decrypt: (raw: unknown) => ApplePayDecryptedToken = () => DECRYPTED) {
  return pagbankProvider(PT_BR_PAGBANK_COPY, { applePayTokens: { isOurs: (raw) => raw === OURS, decrypt } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('pagbank adapter — Apple Pay tokens the platform decrypts', () => {
  it('charges our token as a network token with its cryptogram and ECI', async () => {
    const spy = mockFetch();

    await adapter().createCharge({ ...cardInput('order-a'), card: { wallet: { type: 'APPLE_PAY', key: OURS } } }, LIVE);

    expect(sentPaymentMethod(spy)).toEqual({
      type: 'CREDIT_CARD',
      installments: 1,
      capture: true,
      card: {
        network_token: '4817499999999999',
        exp_month: '12',
        exp_year: '2029',
        token_data: { wallet: 'APPLE_PAY', cryptogram: 'AOGhB4bv4KHjAAJ+3x5sAoABFA==' },
      },
      authentication_method: { type: 'INAPP', eci: '05' },
    });
  });

  it('omits the authentication when Apple returned no ECI', async () => {
    const spy = mockFetch();

    await adapter(() => ({ ...DECRYPTED, paymentData: { onlinePaymentCryptogram: 'CRYPTO' } })).createCharge(
      { ...cardInput('order-b'), card: { wallet: { type: 'APPLE_PAY', key: OURS } } },
      LIVE,
    );

    expect(sentPaymentMethod(spy)).not.toHaveProperty('authentication_method');
  });

  it('passes another certificate\'s token through unchanged (the platform domain\'s merchant.com.paladira)', async () => {
    const spy = mockFetch();
    const decrypt = vi.fn(() => DECRYPTED);

    await adapter(decrypt).createCharge({ ...cardInput('order-c'), card: { wallet: { type: 'APPLE_PAY', key: THEIRS } } }, LIVE);

    expect(sentPaymentMethod(spy)?.card).toEqual({ wallet: { type: 'APPLE_PAY', key: THEIRS } });
    expect(decrypt).not.toHaveBeenCalled();
  });

  it('refuses a token of ours that does not verify as a card refusal, sending nothing', async () => {
    const spy = mockFetch();
    const failing = adapter(() => {
      throw new ApplePayTokenError('SIGNATURE_INVALID', 'The signature does not verify');
    });

    const error = await failing
      .createCharge({ ...cardInput('order-d'), card: { wallet: { type: 'APPLE_PAY', key: OURS } } }, LIVE)
      .then(() => null, (caught: unknown) => caught);

    expect(error).toBeInstanceOf(ChargeDeclinedError);
    expect((error as ChargeDeclinedError).reason).toBe('INVALID_CARD');
    expect(spy).not.toHaveBeenCalled();
  });

  it('without the option every Apple Pay token passes through, as before', async () => {
    const spy = mockFetch();

    await pagbankProvider(PT_BR_PAGBANK_COPY).createCharge({ ...cardInput('order-e'), card: { wallet: { type: 'APPLE_PAY', key: OURS } } }, LIVE);

    expect(sentPaymentMethod(spy)?.card).toEqual({ wallet: { type: 'APPLE_PAY', key: OURS } });
  });
});
