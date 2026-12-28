import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPaymentsGateway } from '../../core/gateway';
import { refundableCents } from '../../core/refundable';
import { defineProviders } from '../../core/registry';
import type { ChargeSnapshot, MerchantRef, WebhookDelivery } from '../../core/types';
import { createWebhookReactor } from '../../core/webhook-reactor';
import { createMemoryAttemptLedger, createMemoryChargeStore, createMemoryCredentialStore } from '../../memory';
import { createMemoryWebhookInbox } from '../../memory-webhook-inbox';
import { STUB_CREDS } from '../../__tests__/fixtures';
import { itauProvider, NAME } from '../itau';
import { PT_BR_ITAU_COPY } from '../pt-BR';
import { E2E, jsonBody, paidCob, SANDBOX_CREDS, stubItauFetch, TXID } from './itau-fetch';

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
    expect(events[1]?.raw).toEqual({ id: 'D1', valor: '12.50', status: 'DEVOLVIDO' });
  });

  it('gives each part the bank total and what was captured', async () => {
    const parts = [
      { id: 'D1', valor: '5.00', status: 'DEVOLVIDO' },
      { id: 'D2', valor: '2.50', status: 'DEVOLVIDO' },
    ];
    stubItauFetch(() => ({ body: paidCob('12.50', parts) }));
    const [charge, ...refunds] = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery(GENUINE), SANDBOX_CREDS);
    expect(charge?.eventId).toBe(`${E2E}:PARTIALLY_REFUNDED`);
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

/** What each event of a R$ 71,00 Pix carrying these devoluções says: its id, and the charge total it brings. */
async function eventsOf(...parts: ReturnType<typeof part>[]) {
  stubItauFetch(() => ({ body: paidCob('71.00', parts) }));
  const events = await itauProvider(PT_BR_ITAU_COPY).webhook.parse(delivery(GENUINE), SANDBOX_CREDS);
  return events.map(({ eventId, charge }) => [eventId, charge?.refundedAmount?.amountCents ?? null]);
}

describe('itau webhook event ids', () => {
  const A = part('A', '10.00');

  it('keeps the id that settles a PAID Pix, whatever its devoluções say', async () => {
    expect(await eventsOf()).toEqual([[`${E2E}:PAID`, 0]]);
    expect(await eventsOf(part('B', '20.00', 'EM_PROCESSAMENTO'))).toEqual([
      [`${E2E}:PAID`, 20_00],
      [`${E2E}:B:PENDING`, null],
    ]);
    expect(await eventsOf(part('B', '20.00', 'NAO_REALIZADO'))).toEqual([
      [`${E2E}:PAID`, 0],
      [`${E2E}:B:FAILED`, null],
    ]);
  });

  it('never brings the charge with a devolução', async () => {
    expect(await eventsOf(A, part('B', '20.00', 'EM_PROCESSAMENTO'))).toEqual([
      [`${E2E}:PARTIALLY_REFUNDED`, 30_00],
      [`${E2E}:A:REFUNDED`, null],
      [`${E2E}:B:PENDING`, null],
    ]);
    expect(await eventsOf(A, part('B', '20.00', 'NAO_REALIZADO'))).toEqual([
      [`${E2E}:PARTIALLY_REFUNDED`, 10_00],
      [`${E2E}:A:REFUNDED`, null],
      [`${E2E}:B:FAILED`, null],
    ]);
  });

  it('leaves a whole refund to its own charge event', async () => {
    expect(await eventsOf(part('W', '71.00'))).toEqual([
      [`${E2E}:REFUNDED`, 71_00],
      [`${E2E}:W:REFUNDED`, null],
    ]);
  });
});

const MERCHANT: MerchantRef = { kind: 'TENANT', id: 'store_1' };

/** The adapter with its devolução events emptied: they keep their place, and only the charge events speak. */
function chargeEventsAlone(): ReturnType<typeof itauProvider> {
  const itau = itauProvider(PT_BR_ITAU_COPY);
  const parse: typeof itau.webhook.parse = async (...args) =>
    (await itau.webhook.parse(...args)).map(({ charge, refund, ...event }) =>
      event.type === 'REFUND_UPDATED' ? event : { ...event, charge, refund },
    );
  return { ...itau, webhook: { ...itau.webhook, parse } };
}

/** The stored charge of a paid R$ 71,00 Pix, moved only by the bank's notices and status reads. */
async function storedCharge(before: Partial<ChargeSnapshot> = {}, itau = itauProvider(PT_BR_ITAU_COPY)) {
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
  const stalls = new Map<string, () => Promise<void>>();
  const stalled = async (at: string) => {
    const meanwhile = stalls.get(at);
    stalls.delete(at);
    await meanwhile?.();
  };
  const told: (number | string)[] = [];
  const settled: string[] = [];
  const settlePayable = vi.fn(async ({ reference }: { reference: string }) => void settled.push(reference));
  const reactor = vi.fn(createWebhookReactor({
    settlePayable,
    payableIsOpen: async () => false,
    recordDispute: async () => undefined,
    referenceOf: async (_merchant, provider, id) =>
      (await charges.findByProviderChargeId(provider, id))?.reference ?? null,
    parkReversal: async () => void told.push('PARKED'),
    recordPartialRefund: async ({ refundedCents }) => void told.push(refundedCents),
  }));
  const gateway = createPaymentsGateway({
    providers: defineProviders({ itau }),
    credentials,
    charges: {
      ...charges,
      async upsertByProviderChargeId(...args) {
        await stalled('read');
        return charges.upsertByProviderChargeId(...args);
      },
    },
    webhooks: {
      ...webhooks,
      async record(...args) {
        const recorded = await webhooks.record(...args);
        await stalled(args[2]);
        return recorded;
      },
    },
    attempts: createMemoryAttemptLedger(),
    onWebhookEvent: reactor,
  });
  const notify = async (...parts: ReturnType<typeof part>[]) => {
    stubItauFetch(() => ({ body: paidCob('71.00', parts) }));
    await gateway.handleWebhook(MERCHANT, delivery(GENUINE));
  };
  /** A status read, storing what the bank says now. */
  const read = async (...parts: ReturnType<typeof part>[]) => {
    stubItauFetch(() => ({ body: paidCob('71.00', parts) }));
    await gateway.refreshCharge(MERCHANT, NAME, TXID);
  };
  /** Our own refund, answered DEVOLVIDO at once, of `cents` or of all that is left: what the bank sent back. */
  const refund = async (id: string, cents: number | null, bank: ReturnType<typeof part>[]) => {
    const sent: string[] = [];
    stubItauFetch((call) => {
      if (call.method !== 'PUT') return { body: paidCob('71.00', bank) };
      const valor = String(jsonBody(call).valor);
      sent.push(valor);
      return { body: part(id, valor) };
    });
    await gateway.refund(MERCHANT, NAME, {
      providerChargeId: TXID,
      ...(cents === null ? {} : { amount: { amountCents: cents, currency: 'BRL' as const } }),
    });
    return sent.reduce((sum, valor) => sum + Math.round(Number(valor) * 100), 0);
  };
  return {
    webhooks,
    told,
    settled,
    settlePayable,
    replay: () => gateway.replayWebhooks({ now: new Date('2999-01-01T00:00:00Z') }),
    reactions: () => reactor.mock.calls.length,
    row() {
      const snapshot = charges.all()[0]?.snapshot;
      return [snapshot?.status, snapshot?.refundedAmount?.amountCents ?? 0];
    },
    notify,
    read,
    refund,
    /** What a cancel that owes `owed` sends back: that part, or all that is left once the row holds no more than it. */
    async cancel(owed: number, bank: ReturnType<typeof part>[]) {
      const { snapshot } = charges.all()[0]!;
      const held = snapshot.status === 'PAID' ? snapshot.amount.amountCents : refundableCents(snapshot);
      return refund('cancel', held === null || owed >= held ? null : owed, bank);
    },
    /** A status read of `older`, stored after `meanwhile` is done. */
    async readLate(older: ReturnType<typeof part>[], meanwhile: () => Promise<unknown>) {
      stalls.set('read', async () => void (await meanwhile()));
      await read(...older);
      expect(stalls.size).toBe(0);
    },
    /** The `older` notice is read, stalls before storing `eventId`, and stores it after `meanwhile` is done. */
    async notifyLate(eventId: string, older: ReturnType<typeof part>[], meanwhile: () => Promise<void>) {
      stalls.set(`${E2E}:${eventId}`, meanwhile);
      await notify(...older);
      expect(stalls.size).toBe(0);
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
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
    await h.notify(A, failed);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
    expect(h.told).toEqual([10_00]);
  });

  it('stays counted until the next status read when the first notice already carried it', async () => {
    const h = await storedCharge();
    await h.notify(pending);
    expect(h.row()).toEqual(['PAID', 20_00]);
    await h.notify(failed);
    expect(h.row()).toEqual(['PAID', 20_00]);
    expect(h.told).toEqual([]);
    await h.read(failed);
    expect(h.row()).toEqual(['PAID', 0]);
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

describe('itau webhook: a notice stored after a newer one', () => {
  const A = part('A', '10.00');
  const pending = part('B', '20.00', 'EM_PROCESSAMENTO');
  const failed = part('B', '20.00', 'NAO_REALIZADO');
  const C = part('C', '5.00');

  it.each([
    { name: 'the only devolução, pending then failed', before: [], at: 'B:PENDING', older: [pending], newer: [failed], row: ['PAID', 0] },
    { name: 'a second devolução, pending then failed', before: [A], at: 'B:PENDING', older: [A, pending], newer: [A, failed], row: ['PARTIALLY_REFUNDED', 10_00] },
    { name: 'a lower total, true when it was read', before: [], at: 'B:FAILED', older: [A, failed], newer: [A, failed, C], row: ['PARTIALLY_REFUNDED', 15_00] },
  ])('leaves only what went back: $name', async ({ before, at, older, newer, row }) => {
    const pix = await storedCharge();
    await pix.notify(...before);
    await pix.notifyLate(at, older, () => pix.notify(...newer));
    expect(pix.row()).toEqual(row);
    await pix.notify(...newer);
    expect(pix.row()).toEqual(row);
  });

  it('leaves a returned part and one counted while pending as they were, until the next status read', async () => {
    const h = await storedCharge();
    await h.notifyLate('A:REFUNDED', [A, pending], () => h.notify(A, failed));
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 30_00]);
    await h.read(A, failed);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
  });

  it.each([
    { name: 'fails', last: failed, read: 10_00 },
    { name: 'returns', last: part('B', '20.00'), read: 30_00 },
  ])('ends right after a status read, in order too, when the pending devolução $name', async ({ last, read }) => {
    const pix = await storedCharge();
    await pix.notify();
    await pix.notify(A, pending);
    await pix.notify(A, last);
    expect(pix.row()).toEqual(['PARTIALLY_REFUNDED', 30_00]);
    await pix.read(A, last);
    expect(pix.row()).toEqual(['PARTIALLY_REFUNDED', read]);
  });
});

describe('itau webhook: a notice stored after a newer status read', () => {
  const A = part('A', '10.00');
  const failed = part('B', '20.00', 'NAO_REALIZADO');

  it.each([
    { name: 'a returned part', at: 'A:REFUNDED', older: [A], now: [A, part('B', '20.00')], row: ['PARTIALLY_REFUNDED', 30_00] },
    { name: 'a refused part', at: 'B:FAILED', older: [failed], now: [part('A', '10.00', 'EM_PROCESSAMENTO'), failed], row: ['PAID', 10_00] },
  ])('never lowers the refunded total: $name', async ({ at, older, now, row }) => {
    const pix = await storedCharge();
    await pix.notifyLate(at, older, () => pix.read(...now));
    expect(pix.row()).toEqual(row);
    await pix.notify(...now);
    expect(pix.row()).toEqual(row);
  });
});

describe('itau webhook: what a cancel sends back after our own refund of a part', () => {
  const A = part('A', '10.00');
  const pending = part('B', '20.00', 'EM_PROCESSAMENTO');
  const failed = part('B', '20.00', 'NAO_REALIZADO');
  const returned = part('B', '20.00');
  type Pix = Awaited<ReturnType<typeof storedCharge>>;

  const told = async (pix: Pix, ...bank: ReturnType<typeof part>[]) => {
    await pix.notify(...bank);
    await pix.refund('A', 10_00, bank);
  };
  const failedFirst = async (pix: Pix) => {
    await pix.notify(pending);
    await told(pix, failed);
  };
  const failedUnderAStalledRead = async (pix: Pix) => {
    await pix.notify(pending);
    await pix.readLate([failed], () => pix.refund('A', 10_00, [failed]));
  };
  const noticed = (before: (pix: Pix) => Promise<void>, ...bank: ReturnType<typeof part>[]) => async (pix: Pix) => {
    await before(pix);
    await pix.notify(...bank);
  };

  it.each([
    { name: 'the other part failed first', history: failedFirst },
    { name: 'the other part failed first, then the notice of ours', history: noticed(failedFirst, A, failed) },
    { name: 'the other part failed under a stalled read', history: failedUnderAStalledRead },
    { name: 'the same, then the notice of ours', history: noticed(failedUnderAStalledRead, A, failed) },
    { name: 'the other part fails later, untold', history: (pix: Pix) => told(pix, pending) },
    { name: 'the other part fails later, told', history: noticed((pix) => told(pix, pending), A, failed) },
  ])('never more than is owed: $name', async ({ history }) => {
    for (const owed of [10_00, 50_99, 51_00, 55_00, 60_99, 61_00, 71_00]) {
      const pix = await storedCharge();
      await history(pix);
      expect(pix.row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
      expect(await pix.cancel(owed, [A, failed])).toBe(Math.min(owed, 61_00));
    }
  });

  it.each([
    { name: 'still on its way', other: pending },
    { name: 'back, and not told yet', other: returned },
  ])('leaves the bank to refuse more than is left while the other part is $name', async ({ other }) => {
    const after = async () => {
      const pix = await storedCharge();
      await told(pix, pending);
      return pix;
    };
    expect((await after()).row()).toEqual(['PARTIALLY_REFUNDED', 10_00]);
    expect(await (await after()).cancel(41_00, [A, other])).toBe(41_00);
    await expect((await after()).cancel(55_00, [A, other])).rejects.toThrow('exceeds the 4100 still refundable');
    expect(await (await after()).cancel(71_00, [A, other])).toBe(41_00);
  });

  it('counts the other part once it is told back', async () => {
    const h = await storedCharge();
    await told(h, pending);
    await h.notify(A, returned);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 30_00]);
    expect(await h.cancel(71_00, [A, returned])).toBe(41_00);
  });
});

describe('itau webhook: two devoluções, in every order of their notices and a status read', () => {
  type Parts = ReturnType<typeof part>[];
  type Step = { reads: boolean; parts: Parts };
  const A = part('A', '10.00');
  const pending = part('B', '20.00', 'EM_PROCESSAMENTO');

  const ordersOf = <T>(items: T[]): T[][] =>
    items.length === 0 ? [[]] : items.flatMap((item, at) => ordersOf(items.filter((_, other) => other !== at)).map((rest) => [item, ...rest]));

  /** The row after `steps`; with `stalledAt`, the first one stalls there while all the others are stored. */
  async function rowAfter(steps: Step[], stalledAt: string | null, itau = itauProvider(PT_BR_ITAU_COPY)) {
    const pix = await storedCharge({}, itau);
    const run = async (rest: Step[]) => {
      for (const { reads, parts } of rest) await (reads ? pix.read(...parts) : pix.notify(...parts));
    };
    const [first, ...others] = steps;
    if (stalledAt === null || !first) await run(steps);
    else await pix.notifyLate(stalledAt, first.parts, () => run(others));
    return pix.row();
  }

  async function stallsOf(first: Step | undefined) {
    if (!first || first.reads) return [null];
    return [null, ...(await eventsOf(...first.parts)).map(([id]) => String(id).slice(E2E.length + 1))];
  }

  const histories = [part('B', '20.00'), part('B', '20.00', 'NAO_REALIZADO')].flatMap((last) => {
    const name = last.status === 'DEVOLVIDO' ? 'returns' : 'fails';
    return [
      { name: `A returns, B is pending, B ${name}`, states: [[A], [A, pending], [A, last]] },
      { name: `B is pending, A returns, B ${name}`, states: [[pending], [A, pending], [A, last]] },
      { name: `B is pending, B ${name}, A returns`, states: [[pending], [last], [A, last]] },
    ];
  });

  it.each(histories)('is never below the charge events alone, nor above them and the truth: $name', async ({ states }) => {
    const returned = states.at(-1)!.filter(({ status }) => status === 'DEVOLVIDO');
    const truth = returned.reduce((sum, { valor }) => sum + Number(valor) * 100, 0);
    const notices = states.map((parts) => ({ reads: false, parts }));
    const wrong: unknown[] = [];
    const runs: Step[][] = [];
    for (const parts of states) {
      for (const steps of ordersOf<Step>([...notices, { reads: true, parts }])) {
        for (const stalledAt of await stallsOf(steps[0])) {
          const [, alone] = await rowAfter(steps, stalledAt, chargeEventsAlone());
          const [, total] = await rowAfter(steps, stalledAt);
          runs.push(steps);
          if (Number(total) < Number(alone) || Number(total) > Math.max(Number(alone), truth)) {
            wrong.push({ steps, stalledAt, alone, total });
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(runs.length).toBeGreaterThan(150);
  });
});

describe('itau webhook: a paid Pix settles its payable once', () => {
  const A = part('A', '10.00');
  const pending = part('B', '20.00', 'EM_PROCESSAMENTO');
  const failed = part('B', '20.00', 'NAO_REALIZADO');
  const unpaid = { status: 'PENDING' } as const;

  it('and not again when a devolução is pending, then fails', async () => {
    const h = await storedCharge(unpaid);
    await h.notify();
    await h.notify(pending);
    expect(h.row()).toEqual(['PAID', 0]);
    await h.notify(failed);
    expect(h.row()).toEqual(['PAID', 0]);
    expect(h.settlePayable).toHaveBeenCalledTimes(1);
  });

  it.each([['pending', pending, 20_00], ['failed', failed, 0]])(
    'when its first notice already carries a %s devolução',
    async (_state, devolucao, refunded) => {
      const pix = await storedCharge(unpaid);
      await pix.notify(devolucao);
      expect(pix.settled).toEqual(['order_1']);
      expect(pix.settlePayable).toHaveBeenCalledTimes(1);
      expect(pix.row()).toEqual(['PAID', refunded]);
    },
  );

  it.each([
    ['the same notice again', [], 0],
    ['a later notice, with a devolução', [pending], 20_00],
  ])('when the delivery died before settling and the bank sends %s', async (_name, later, refunded) => {
    const pix = await storedCharge(unpaid);
    pix.settlePayable.mockRejectedValueOnce(new Error('died'));
    await expect(pix.notify()).rejects.toThrow('died');
    expect(pix.settled).toEqual([]);
    await pix.notify(...later);
    await pix.notify(failed);
    await pix.replay();
    expect(pix.settled).toEqual(['order_1']);
    expect(pix.row()).toEqual(['PAID', refunded]);
  });

  it('when the delivery died before settling and the sweep replays it', async () => {
    const h = await storedCharge(unpaid);
    h.settlePayable.mockRejectedValueOnce(new Error('died'));
    await expect(h.notify(pending)).rejects.toThrow('died');
    await expect(h.replay()).resolves.toMatchObject({ processed: 1, failed: 0 });
    expect(h.settled).toEqual(['order_1']);
    expect(h.row()).toEqual(['PAID', 20_00]);
  });

  it('and not again when it was settled before the deploy', async () => {
    const h = await storedCharge();
    const { id } = await h.webhooks.record(MERCHANT, delivery(GENUINE), `${E2E}:PAID`);
    await h.webhooks.markProcessed(id);
    await h.notify(pending);
    await h.notify(failed);
    expect(h.settlePayable).not.toHaveBeenCalled();
    expect(h.row()).toEqual(['PAID', 0]);
  });

  it('with each part told once and the right total when the second part fails', async () => {
    const h = await storedCharge(unpaid);
    for (const step of [[], [A], [A, pending], [A, failed], [A, failed, part('C', '5.00')]]) await h.notify(...step);
    expect(h.row()).toEqual(['PARTIALLY_REFUNDED', 15_00]);
    expect(h.told).toEqual([10_00, 5_00]);
    expect(h.settlePayable).toHaveBeenCalledTimes(1);
  });

  it('and a devolução refused after the whole went back parks nothing again', async () => {
    const h = await storedCharge();
    await h.notify(part('W', '71.00'));
    const before = [...h.told];
    expect(before).toContain('PARKED');
    await h.notify(part('W', '71.00'), failed);
    expect(h.told).toEqual(before);
    expect(h.row()).toEqual(['REFUNDED', 71_00]);
  });
});
