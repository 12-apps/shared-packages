import { afterEach, describe, expect, it, vi } from 'vitest';

import { failureFor } from '../activation/failure';
import { declineMayCascade } from '../core/charge-attempt';
import { checkoutRefusalFor, type FailureContext } from '../checkout/failure';
import { PT_BR_CHECKOUT_COPY } from '../checkout/copy-pt-BR';
import { providerExchangeReport, providerRejectionReasons } from '../core/error-readers';
import { describeProviderFailure, type ProviderFailureReport } from '../core/provider-failure';
import type { FailoverPolicy } from '../core/charge-context';
import { ChargeDeclinedError, ProviderRequestError } from '../core/errors';
import { createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeInput, ChargeSnapshot, DeclineReason, ResolvedCredentials } from '../core/types';
import type { ClientTokenization } from '../core/client-tokenization';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_PAGBANK_COPY } from '../providers/pt-BR';
import { stubCharge } from '../providers/shared';
import { isStubDeclinedToken } from '../providers/stub-fault';
import { STUB_CREDS, TENANT, cardInput, pixInput } from './fixtures';

/**
 * THE CD1 DECLINE CONTRACT (bd:card-decline-followups-8; FUT-6193, FUT-6218,
 * FUT-6219, and the stub row FUT-6217 needs). Written by the reviewer BEFORE
 * the fix: every row is one case of the contract table, rows that already hold
 * on `main` pass, rows the fix must change fail on `main` 572039e.
 *
 * The rule being pinned is ADR 0447 (the origin host's): a KNOWN card refusal ends the
 * charge and the buyer reads its reason; only an unexplained one (no reason,
 * `UNKNOWN`) may move on, and only under `TECHNICAL_AND_DECLINE`. Two more
 * rules ride on it: a PINNED call never cascades (it has nowhere to go, and
 * must not lose the decline on the way out), and a card-data refusal PagBank
 * answers as HTTP 400 is a known refusal, not a technical failure.
 *
 * The second provider is a REDIRECT page on purpose: that is the provider a
 * cascade sends the buyer to (InfinitePay, Mercado Pago), and the only kind the
 * walk will attempt with a card minted for someone else.
 */

// ── harness ────────────────────────────────────────────────────────────────

type Answer = (input: ChargeInput) => Promise<ChargeSnapshot>;

function provider(
  name: string,
  answer?: Answer,
  options: { tokenization?: ClientTokenization; probe?: (reference: string) => Promise<ChargeSnapshot | null> } = {},
): { adapter: PaymentProviderAdapter; calls: string[] } {
  const calls: string[] = [];
  const tokenization = options.tokenization ?? 'PUBLIC_KEY';
  const snapshot = (input: ChargeInput): ChargeSnapshot => ({
    provider: name,
    providerChargeId: `${name}_${input.reference}`,
    status: 'PENDING',
    amount: input.amount,
    method: input.method,
  });
  const adapter: PaymentProviderAdapter = {
    name,
    displayName: name,
    capabilities: {
      methods: ['PIX', 'CARD', 'BOLETO'],
      savedCards: false,
      refunds: false,
      partialRefunds: false,
      splits: false,
      webhooks: true,
      tokenization,
    },
    credentialSchema: [],
    verifyCredentials: async () => ({ ok: true }),
    createCharge: async (input) => {
      calls.push(input.reference);
      return answer ? answer(input) : snapshot(input);
    },
    getCharge: async (id) => ({ ...snapshot(pixInput()), providerChargeId: id }),
    webhook: { verify: async () => true, parse: async () => [] },
    clientConfig: () => ({ provider: name, tokenization }),
  };
  if (options.probe) adapter.findChargeByReference = options.probe;
  return { adapter, calls };
}

/** A hosted page: the second provider a cascade would hand the buyer to. */
const hostedPage = () => provider('beta', undefined, { tokenization: 'REDIRECT' });

function world(
  first: PaymentProviderAdapter,
  second: PaymentProviderAdapter,
  policy: FailoverPolicy,
  firstCreds: ResolvedCredentials = STUB_CREDS,
) {
  const credentials = createMemoryCredentialStore();
  const charges = createMemoryChargeStore();
  const attempts = createMemoryAttemptLedger();
  const gateway = createPaymentsGateway({
    providers: defineProviders({ [first.name]: first, [second.name]: second }),
    credentials,
    charges,
    webhooks: createMemoryWebhookInbox(),
    attempts,
    failoverPolicy: policy,
  });
  credentials.set(TENANT, first.name, firstCreds);
  credentials.set(TENANT, second.name, STUB_CREDS);
  return { gateway, charges };
}

const declinedSnapshot = (reason: DeclineReason | undefined): Answer => async (input) => ({
  provider: 'alpha',
  providerChargeId: `alpha_${input.reference}`,
  status: 'DECLINED',
  amount: input.amount,
  method: input.method,
  ...(reason === undefined ? {} : { declineReason: reason }),
});

const UNEXPLAINED: (DeclineReason | undefined)[] = [undefined, 'UNKNOWN'];
const POLICIES: FailoverPolicy[] = ['TECHNICAL', 'TECHNICAL_AND_DECLINE'];

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── FUT-6218: every DeclineReason is placed on one side ─────────────────────

/**
 * C-01. The compiler is the test: a member added to `DeclineReason` and not
 * placed here fails `check-types` (`satisfies` demands every key), and the
 * runtime half below fails if `declineMayCascade` disagrees with the placement.
 * ADR 0447 point 6: a new reason is KNOWN by default — it stops.
 */
const DECLINE_REASON_SIDE = {
  INSUFFICIENT_FUNDS: 'stops',
  CARD_DECLINED: 'stops',
  INVALID_CARD: 'stops',
  EXPIRED_CARD: 'stops',
  FRAUD_SUSPECTED: 'stops',
  PROVIDER_ERROR: 'stops',
  UNKNOWN: 'may-cascade',
} as const satisfies Record<DeclineReason, 'stops' | 'may-cascade'>;

describe('C-01 every DeclineReason is classified (FUT-6218)', () => {
  it.each(Object.entries(DECLINE_REASON_SIDE))('declineMayCascade agrees that %s %s', (reason, side) => {
    expect(declineMayCascade(reason as DeclineReason)).toBe(side === 'may-cascade');
  });

  it('C-01b a decline with no reason at all may cascade', () => {
    expect(declineMayCascade(undefined)).toBe(true);
  });

  it('C-01c exactly one named reason may cascade', () => {
    expect(Object.values(DECLINE_REASON_SIDE).filter((side) => side === 'may-cascade')).toHaveLength(1);
  });
});

// ── FUT-6193: a pinned charge never cascades ───────────────────────────────

describe('C-10 a pinned unexplained decline under TECHNICAL_AND_DECLINE (FUT-6193)', () => {
  it.each(UNEXPLAINED)('C-10 persists and returns a pinned %s snapshot, as TECHNICAL does', async (reason) => {
    const first = provider('alpha', declinedSnapshot(reason));
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL_AND_DECLINE');

    const charge = await w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' });

    expect(charge.provider).toBe('alpha');
    expect(charge.snapshot.status).toBe('DECLINED');
    expect(charge.snapshot.declineReason).toBe(reason);
    expect(w.charges.all()).toHaveLength(1);
    expect(first.calls).toHaveLength(1);
    expect(second.calls).toHaveLength(0);
  });

  it('C-11 throws the typed UNKNOWN decline a pinned adapter threw, never NoProviderSucceededError', async () => {
    const first = provider('alpha', async () => {
      throw new ChargeDeclinedError('alpha', 'UNKNOWN', 'declined: UNKNOWN');
    });
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL_AND_DECLINE');

    await expect(w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' })).rejects.toMatchObject({
      name: 'ChargeDeclinedError',
      reason: 'UNKNOWN',
    });
    expect(second.calls).toHaveLength(0);
  });

  it('C-12 throws a pinned bare 402 as the CARD_DECLINED that TECHNICAL gives it', async () => {
    const first = provider('alpha', async () => {
      throw new ProviderRequestError('alpha', 'payment required', { httpStatus: 402 });
    });
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL_AND_DECLINE');

    await expect(w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' })).rejects.toMatchObject({
      name: 'ChargeDeclinedError',
      reason: 'CARD_DECLINED',
    });
    expect(second.calls).toHaveLength(0);
  });

  it('C-13 persists an unexplained decline a pinned probe found after a lost answer', async () => {
    const first = provider(
      'alpha',
      async () => {
        throw Object.assign(new TypeError('fetch failed'), {
          cause: Object.assign(new Error('headers timeout'), { code: 'UND_ERR_HEADERS_TIMEOUT' }),
        });
      },
      {
        probe: async (reference) => ({
          provider: 'alpha',
          providerChargeId: `alpha_${reference}`,
          status: 'DECLINED',
          amount: pixInput().amount,
          method: 'PIX',
        }),
      },
    );
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL_AND_DECLINE');

    const charge = await w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' });

    expect(charge.provider).toBe('alpha');
    expect(charge.snapshot.status).toBe('DECLINED');
    expect(w.charges.all()).toHaveLength(1);
    expect(first.calls).toHaveLength(1);
  });
});

describe('C-14 what a pinned call already does on main, and must keep', () => {
  it.each(POLICIES)('C-14a a pinned KNOWN decline ends with its reason under %s', async (policy) => {
    const first = provider('alpha', declinedSnapshot('INSUFFICIENT_FUNDS'));
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, policy);

    const charge = await w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' });

    expect(charge.snapshot.declineReason).toBe('INSUFFICIENT_FUNDS');
    expect(second.calls).toHaveLength(0);
  });

  it.each(UNEXPLAINED)('C-14b a pinned %s decline is persisted under TECHNICAL', async (reason) => {
    const first = provider('alpha', declinedSnapshot(reason));
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL');

    const charge = await w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' });

    expect(charge.snapshot.status).toBe('DECLINED');
    expect(w.charges.all()).toHaveLength(1);
  });

  it('C-14c a pinned TECHNICAL failure still reports NoProviderSucceededError, and never reaches beta', async () => {
    const first = provider('alpha', async () => {
      throw new ProviderRequestError('alpha', 'rate limited', { httpStatus: 429 });
    });
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL_AND_DECLINE');

    await expect(w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' })).rejects.toMatchObject({
      name: 'NoProviderSucceededError',
    });
    expect(second.calls).toHaveLength(0);
  });

  it.each(UNEXPLAINED)('C-14d an UNPINNED %s decline still cascades to the hosted page', async (reason) => {
    const first = provider('alpha', declinedSnapshot(reason));
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL_AND_DECLINE');

    const charge = await w.gateway.charge(TENANT, pixInput());

    expect(charge.provider).toBe('beta');
    expect(first.calls).toHaveLength(1);
    expect(second.calls).toHaveLength(1);
  });
});

// ── FUT-6219: PagBank's 400 on bad card data is a known refusal ────────────

/**
 * Every body below was MEASURED against sandbox.api.pagseguro.com on
 * 2026-12-04 (POST /orders, the account behind Doppler's `PAGBANK_TOKEN`),
 * except C-29, which is synthetic: the sandbox answered no 422 at all.
 * `parameter_name` keeps PagBank's own `charges[0].payment_method.card.*`.
 */
const LIVE: ResolvedCredentials = { environment: 'SANDBOX', fields: { token: 'tok_live' } };

function pagbankAnswers(status: number, body: unknown) {
  const spy = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 400 ? 'Bad Request' : 'Unprocessable Entity',
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
  vi.stubGlobal('fetch', spy);
  return spy;
}

const card = (field: string) => `charges[0].payment_method.card.${field}`;
const refusal = (parameterName: string | undefined, error?: string, description = 'invalid_parameter') => ({
  error_messages: [
    {
      code: '40002',
      ...(error ? { error } : {}),
      description,
      ...(parameterName ? { parameter_name: parameterName } : {}),
    },
  ],
});

/** A buyer whose details PagBank takes — only the card is wrong. */
const buyerCard = (token = 'tok_ok'): ChargeInput => ({
  ...cardInput('order-cd1', token),
  customer: { name: 'Ana Buyer', email: 'ana@example.com', taxId: '12345678909' },
});

interface CardRow {
  id: string;
  label: string;
  status: number;
  body: unknown;
  reason: DeclineReason;
}

const CARD_DATA_ROWS: CardRow[] = [
  { id: 'C-20', label: 'a card number too short', status: 400, body: refusal(card('number')), reason: 'INVALID_CARD' },
  { id: 'C-21', label: 'a card number with letters', status: 400, body: refusal(card('number')), reason: 'INVALID_CARD' },
  { id: 'C-22', label: 'a card number no brand owns', status: 400, body: refusal(card('number'), 'BRAND_NOT_FOUND'), reason: 'INVALID_CARD' },
  { id: 'C-23', label: 'an expiry month of 13', status: 400, body: refusal(card('exp_month')), reason: 'INVALID_CARD' },
  { id: 'C-24', label: 'a CVV of the wrong length or with letters', status: 400, body: refusal(card('security_code')), reason: 'INVALID_CARD' },
  { id: 'C-25', label: 'an empty holder name', status: 400, body: refusal(card('holder.name')), reason: 'INVALID_CARD' },
  { id: 'C-26', label: 'an encrypted card whose data is malformed', status: 400, body: refusal(card('encrypted'), 'INVALID_ENCRYPTED_DATA'), reason: 'INVALID_CARD' },
  { id: 'C-27', label: 'an encrypted card no brand owns', status: 400, body: refusal(card('encrypted'), 'BRAND_NOT_FOUND'), reason: 'INVALID_CARD' },
  { id: 'C-28', label: 'a saved card PagBank no longer knows', status: 400, body: refusal(card('id'), 'INVALID_CARD_ID'), reason: 'INVALID_CARD' },
  { id: 'C-29', label: 'a card number refused as 422 (synthetic)', status: 422, body: refusal(card('number')), reason: 'INVALID_CARD' },
];

describe('C-2x a PagBank 400 on bad card data ends the charge with its reason (FUT-6219)', () => {
  for (const policy of POLICIES) {
    it.each(CARD_DATA_ROWS)(`$id ${policy}: $label is $reason, and the hosted page is never reached`, async (row) => {
      const spy = pagbankAnswers(row.status, row.body);
      const second = hostedPage();
      const w = world(pagbankProvider(PT_BR_PAGBANK_COPY), second.adapter, policy, LIVE);

      await expect(w.gateway.charge(TENANT, buyerCard())).rejects.toMatchObject({
        name: 'ChargeDeclinedError',
        reason: row.reason,
      });
      expect(spy).toHaveBeenCalledTimes(1);
      expect(second.calls).toHaveLength(0);
    });
  }
});

/**
 * NOT the buyer's card: our payload, the store's account, or the buyer's other
 * details (which the checkout already words from `classifyPagBankRejection`).
 * Each keeps exactly what `main` does — the 400 is DEFINITELY_NOT_CHARGED and
 * the walk moves on under every policy.
 */
const NOT_CARD_ROWS: { id: string; label: string; body: unknown }[] = [
  { id: 'C-30', label: 'a zero item amount (ours)', body: refusal('items[0].unit_amount', undefined, 'must be between 1 and 9999999900') },
  { id: 'C-31', label: 'installments 0 (ours)', body: refusal('charges[0].payment_method.installments') },
  { id: 'C-32', label: 'an unknown payment type (ours)', body: refusal('charges[0].payment_method.type', undefined, 'allowed values are [BOLETO, CREDIT_CARD, DEBIT_CARD, PIX]') },
  { id: 'C-33', label: 'an invalid notification URL (ours)', body: refusal('notification_urls[0]', undefined, 'invalid notification url') },
  { id: 'C-34', label: "a card encrypted with another account's key (store config, no parameter_name)", body: refusal(undefined) },
  { id: 'C-35', label: 'the buyer e-mail (customer.email)', body: refusal('customer.email', undefined, 'size must be between 5 and 60') },
  { id: 'C-36', label: 'the buyer CPF (customer.tax_id)', body: refusal('customer.tax_id', undefined, 'must be a valid CPF or CNPJ') },
  { id: 'C-37', label: 'a debit 3-D Secure id PagBank does not know', body: refusal('charges[0].payment_method.authentication_method.id', 'INVALID AUTHENTICATION_METHOD.ID') },
  { id: 'C-38', label: 'a Google Pay token PagBank cannot read', body: refusal('charges[0].payment_method.card.wallet.key', 'INVALID_PAYMENT_TOKEN') },
  { id: 'C-39', label: 'an encrypted card already used', body: refusal(card('encrypted'), 'ENCRYPTED CARD ALREADY USED') },
];

describe('C-3x a PagBank 400 that is NOT about the card behaves exactly as on main', () => {
  for (const policy of POLICIES) {
    it.each(NOT_CARD_ROWS)(`$id ${policy}: $label still moves on to the next provider`, async (row) => {
      const spy = pagbankAnswers(400, row.body);
      const second = hostedPage();
      const w = world(pagbankProvider(PT_BR_PAGBANK_COPY), second.adapter, policy, LIVE);

      const charge = await w.gateway.charge(TENANT, buyerCard());

      expect(charge.provider).toBe('beta');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(second.calls).toHaveLength(1);
    });
  }

  it('C-3A another provider\'s bare 400 still moves on: the card reading is PagBank\'s alone', async () => {
    const first = provider('alpha', async () => {
      throw new ProviderRequestError('alpha', 'bad request', {
        httpStatus: 400,
        body: refusal(card('number')),
      });
    });
    const second = hostedPage();
    const w = world(first.adapter, second.adapter, 'TECHNICAL');

    const charge = await w.gateway.charge(TENANT, buyerCard());

    expect(charge.provider).toBe('beta');
  });
});

// ── FUT-6217 needs: a stub token for an UNEXPLAINED decline ────────────────

describe('C-40 the stub can refuse a card without a reason (for the FUT-6217 journey)', () => {
  it('C-40 tok_declined_unexplained is DECLINED with reason UNKNOWN', () => {
    const snapshot = stubCharge('pagbank', cardInput('order-s', 'tok_declined_unexplained'));

    expect(snapshot.status).toBe('DECLINED');
    expect(snapshot.declineReason).toBe('UNKNOWN');
  });

  it('C-41 the existing decline spellings stay CARD_DECLINED', () => {
    for (const token of ['tok_declined', 'tok_declined_4000000000000002', 'card-declined']) {
      expect(isStubDeclinedToken(token)).toBe(true);
      expect(stubCharge('pagbank', cardInput('order-s', token)).declineReason).toBe('CARD_DECLINED');
    }
  });

  it('C-42 under TECHNICAL_AND_DECLINE the unexplained stub decline cascades to the hosted page', async () => {
    const second = hostedPage();
    const w = world(pagbankProvider(PT_BR_PAGBANK_COPY), second.adapter, 'TECHNICAL_AND_DECLINE');

    const charge = await w.gateway.charge(TENANT, buyerCard('tok_declined_unexplained'));

    expect(charge.provider).toBe('beta');
    expect(second.calls).toHaveLength(1);
  });

  it('C-43 under TECHNICAL_AND_DECLINE the known stub decline stops on the first provider', async () => {
    const second = hostedPage();
    const w = world(pagbankProvider(PT_BR_PAGBANK_COPY), second.adapter, 'TECHNICAL_AND_DECLINE');

    const charge = await w.gateway.charge(TENANT, buyerCard('tok_declined'));

    expect(charge.provider).toBe('pagbank');
    expect(charge.snapshot.declineReason).toBe('CARD_DECLINED');
    expect(second.calls).toHaveLength(0);
  });
});

// ── FUT-6193 / FUT-6219 fix round 1: what the BUYER and the OPERATOR receive ─

/** One PagBank alone: the default store (`TECHNICAL`, no second provider). */
function soloWorld(policy: FailoverPolicy, reports: ProviderFailureReport[] = []) {
  const credentials = createMemoryCredentialStore();
  const adapter = pagbankProvider(PT_BR_PAGBANK_COPY);
  const gateway = createPaymentsGateway({
    providers: defineProviders({ pagbank: adapter }),
    credentials,
    charges: createMemoryChargeStore(),
    webhooks: createMemoryWebhookInbox(),
    attempts: createMemoryAttemptLedger(),
    failoverPolicy: policy,
    onProviderFailure: (report) => {
      reports.push(report);
    },
  });
  credentials.set(TENANT, 'pagbank', LIVE);
  return gateway;
}

const quietLog = { warn: vi.fn(), error: vi.fn(), providerFailure: vi.fn() };
const failureContextOf = (): FailureContext => ({
  copy: PT_BR_CHECKOUT_COPY,
  log: quietLog,
  ref: 'order-cd1',
  method: 'CARD',
});

/** What the buyer's charge route answers for whatever the gateway threw. */
const buyerReceives = async (charge: Promise<unknown>) => {
  const error = await charge.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeDefined();
  return checkoutRefusalFor(failureContextOf(), error);
};

describe('C-5x what the buyer receives for a thrown, classified decline (ADR 0447)', () => {
  for (const policy of POLICIES) {
    it(`C-50 ${policy}: a card-data 400 answers the card reason, never the provider failing`, async () => {
      pagbankAnswers(400, refusal(card('security_code')));

      const refusal_ = await buyerReceives(soloWorld(policy).charge(TENANT, buyerCard()));

      expect(refusal_.status).toBe(400);
      expect(refusal_.body).toMatchObject({ code: 'CARD_DECLINED', declineReason: 'INVALID_CARD', field: null });
      expect(refusal_.body.message).toBe(PT_BR_CHECKOUT_COPY.cardRefused);
      expect(refusal_.body.message).not.toBe(PT_BR_CHECKOUT_COPY.genericProviderRefusal);
    });
  }

  it('C-51 a pinned unexplained decline thrown with UNKNOWN answers that reason', async () => {
    const first = provider('alpha', async () => {
      throw new ChargeDeclinedError('alpha', 'UNKNOWN', 'declined');
    });
    const w = world(first.adapter, hostedPage().adapter, 'TECHNICAL_AND_DECLINE');

    const got = await buyerReceives(w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' }));

    expect(got).toMatchObject({ status: 400, body: { code: 'CARD_DECLINED', declineReason: 'UNKNOWN' } });
  });

  it('C-52 a pinned bare 402 answers CARD_DECLINED', async () => {
    const first = provider('alpha', async () => {
      throw new ProviderRequestError('alpha', 'payment required', { httpStatus: 402 });
    });
    const w = world(first.adapter, hostedPage().adapter, 'TECHNICAL_AND_DECLINE');

    const got = await buyerReceives(w.gateway.charge(TENANT, pixInput(), { provider: 'alpha' }));

    expect(got).toMatchObject({ status: 400, body: { code: 'CARD_DECLINED', declineReason: 'CARD_DECLINED' } });
  });

  it('C-53 a thrown known decline answers its own reason', async () => {
    const first = provider('alpha', async () => {
      throw new ChargeDeclinedError('alpha', 'INSUFFICIENT_FUNDS', 'no funds');
    });
    const w = world(first.adapter, hostedPage().adapter, 'TECHNICAL');

    const got = await buyerReceives(w.gateway.charge(TENANT, pixInput()));

    expect(got).toMatchObject({ status: 400, body: { code: 'CARD_DECLINED', declineReason: 'INSUFFICIENT_FUNDS' } });
  });

  it('C-54 a card-data 400 mixed with a non-card 400 is NOT touched: the exact main body (chain exhausted)', async () => {
    pagbankAnswers(400, refusal('items[0].unit_amount', undefined, 'must be between 1 and 9999999900'));

    const got = await buyerReceives(soloWorld('TECHNICAL').charge(TENANT, buyerCard()));

    expect(got).toEqual({
      status: 502,
      body: { code: 'PAYMENT_UNAVAILABLE', message: PT_BR_CHECKOUT_COPY.chainExhausted('CARD'), field: null },
    });
  });
});

describe('C-6x the operator keeps the PagBank exchange of a card-data 400 (FUT-4074, FUT-489)', () => {
  it('C-60 the provider-failure report keeps httpStatus, providerCodes and the refused field', async () => {
    pagbankAnswers(400, refusal(card('security_code')));
    const reports: ProviderFailureReport[] = [];

    await soloWorld('TECHNICAL', reports).charge(TENANT, buyerCard()).catch(() => undefined);

    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      httpStatus: 400,
      providerCodes: ['40002'],
      reasons: [{ code: '40002', parameterName: card('security_code') }],
    });
  });

  it('C-61 the report built from the thrown decline itself reads through to the 400', async () => {
    pagbankAnswers(400, refusal(card('number')));
    const error = await soloWorld('TECHNICAL').charge(TENANT, buyerCard()).catch((thrown: unknown) => thrown);

    expect(describeProviderFailure({ path: 'CHARGE', merchant: TENANT, provider: 'pagbank', error })).toMatchObject({
      httpStatus: 400,
      providerCodes: ['40002'],
    });
    expect(providerRejectionReasons(error)).toEqual([
      { code: '40002', description: 'invalid_parameter', parameterName: card('number') },
    ]);
    expect(providerExchangeReport('charge', error)).toContain('HTTP 400');
  });

  it('C-62 the activation evidence keeps the request/response pair (rawExchange)', async () => {
    pagbankAnswers(400, refusal(card('security_code')));
    const error = await soloWorld('TECHNICAL').charge(TENANT, buyerCard()).catch((thrown: unknown) => thrown);

    const failure = failureFor(error, { platformApproval: 'approval' });

    expect(failure.providerMessage).toContain('→ POST');
    expect(failure.providerMessage).toContain('/orders');
  });
});
