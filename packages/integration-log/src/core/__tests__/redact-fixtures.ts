/**
 * Realistic provider exchanges, each with the SET of secret values it
 * carries. The suite runs every fixture through the recorder and asserts
 * that no value of its secret set survives anywhere in what a sink gets.
 *
 * Every value here is fake: test cards, made-up tokens and tax ids.
 */
import type { AttemptInput } from '../types';

export interface RedactionFixture {
  readonly name: string;
  readonly input: AttemptInput;
  /** Every value that must not appear in the recorded attempt. */
  readonly secrets: readonly string[];
}

const T0 = new Date('2026-12-03T10:00:00.000Z');

const PAGBANK_TOKEN = 'a1b2c3d4-e5f6-4a5b-9c8d-7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f';
const PAGBANK_VAULT_CARD = 'CARD_8A7B6C5D-4E3F-2A1B-0C9D-8E7F6A5B4C3D';
const INFINITEPAY_ACCESS = 'ip_at_Zx9Yw8Vu7Ts6Rq5Po4Nm3Lk2Ji1Hg0Fe';
const INFINITEPAY_REFRESH = 'ip_rt_Ab1Cd2Ef3Gh4Ij5Kl6Mn7Op8Qr9St0Uv';
const INFINITEPAY_CLIENT_SECRET = 'cs_9f8e7d6c5b4a3f2e1d0c';
const STRIPE_SECRET_KEY = 'sk_test_51NzQ8rLkJ2hG4fD6sA8pO0iU';
const STRIPE_CLIENT_SECRET = 'pi_3NzQ8r_secret_Hq2Wv5Xy8Zb1';
const STRIPE_SIGNATURE = 't=1701600000,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd';

export const REDACTION_FIXTURES: readonly RedactionFixture[] = [
  {
    name: 'PagBank: create an order with a card charge (request + response)',
    input: {
      integration: 'pagbank',
      operation: 'orders.create',
      direction: 'outbound',
      startedAt: T0,
      durationMs: 812,
      outcome: 'ok',
      request: {
        method: 'POST',
        url: 'https://sandbox.api.pagseguro.com/orders',
        headers: {
          authorization: `Bearer ${PAGBANK_TOKEN}`,
          'content-type': 'application/json',
          'x-idempotency-key': 'idem-7f3a',
        },
        body: JSON.stringify({
          reference_id: 'ref-2026-0001',
          customer: {
            name: 'Ana Souza',
            email: 'ana.souza@example.com',
            tax_id: '12345678909',
            phones: [{ country: '55', area: '11', number: '987654321', type: 'MOBILE' }],
          },
          items: [{ reference_id: 'sku-1', name: 'Item', quantity: 1, unit_amount: 1500 }],
          charges: [
            {
              reference_id: 'charge-1',
              amount: { value: 1500, currency: 'BRL' },
              payment_method: {
                type: 'CREDIT_CARD',
                installments: 1,
                capture: true,
                card: {
                  number: '4111111111111111',
                  exp_month: '12',
                  exp_year: '2030',
                  security_code: '123',
                  holder: { name: 'ANA SOUZA', tax_id: '12345678909' },
                  store: true,
                },
              },
            },
          ],
          notification_urls: ['https://hooks.example.com/pagbank?token=whk_7Hq2Wv5Xy8Zb1Lm'],
        }),
      },
      response: {
        status: 201,
        body: {
          id: 'ORDE_1A2B3C4D',
          charges: [
            {
              id: 'CHAR_5E6F7A8B',
              status: 'PAID',
              payment_method: {
                type: 'CREDIT_CARD',
                card: {
                  id: PAGBANK_VAULT_CARD,
                  brand: 'visa',
                  first_digits: '411111',
                  last_digits: '1111',
                  holder: { name: 'ANA SOUZA' },
                },
              },
            },
          ],
        },
      },
    },
    secrets: [
      PAGBANK_TOKEN,
      '4111111111111111',
      '123',
      'ana.souza@example.com',
      '12345678909',
      '987654321',
      'ANA SOUZA',
      'whk_7Hq2Wv5Xy8Zb1Lm',
      PAGBANK_VAULT_CARD,
    ],
  },
  {
    name: 'InfinitePay: OAuth token exchange, then a card payment, then a refused retry',
    input: {
      integration: 'infinitepay',
      operation: 'oauth.token',
      direction: 'outbound',
      startedAt: T0,
      durationMs: 230,
      outcome: 'refused',
      request: {
        method: 'POST',
        url: 'https://api.infinitepay.io/v2/oauth/token',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&client_id=app-123&client_secret=${INFINITEPAY_CLIENT_SECRET}&refresh_token=${INFINITEPAY_REFRESH}`,
      },
      response: {
        status: 401,
        headers: { 'www-authenticate': 'Bearer error="invalid_token"' },
        body: {
          error: 'invalid_grant',
          access_token: INFINITEPAY_ACCESS,
          payer: { name: 'Bruno Lima', email: 'bruno@example.org', phone_number: '+5511912345678', document: '123.456.789-09' },
          card: { card_number: '5555555555554444', cvv: '737', expiration_date: '03/31' },
        },
      },
      error: { class: 'HttpStatus', message: `token ${INFINITEPAY_ACCESS} rejected for bruno@example.org` },
    },
    secrets: [
      INFINITEPAY_CLIENT_SECRET,
      INFINITEPAY_REFRESH,
      INFINITEPAY_ACCESS,
      'bruno@example.org',
      '+5511912345678',
      '123.456.789-09',
      '5555555555554444',
      '737',
      '03/31',
    ],
  },
  {
    name: 'Stripe: form-encoded PaymentIntent create, and a signed webhook',
    input: {
      integration: 'stripe',
      operation: 'payment_intents.create',
      direction: 'outbound',
      startedAt: T0,
      durationMs: 410,
      outcome: 'failure',
      request: {
        method: 'POST',
        url: `https://api.stripe.com/v1/payment_intents?expand[]=latest_charge&key=${STRIPE_SECRET_KEY}`,
        headers: {
          Authorization: `Bearer ${STRIPE_SECRET_KEY}`,
          'Stripe-Signature': STRIPE_SIGNATURE,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body:
          'amount=2000&currency=brl&confirm=true' +
          '&payment_method_data[type]=card' +
          '&payment_method_data[card][number]=4242424242424242' +
          '&payment_method_data[card][exp_month]=12' +
          '&payment_method_data[card][cvc]=314' +
          '&payment_method_data[billing_details][email]=carla%40example.net',
      },
      response: {
        status: 402,
        body: {
          error: {
            type: 'card_error',
            code: 'card_declined',
            message: 'Your card was declined.',
            payment_intent: { id: 'pi_3NzQ8r', client_secret: STRIPE_CLIENT_SECRET },
          },
        },
      },
      error: { class: 'StripeCardError', message: `declined; authenticated with ${STRIPE_SECRET_KEY}`, code: 'card_declined' },
    },
    secrets: [STRIPE_SECRET_KEY, STRIPE_SIGNATURE, '4242424242424242', '314', 'carla@example.net', STRIPE_CLIENT_SECRET],
  },
];
