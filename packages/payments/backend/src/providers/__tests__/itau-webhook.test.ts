import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPaymentsGateway } from '../../core/gateway';
import { defineProviders } from '../../core/registry';
import type { ChargeSnapshot, MerchantRef, WebhookDelivery } from '../../core/types';
import { createWebhookReactor } from '../../core/webhook-reactor';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../../memory';
import { createMemoryWebhookInbox } from '../../memory-webhook-inbox';
import { STUB_CREDS } from '../../__tests__/fixtures';
import { itauProvider, NAME } from '../itau';
import { PT_BR_ITAU_COPY } from '../pt-BR';
import { E2E, paidCob, SANDBOX_CREDS, stubItauFetch, TXID } from './itau-fetch';

/**
 * The Itaú webhook: unsigned by design (BACEN registration takes a URL and
 * nothing else), so a delivery is believed only when Itaú confirms it when
 * re-asked, and what it reports comes from that answer, never the body.
 */

afterEach(() => {
  vi.unstubAllGlobals();
});

function delivery(body: unknown): WebhookDelivery {
  return { provider: NAME, rawBody: typeof body === 'string' ? body : JSON.stringify(body), headers: {} };
}

const GENUINE = { pix: [{ endToEndId: E2E, txid: TXID, valor: '12.50', horario: '2026-09-30T12:00:00Z' }] };

describe('itau webhook verify', () => {
  it('accepts a delivery whose Pix the cob really received', async () => {
    const calls = stubItauFetch(() => ({ body: paidCob('12.50') }));
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(GENUINE), SANDBOX_CREDS)).resolves.toBe(true);
    expect(calls.at(-1)?.url).toMatch(new RegExp(`/cob/${TXID}$`));
  });

  it('needs no header at all — a genuine Itau delivery carries none a merchant could configure', async () => {
    stubItauFetch(() => ({ body: paidCob('12.50') }));
    const bare = { ...delivery(GENUINE), headers: {} };
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(bare, SANDBOX_CREDS)).resolves.toBe(true);
  });

  it('refuses a forged end-to-end id the cob never received', async () => {
    stubItauFetch(() => ({ body: paidCob('12.50') }));
    const forged = { pix: [{ ...GENUINE.pix[0], endToEndId: 'E00000000FORGED' }] };
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(forged), SANDBOX_CREDS)).resolves.toBe(false);
  });

  it('refuses the whole delivery when any one entry fails to confirm', async () => {
    stubItauFetch((call) => (call.url.endsWith(`/cob/${TXID}`) ? { body: paidCob('12.50') } : undefined));
    const mixed = { pix: [GENUINE.pix[0], { endToEndId: 'E2', txid: 'OTHERTXIDOTHERTXIDOTHERTXID1' }] };
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(mixed), SANDBOX_CREDS)).resolves.toBe(false);
  });

  it('refuses a body that is not JSON, or names no cob', async () => {
    const adapter = itauProvider(PT_BR_ITAU_COPY);
    stubItauFetch(() => ({ body: paidCob('12.50') }));
    await expect(adapter.webhook.verify(delivery('not json'), SANDBOX_CREDS)).resolves.toBe(false);
    await expect(adapter.webhook.verify(delivery({ pix: [{ endToEndId: E2E }] }), SANDBOX_CREDS)).resolves.toBe(false);
  });

  it('refuses an oversized batch before spending a single call on it', async () => {
    const calls = stubItauFetch(() => ({ body: paidCob('12.50') }));
    const flood = { pix: Array.from({ length: 21 }, () => GENUINE.pix[0]) };
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(flood), SANDBOX_CREDS)).resolves.toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('refuses a txid no real cob could carry, before any call', async () => {
    const calls = stubItauFetch(() => ({ body: paidCob('12.50') }));
    const bogus = { pix: [{ ...GENUINE.pix[0], txid: '..' }] };
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(bogus), SANDBOX_CREDS)).resolves.toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('reads each cob once, however many entries name it', async () => {
    const calls = stubItauFetch(() => ({ body: paidCob('12.50') }));
    const twice = { pix: [GENUINE.pix[0], GENUINE.pix[0]] };
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(twice), SANDBOX_CREDS)).resolves.toBe(true);
    expect(calls.filter((call) => call.method === 'GET')).toHaveLength(1);
  });

  it('skips a Pix paid to the key without a cob, confirming the rest', async () => {
    stubItauFetch(() => ({ body: paidCob('12.50') }));
    const withStatic = { pix: [GENUINE.pix[0], { endToEndId: 'E60701190202609301200zzzzzzzzzzz', valor: '5.00' }] };
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(withStatic), SANDBOX_CREDS)).resolves.toBe(true);
  });

  it('refuses a body holding a null entry, rather than throwing', async () => {
    const calls = stubItauFetch(() => ({ body: paidCob('12.50') }));
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery({ pix: [null] }), SANDBOX_CREDS)).resolves.toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('fails closed when Itau cannot be asked', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }));
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery(GENUINE), SANDBOX_CREDS)).resolves.toBe(false);
  });

  it('trusts a stub delivery with no network call', async () => {
    const calls = stubItauFetch(() => undefined);
    await expect(itauProvider(PT_BR_ITAU_COPY).webhook.verify(delivery('{}'), STUB_CREDS)).resolves.toBe(true);
    expect(calls).toHaveLength(0);
  });
});

describe('itau webhook parse', () => {
  it('reports the amount Itau confirms, not the one the unsigned body claims', async () => {
    stubItauFetch(() => ({ body: paidCob('12.50') }));
    const inflated = { pix: [{ ...GENUINE.pix[0], valor: '9999.00' }] };
    const [event] = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery(inflated), SANDBOX_CREDS);
    expect(event).toMatchObject({
      type: 'CHARGE_UPDATED',
      eventId: `${E2E}:PAID`,
      charge: { providerChargeId: TXID, status: 'PAID', amount: { amountCents: 12_50 } },
    });
  });

  it('turns a devolução update into its own REFUND_UPDATED, keyed by the state it reports', async () => {
    stubItauFetch(() => ({ body: paidCob('12.50', [{ id: 'D1', valor: '12.50', status: 'DEVOLVIDO' }]) }));
    const events = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery(GENUINE), SANDBOX_CREDS);
    expect(events.map((event) => [event.type, event.eventId])).toEqual([
      ['CHARGE_UPDATED', `${E2E}:REFUNDED`],
      ['REFUND_UPDATED', `${E2E}:D1:REFUNDED`],
    ]);
    expect(events[1]?.refund).toMatchObject({ providerChargeId: TXID, status: 'REFUNDED', amount: { amountCents: 12_50 } });
  });

  it('gives each part the bank total and what was captured, and moves the charge id with the parts', async () => {
    const parts = [
      { id: 'D1', valor: '5.00', status: 'DEVOLVIDO' },
      { id: 'D2', valor: '2.50', status: 'DEVOLVIDO' },
    ];
    stubItauFetch(() => ({ body: paidCob('12.50', parts) }));
    const [charge, ...refunds] = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery(GENUINE), SANDBOX_CREDS);
    expect(charge?.eventId).toMatch(new RegExp(`^${E2E}:PARTIALLY_REFUNDED:[0-9a-f]{64}$`));
    expect(refunds.map(({ refund }) => refund)).toMatchObject([
      { amount: { amountCents: 5_00 }, returnedSoFarCents: 7_50, capturedCents: 12_50 },
      { amount: { amountCents: 2_50 }, returnedSoFarCents: 7_50, capturedCents: 12_50 },
    ]);
  });

  it('answers UNKNOWN for a delivery naming no cob, rather than throwing', async () => {
    const [event] = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery({ pix: [] }), SANDBOX_CREDS);
    expect(event?.type).toBe('UNKNOWN');
  });

  it('maps a stub delivery from the body, with no network call', async () => {
    const calls = stubItauFetch(() => undefined);
    const [event] = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery(GENUINE), STUB_CREDS);
    expect(event).toMatchObject({ type: 'CHARGE_UPDATED', charge: { status: 'PAID', amount: { amountCents: 12_50 } } });
    expect(calls).toHaveLength(0);
  });
});

const part = (id: string, valor: string, status = 'DEVOLVIDO') => ({ id, valor, status });

/** The id of the charge event for a R$ 71,00 Pix carrying these devoluções. */
async function chargeEventId(...parts: ReturnType<typeof part>[]): Promise<string | undefined> {
  stubItauFetch(() => ({ body: paidCob('71.00', parts) }));
  const [charge] = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery(GENUINE), SANDBOX_CREDS);
  return charge?.eventId;
}

describe('itau webhook charge event id', () => {
  const A = part('A', '10.00');
  const B = part('B', '20.00', 'EM_PROCESSAMENTO');

  it('is the same whatever order the bank lists the devoluções in', async () => {
    expect(await chargeEventId(A, B)).toBe(await chargeEventId(B, A));
  });

  it('is new on every change of the devoluções, even back to an earlier total', async () => {
    const steps = [
      await chargeEventId(),
      await chargeEventId(A),
      await chargeEventId(A, B),
      await chargeEventId(A, part('B', '20.00', 'NAO_REALIZADO')),
      await chargeEventId(A, part('B', '20.00')),
      await chargeEventId(part('A', '10.00', 'EM_PROCESSAMENTO')),
      await chargeEventId(part('A', '10.00', 'NAO_REALIZADO')),
    ];
    expect(new Set(steps).size).toBe(steps.length);
  });

  it('keeps a fixed length, however many devoluções there are', async () => {
    const many = Array.from({ length: 60 }, (_, i) => part(`D${i}`.padEnd(35, 'x'), '1.00'));
    expect(await chargeEventId(...many)).toHaveLength((await chargeEventId(A))?.length ?? 0);
  });
});

const MERCHANT: MerchantRef = { kind: 'TENANT', id: 'store_1' };

/** The stored charge of a paid R$ 71,00 Pix, moved only by the bank's notices. */
async function storedCharge(before: Partial<ChargeSnapshot> = {}) {
  const charges = createMemoryChargeStore();
  await charges.create({
    merchant: MERCHANT,
    reference: 'order_1',
    snapshot: {
      provider: NAME, providerChargeId: TXID, reference: 'order_1', status: 'PAID', method: 'PIX',
      amount: { amountCents: 71_00, currency: 'BRL' },
      ...before,
    },
  });
  const credentials = createMemoryCredentialStore();
  credentials.set(MERCHANT, NAME, SANDBOX_CREDS);
  const webhooks = createMemoryWebhookInbox();
  const told: (number | string)[] = [];
  const reactor = createWebhookReactor({
    settlePayable: async () => undefined,
    payableIsOpen: async () => false,
    recordDispute: async () => undefined,
    referenceOf: async (_merchant, provider, id) =>
      (await charges.findByProviderChargeId(provider, id))?.reference ?? null,
    parkReversal: async () => void told.push('PARKED'),
    recordPartialRefund: async ({ refundedCents }) => void told.push(refundedCents),
  });
  let reactions = 0;
  const gateway = createPaymentsGateway({
    providers: defineProviders({ itau: itauProvider(PT_BR_ITAU_COPY) }),
    credentials,
    charges,
    webhooks,
    attempts: createMemoryAttemptLedger(),
    onWebhookEvent: async (...args) => {
      reactions += 1;
      await reactor(...args);
    },
  });
  return {
    webhooks,
    told,
    reactions: () => reactions,
    row() {
      const snapshot = charges.all()[0]?.snapshot;
      return [snapshot?.status, snapshot?.refundedAmount?.amountCents ?? 0];
    },
    async notify(...parts: ReturnType<typeof part>[]) {
      stubItauFetch(() => ({ body: paidCob('71.00', parts) }));
      await gateway.handleWebhook(MERCHANT, delivery(GENUINE));
    },
  };
}

describe('itau webhook: a devolução that is pending and then fails', () => {
  const A = part('A', '10.00');
  const pending = part('B', '20.00', 'EM_PROCESSAMENTO');
  const failed = part('B', '20.00', 'NAO_REALIZADO');

  it('leaves only the part that went back on the stored charge', async () => {
    const h = await storedCharge();
    await h.notify(A);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
    await h.notify(A, pending);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 30_00]);
    await h.notify(A, failed);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
    expect(h.told).toEqual([10_00]);
  });

  it('leaves no refunded total when it was the only one', async () => {
    const h = await storedCharge();
    await h.notify(pending);
    expect(h.row()).toEqual(['PAID', 20_00]);
    await h.notify(failed);
    expect(h.row()).toEqual(['PAID', 0]);
    expect(h.told).toEqual([]);
  });

  it('adds no event when any step is delivered again', async () => {
    const h = await storedCharge();
    for (const step of [[A], [A, pending], [A, failed]]) {
      await h.notify(...step);
      const before = [h.reactions(), Object.keys(h.webhooks.statuses()).length, h.row()];
      await h.notify(...step);
      await h.notify(...[...step].reverse());
      expect([h.reactions(), Object.keys(h.webhooks.statuses()).length, h.row()]).toEqual(before);
    }
  });

  it('is corrected on a charge whose first part was stored under the old event id', async () => {
    const h = await storedCharge({
      status: 'PARTIALLY_REFUNDED',
      refundedAmount: { amountCents: 10_00, currency: 'BRL' },
    });
    for (const id of [`${E2E}:PARTIALLY_REFUNDED`, `${E2E}:A:REFUNDED`]) {
      const { id: rowId } = await h.webhooks.record(MERCHANT, delivery(GENUINE), id);
      await h.webhooks.markProcessed(rowId);
    }
    await h.notify(A);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
    await h.notify(A, pending);
    await h.notify(A, failed);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
    expect(h.told).toEqual([]);
  });
});
