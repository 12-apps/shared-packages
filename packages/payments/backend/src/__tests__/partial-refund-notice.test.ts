import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPaymentsGateway } from '../core/gateway';
import type { NormalizedWebhookEvent } from '../core/webhook-event-types';
import { refundableCents } from '../core/refundable';
import { defineProviders } from '../core/registry';
import type { MerchantRef, RefundSnapshot } from '../core/types';
import { createWebhookReactor, type WebhookReactorPorts } from '../core/webhook-reactor';
import {
  createMemoryAttemptLedger,
  createMemoryChargeStore,
  createMemoryCredentialStore,
  type MemoryChargeStore,
} from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { itauProvider } from '../providers/itau';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_ITAU_COPY, PT_BR_PAGBANK_COPY, PT_BR_STONE_COPY } from '../providers/pt-BR';
import { stoneProvider } from '../providers/stone';

/**
 * A provider's notice of a PART refund is not a reversal of the payment
 * (FUT-8477). Driven from the wire: the real adapters, the real pipeline and
 * reactor, memory stores, and a payable that does what a host does.
 *
 * No provider document says whether Pagar.me's `canceled_amount` is the total
 * so far or this refund alone, so the Stone cases run in both readings.
 */

const TOTAL = 7_100;
const PART = 1_000;
const REST = TOTAL - PART;
const MERCHANT: MerchantRef = { kind: 'TENANT', id: 'store_1' };
const ORDER = 'order_1';

/** The new port: a part went back, the payable stays settled. */
interface PartFacts {
  reference: string;
  providerChargeId: string;
  providerRefundId: string | null;
  /** This part alone, or null when the notice does not say. */
  refundedCents: number | null;
  /** Everything known to have gone back on the charge, this part included. */
  totalRefundedCents: number;
  /** The provider's figures can be read two ways: a person must look. */
  uncertain?: boolean;
}

interface Payable {
  status: 'PAID' | 'FAILED';
  /** Times the payable left PAID, and the cents each one named. */
  reversals: number[];
  parts: PartFacts[];
}

interface Harness {
  payable: Payable;
  gateway: ReturnType<typeof createPaymentsGateway>;
  charges: MemoryChargeStore;
  /** What the package keeps on the stored charge. */
  stored(): { status: string; refunded: number };
  deliver(body: unknown, headers?: Record<string, string>): Promise<NormalizedWebhookEvent[]>;
  refundPart(cents: number): Promise<RefundSnapshot>;
}

interface Setup {
  provider: 'stone' | 'itau' | 'pagbank';
  chargeId: string;
  fields: Record<string, string>;
  wrapCharges?: (charges: MemoryChargeStore) => MemoryChargeStore;
  /** Runs before each host reaction; throwing is a host that failed. */
  beforeReaction?: () => void;
}

async function harness(setup: Setup): Promise<Harness> {
  const charges = createMemoryChargeStore();
  await charges.create({
    merchant: MERCHANT,
    reference: ORDER,
    snapshot: {
      provider: setup.provider,
      providerChargeId: setup.chargeId,
      reference: ORDER,
      status: 'PAID',
      amount: { amountCents: TOTAL, currency: 'BRL' },
      method: 'PIX',
    },
  });
  const payable: Payable = { status: 'PAID', reversals: [], parts: [] };
  const ports: WebhookReactorPorts & {
    recordPartialRefund(facts: PartFacts, merchant: MerchantRef): Promise<void>;
  } = {
    settlePayable: async () => undefined,
    payableIsOpen: async () => false,
    recordDispute: async () => undefined,
    referenceOf: async (_merchant, provider, id) =>
      (await charges.findByProviderChargeId(provider, id))?.reference ?? null,
    async parkReversal({ refundedCents }) {
      setup.beforeReaction?.();
      if (payable.status !== 'PAID') return;
      payable.status = 'FAILED';
      payable.reversals.push(refundedCents);
    },
    async recordPartialRefund(facts) {
      setup.beforeReaction?.();
      payable.parts.push(facts);
    },
  };
  const credentials = createMemoryCredentialStore();
  credentials.set(MERCHANT, setup.provider, { environment: 'SANDBOX', fields: setup.fields });
  const gateway = createPaymentsGateway({
    providers: defineProviders({
      stone: stoneProvider(PT_BR_STONE_COPY),
      itau: itauProvider(PT_BR_ITAU_COPY),
      pagbank: pagbankProvider(PT_BR_PAGBANK_COPY),
    }),
    credentials,
    charges: setup.wrapCharges?.(charges) ?? charges,
    webhooks: createMemoryWebhookInbox(),
    attempts: createMemoryAttemptLedger(),
    onWebhookEvent: createWebhookReactor(ports),
  });
  return {
    payable,
    gateway,
    charges,
    stored() {
      const snapshot = charges.all()[0]?.snapshot;
      return { status: snapshot?.status ?? 'none', refunded: snapshot?.refundedAmount?.amountCents ?? 0 };
    },
    deliver: (body, headers = {}) =>
      gateway.handleWebhook(MERCHANT, {
        provider: setup.provider,
        rawBody: JSON.stringify(body),
        headers,
      }),
    refundPart: (cents) =>
      gateway.refund(MERCHANT, setup.provider, {
        providerChargeId: setup.chargeId,
        amount: { amountCents: cents, currency: 'BRL' },
      }),
  };
}

const untouched: Pick<Payable, 'status' | 'reversals'> = { status: 'PAID', reversals: [] };
const reversedOnce: Pick<Payable, 'status' | 'reversals'> = { status: 'FAILED', reversals: [TOTAL] };

afterEach(() => vi.unstubAllGlobals());

// ─── Stone ───────────────────────────────────────────────────────────────────

const STONE_CHARGE = 'ch_1';
const STONE_AUTH = { authorization: `Basic ${Buffer.from('u:p').toString('base64')}` };

interface StoneNotice {
  hook: string;
  type?: string;
  canceled?: number;
  /** The cancel operation the charge carries: its own id and its own amount. */
  op?: { id: string; amount: number; type?: string; state?: string };
  status?: string;
}

function stoneCharge({ canceled, op, status = 'paid' }: Omit<StoneNotice, 'hook'>) {
  return {
    id: STONE_CHARGE,
    status,
    amount: TOTAL,
    paid_amount: TOTAL,
    currency: 'BRL',
    payment_method: 'pix',
    ...(canceled === undefined ? {} : { canceled_amount: canceled }),
    ...(op
      ? { last_transaction: { id: op.id, amount: op.amount, operation_type: op.type ?? 'cancel', status: op.state ?? 'refunded' } }
      : {}),
  };
}

const stoneNotice = (notice: StoneNotice) => ({
  id: notice.hook,
  type: notice.type ?? 'charge.partial_canceled',
  data: { ...stoneCharge(notice), order: { id: 'or_1', code: ORDER } },
});

const stone = (more: Partial<Setup> = {}) =>
  harness({
    provider: 'stone',
    chargeId: STONE_CHARGE,
    fields: { secretKey: 's', publicKey: 'p', webhookUser: 'u', webhookPassword: 'p' },
    ...more,
  });

const tellStone = (h: Harness, notice: StoneNotice) => h.deliver(stoneNotice(notice), STONE_AUTH);

/** Pagar.me's DELETE answers with the charge, carrying the cancel operation it just made. */
function answerStoneRefund(op: NonNullable<StoneNotice['op']>, canceled: number, status: string) {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(stoneCharge({ canceled, op, status })), { status: 200 }));
}

describe('Stone: a part refund notice', () => {
  it.each(['paid', 'partial_canceled'])('keeps the payable PAID and names the part (charge reads %s)', async (status) => {
    const row = await stone();
    await tellStone(row, { hook: 'h1', canceled: PART, op: { id: 'tran_1', amount: PART }, status });
    expect(row.payable).toMatchObject(untouched);
    expect(row.payable.parts).toEqual([
      expect.objectContaining({
        reference: ORDER,
        providerChargeId: STONE_CHARGE,
        providerRefundId: 'tran_1',
        refundedCents: PART,
        totalRefundedCents: PART,
      }),
    ]);
  });

  it('records the part on the stored charge', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1', canceled: PART, op: { id: 'tran_1', amount: PART } });
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
  });

  it('with no operation on the charge, still keeps it PAID and records the part', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1', canceled: PART });
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
  });

  it('never reads the payment operation as the refund', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1', canceled: PART, op: { id: 'tran_0', amount: TOTAL, type: 'auth_and_capture' } });
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored().refunded).toBe(PART);
  });

  it('never counts more than canceled_amount, whatever the operation says', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1', canceled: PART, op: { id: 'tran_1', amount: TOTAL } });
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored().refunded).toBe(PART);
  });

  it('that names no amount at all moves nothing and records nothing', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1' });
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored()).toEqual({ status: 'PAID', refunded: 0 });
  });

  it('of the whole amount is a whole reversal', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1', canceled: TOTAL, op: { id: 'tran_1', amount: TOTAL } });
    expect(h.payable).toMatchObject(reversedOnce);
    expect(h.payable.parts).toEqual([]);
  });
});

describe.each([
  ['the total so far', 'soFar' as const],
  ['this refund alone', 'own' as const],
])('Stone: parts, when canceled_amount is %s', (_name, reading) => {
  const canceledOf = (soFar: number, own: number) => ({ soFar, own })[reading];
  const first: StoneNotice = { hook: 'h1', canceled: PART, op: { id: 'tran_1', amount: PART } };

  it('two parts below the whole keep it PAID, 3000 back', async () => {
    const h = await stone();
    await tellStone(h, first);
    await tellStone(h, { hook: 'h2', canceled: canceledOf(3_000, 2_000), op: { id: 'tran_2', amount: 2_000 } });
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: 3_000 });
  });

  it('two equal parts are two refunds', async () => {
    const h = await stone();
    await tellStone(h, first);
    await tellStone(h, { hook: 'h2', canceled: canceledOf(2_000, PART), op: { id: 'tran_2', amount: PART } });
    expect(h.payable.parts).toHaveLength(2);
    expect(h.stored().refunded).toBe(2_000);
  });

  it('parts that add up to the whole reverse it once, at the last one', async () => {
    const h = await stone();
    await tellStone(h, first);
    expect(h.payable).toMatchObject(untouched);
    await tellStone(h, { hook: 'h2', canceled: canceledOf(TOTAL, REST), op: { id: 'tran_2', amount: REST } });
    expect(h.payable).toMatchObject(reversedOnce);
    expect(h.stored()).toEqual({ status: 'REFUNDED', refunded: TOTAL });
  });
});

describe('Stone: a second part with no operation can be read two ways', () => {
  it.each([
    ['2000 after 1000', 2_000],
    ['6100 after 1000, whole in one reading only', REST],
  ])('%s: PAID, the lower total, listed for a person', async (_name, canceled) => {
    const row = await stone();
    await tellStone(row, { hook: 'h1', canceled: PART });
    await tellStone(row, { hook: 'h2', canceled });
    expect(row.payable).toMatchObject(untouched);
    expect(row.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: canceled });
    expect(row.payable.parts.at(-1)).toMatchObject({ totalRefundedCents: canceled, uncertain: true });
  });
});

describe('Stone: a part whose notice was lost, then a read of the charge', () => {
  const lost = { id: 'tran_2', amount: PART };
  const read = async (h: Harness, status: string) => {
    answerStoneRefund(lost, 3_000, status);
    return h.gateway.refreshCharge(MERCHANT, 'stone', STONE_CHARGE);
  };
  const noticed = async () => {
    const row = await stone();
    await tellStone(row, { hook: 'h1', canceled: 2_000, op: { id: 'tran_1', amount: 2_000 } });
    return row;
  };

  it('the row takes what the charge shows gone, and the host hears nothing', async () => {
    const h = await noticed();
    await read(h, 'partial_canceled');
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: 3_000 });
    expect(h.payable).toMatchObject(untouched);
    expect(h.payable.parts).toHaveLength(1);
  });

  it('the reader is given no refunded total: a refund in doubt is still not proven', async () => {
    const h = await noticed();
    const seen = await read(h, 'partial_canceled');
    expect(seen).not.toHaveProperty('refundedAmount');
    expect(seen).not.toHaveProperty('returnedAtLeast');
    expect(refundableCents(seen)).toBeNull();
  });

  it('its late notice is told once, at the right total', async () => {
    const h = await noticed();
    await read(h, 'partial_canceled');
    await tellStone(h, { hook: 'h2', canceled: 3_000, op: lost });
    await tellStone(h, { hook: 'h3', canceled: 3_000, op: lost });
    expect(h.payable.parts.map((part) => part.totalRefundedCents)).toEqual([2_000, 3_000]);
    expect(h.stored().refunded).toBe(3_000);
  });
});

describe('Stone: our own part is on its way when another part is told', () => {
  const ours = { id: 'tran_1', amount: 2_000 };
  const other = { id: 'tran_2', amount: PART };
  const asked = async (named: boolean) => {
    const row = await stone();
    answerStoneRefund({ ...ours, state: 'pending', type: named ? 'cancel' : 'unknown' }, 2_000, 'paid');
    expect((await row.refundPart(2_000)).status).toBe('PENDING');
    return row;
  };

  it('only the other part is back: ours can still fail', async () => {
    const h = await asked(true);
    await tellStone(h, { hook: 'h1', canceled: 3_000, op: other });
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
    expect(h.payable.parts).toEqual([expect.objectContaining({ refundedCents: PART, totalRefundedCents: PART })]);
  });

  it.each([
    ['ours is told first', ['ours', 'other']],
    ['ours is told last', ['other', 'ours']],
  ] as const)('both back, %s: 3000 back, and only the other part is news', async (_name, order) => {
    const row = await asked(true);
    const op = { ours, other };
    for (const each of order) await tellStone(row, { hook: each, canceled: 3_000, op: op[each] });
    expect(row.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: 3_000 });
    expect(row.payable).toMatchObject(untouched);
    expect(row.payable.parts.map((part) => part.providerRefundId)).toEqual(['tran_2']);
  });

  it('with no operation named, it sets no figure and is listed for a person', async () => {
    const h = await asked(false);
    await tellStone(h, { hook: 'h1', canceled: 3_000 });
    expect(h.stored()).toEqual({ status: 'PAID', refunded: 0 });
    expect(h.payable).toMatchObject(untouched);
    expect(h.payable.parts).toEqual([expect.objectContaining({ refundedCents: 3_000, uncertain: true })]);
  });
});

describe('Stone: the same refund told again', () => {
  const part = (hook: string): StoneNotice => ({ hook, canceled: PART, op: { id: 'tran_1', amount: PART } });

  it('the same delivery twice counts once', async () => {
    const h = await stone();
    await tellStone(h, part('h1'));
    await tellStone(h, part('h1'));
    expect(h.payable.parts).toHaveLength(1);
    expect(h.stored().refunded).toBe(PART);
  });

  it('under another delivery id counts once', async () => {
    const h = await stone();
    await tellStone(h, part('h1'));
    await tellStone(h, part('h2'));
    expect(h.payable).toMatchObject(untouched);
    expect(h.payable.parts).toHaveLength(1);
    expect(h.stored().refunded).toBe(PART);
  });

  it('a host that failed on the first try hears it on the redelivery, counted once', async () => {
    let fail = true;
    const h = await stone({
      beforeReaction: () => {
        if (fail) throw new Error('host down');
      },
    });
    await expect(tellStone(h, part('h1'))).rejects.toThrow('host down');
    fail = false;
    await tellStone(h, part('h1'));
    expect(h.payable).toMatchObject(untouched);
    expect(h.payable.parts).toHaveLength(1);
    expect(h.stored().refunded).toBe(PART);
  });

  it('a part told late, after the whole, changes nothing', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h9', type: 'charge.refunded', canceled: TOTAL, status: 'canceled' });
    await tellStone(h, part('h1'));
    expect(h.payable).toMatchObject(reversedOnce);
    expect(h.payable.parts).toEqual([]);
  });
});

describe('Stone: whole refund and chargeback stay as today', () => {
  it.each([
    ['canceled_amount', { canceled: TOTAL }],
    ['no canceled_amount', {}],
  ])('charge.refunded with %s reverses it once', async (_name, more) => {
    const row = await stone();
    const whole: StoneNotice = { hook: 'h1', type: 'charge.refunded', status: 'canceled', ...more };
    await tellStone(row, whole);
    await tellStone(row, whole);
    expect(row.payable).toMatchObject(reversedOnce);
  });

  it('charge.refunded after a part reverses it, and the stored charge owes nothing', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1', canceled: PART, op: { id: 'tran_1', amount: PART } });
    expect(h.payable).toMatchObject(untouched);
    await tellStone(h, {
      hook: 'h2', type: 'charge.refunded', canceled: TOTAL, op: { id: 'tran_2', amount: REST }, status: 'canceled',
    });
    expect(h.payable).toMatchObject(reversedOnce);
    expect(h.stored()).toEqual({ status: 'REFUNDED', refunded: TOTAL });
  });

  it('charge.chargedback is still an event nobody acts on', async () => {
    const h = await stone();
    const events = await tellStone(h, { hook: 'h1', type: 'charge.chargedback', status: 'chargedback' });
    expect(events.map((event) => event.type)).toEqual(['UNKNOWN']);
    expect(h.payable).toEqual({ status: 'PAID', reversals: [], parts: [] });
  });
});

describe('Stone: our own part refund, then its notice', () => {
  const op = { id: 'tran_1', amount: PART };

  it.each(['paid', 'partial_canceled'])('counts once and tells the host nothing new (answer reads %s)', async (status) => {
    const row = await stone();
    answerStoneRefund(op, PART, status);
    await row.refundPart(PART);
    await tellStone(row, { hook: 'h1', canceled: PART, op });
    expect(row.payable).toEqual({ status: 'PAID', reversals: [], parts: [] });
    expect(row.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
  });

  it('is on the stored charge before any notice, under the operation id', async () => {
    const h = await stone();
    answerStoneRefund(op, PART, 'paid');
    const answer = await h.refundPart(PART);
    expect(answer.providerRefundId).toBe('tran_1');
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
  });

  it('the notice first, then the answer: counted once', async () => {
    const h = await stone();
    await tellStone(h, { hook: 'h1', canceled: PART, op });
    answerStoneRefund(op, PART, 'paid');
    await h.refundPart(PART);
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored().refunded).toBe(PART);
  });

  it('the answer lost: the notice alone records it', async () => {
    const h = await stone();
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('socket closed');
    });
    await expect(h.refundPart(PART)).rejects.toThrow();
    await tellStone(h, { hook: 'h1', canceled: PART, op });
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored().refunded).toBe(PART);
  });

  it('then the rest from the panel: the notice reverses it', async () => {
    const h = await stone();
    answerStoneRefund(op, PART, 'paid');
    await h.refundPart(PART);
    await tellStone(h, { hook: 'h1', canceled: PART, op });
    expect(h.payable).toMatchObject(untouched);
    await tellStone(h, { hook: 'h2', canceled: REST, op: { id: 'tran_2', amount: REST } });
    expect(h.payable).toMatchObject(reversedOnce);
  });

  it('a store that cannot write does not turn an accepted refund into a failure', async () => {
    const h = await stone({
      wrapCharges: (charges) =>
        new Proxy(charges, {
          get(target, key) {
            const value: unknown = Reflect.get(target, key);
            if (typeof value !== 'function' || String(key).startsWith('find')) return value;
            return async () => {
              throw new Error('store down');
            };
          },
        }),
    });
    answerStoneRefund(op, PART, 'paid');
    await expect(h.refundPart(PART)).resolves.toMatchObject({ amount: { amountCents: PART } });
  });
});

// ─── Itaú ────────────────────────────────────────────────────────────────────

const TXID = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
const E2E = 'E60701190202609301200abcdefghijk';

interface Devolucao {
  id: string;
  rtrId: string;
  valor: string;
  status: string;
}

const devolucao = (id: string, cents: number, status = 'DEVOLVIDO'): Devolucao => ({
  id,
  rtrId: `D60701190${id}`,
  valor: (cents / 100).toFixed(2),
  status,
});

/** An Itaú whose Pix is `back`: the list is live, as the bank's is. */
async function itau(back: Devolucao[], firstAnswer = 'DEVOLVIDO') {
  const pix = [{ endToEndId: E2E, txid: TXID, valor: '71.00', devolucoes: back }];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = (): unknown => {
      if (/\/(jwt|oauth\/token)$/.test(url)) return { access_token: 't', expires_in: 300 };
      if (init.method !== 'PUT') return { txid: TXID, status: 'CONCLUIDA', valor: { original: '71.00' }, pix };
      const { valor } = JSON.parse(String(init.body)) as { valor: string };
      const answered = devolucao(url.split('/').pop() ?? '', Math.round(Number(valor) * 100), firstAnswer);
      back.push(answered);
      return answered;
    };
    return new Response(JSON.stringify(body()), { status: 200 });
  });
  const base = await harness({
    provider: 'itau',
    chargeId: TXID,
    fields: { clientId: 'c', clientSecret: 's', pixKey: 'loja@example.com' },
  });
  return { ...base, notify: () => base.deliver({ pix }) };
}

describe('Itaú: a devolução notice', () => {
  it('of a part keeps the payable PAID and names the part', async () => {
    const h = await itau([devolucao('R1', PART)]);
    await h.notify();
    expect(h.payable).toMatchObject(untouched);
    expect(h.payable.parts).toEqual([
      expect.objectContaining({
        reference: ORDER, providerChargeId: TXID, providerRefundId: 'R1', refundedCents: PART, totalRefundedCents: PART,
      }),
    ]);
  });

  it('of a part is on the stored charge', async () => {
    const h = await itau([devolucao('R1', PART)]);
    await h.notify();
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
  });

  it('of a second part moves the stored total', async () => {
    const back = [devolucao('R1', PART)];
    const h = await itau(back);
    await h.notify();
    back.push(devolucao('R2', 2_000));
    await h.notify();
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: 3_000 });
  });

  it('of a second part names only the second', async () => {
    const back = [devolucao('R1', PART)];
    const h = await itau(back);
    await h.notify();
    back.push(devolucao('R2', 2_000));
    await h.notify();
    expect(h.payable).toMatchObject(untouched);
    expect(h.payable.parts.map((part) => part.refundedCents)).toEqual([PART, 2_000]);
  });

  it('of the part that completes the whole reverses it once', async () => {
    const back = [devolucao('R1', PART)];
    const h = await itau(back);
    await h.notify();
    expect(h.payable).toMatchObject(untouched);
    back.push(devolucao('R2', REST));
    await h.notify();
    expect(h.payable).toMatchObject(reversedOnce);
    expect(h.stored()).toEqual({ status: 'REFUNDED', refunded: TOTAL });
  });

  it('of the whole reverses it once, however often it is told', async () => {
    const h = await itau([devolucao('R1', TOTAL)]);
    await h.notify();
    await h.notify();
    expect(h.payable).toMatchObject(reversedOnce);
    expect(h.payable.parts).toEqual([]);
  });

  it('of a part told twice counts once', async () => {
    const h = await itau([devolucao('R1', PART)]);
    await h.notify();
    await h.notify();
    expect(h.payable.parts).toHaveLength(1);
    expect(h.stored().refunded).toBe(PART);
  });

  it('that did not go back moves nothing', async () => {
    const h = await itau([devolucao('R1', PART, 'NAO_REALIZADO')]);
    await h.notify();
    expect(h.payable).toEqual({ status: 'PAID', reversals: [], parts: [] });
    expect(h.stored()).toEqual({ status: 'PAID', refunded: 0 });
  });

  it('of our own part that did not go back leaves nothing counted', async () => {
    const back: Devolucao[] = [];
    const h = await itau(back, 'EM_PROCESSAMENTO');
    await h.refundPart(PART);
    for (const made of back) made.status = 'NAO_REALIZADO';
    await h.notify();
    expect(h.payable).toEqual({ status: 'PAID', reversals: [], parts: [] });
    expect(h.stored()).toEqual({ status: 'PAID', refunded: 0 });
  });

  it.each(['DEVOLVIDO', 'EM_PROCESSAMENTO'])('of our own part, answered %s first, tells the host nothing new', async (first) => {
    const back: Devolucao[] = [];
    const row = await itau(back, first);
    await row.refundPart(PART);
    for (const made of back) made.status = 'DEVOLVIDO';
    await row.notify();
    expect(row.payable).toEqual({ status: 'PAID', reversals: [], parts: [] });
    expect(row.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
  });
});

// ─── PagBank: the control ────────────────────────────────────────────────────

describe('PagBank: as today', () => {
  const order = (status: string, refunded: number) => ({
    id: 'ORDE_1',
    reference_id: ORDER,
    charges: [
      {
        id: 'CHAR_1',
        reference_id: ORDER,
        status,
        amount: { value: TOTAL, currency: 'BRL', summary: { total: TOTAL, paid: TOTAL, refunded } },
        payment_method: { type: 'PIX' },
      },
    ],
  });
  const pagbank = async (body: unknown) => {
    const base = await harness({ provider: 'pagbank', chargeId: 'CHAR_1', fields: { token: 'tok' } });
    const { createHash } = await import('node:crypto');
    const signature = createHash('sha256').update(`tok-${JSON.stringify(body)}`).digest('hex');
    await base.deliver(body, { 'x-authenticity-token': signature });
    return base;
  };

  it('a part keeps the payable PAID and is on the stored charge', async () => {
    const h = await pagbank(order('PAID', PART));
    expect(h.payable).toMatchObject(untouched);
    expect(h.stored()).toEqual({ status: 'PARTIALLY_REFUNDED', refunded: PART });
  });

  it('the whole reverses it once', async () => {
    const h = await pagbank(order('CANCELED', TOTAL));
    expect(h.payable).toMatchObject(reversedOnce);
  });
});
