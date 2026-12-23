import { describe, expect, it, vi } from 'vitest';

import type { ChargeStore } from '../core/ports';
import type { RefundPart, RefundStanding } from '../core/refund-part';
import { applyRefund, markNoticeTold, recordOwnRefund, refundPartId, returnedPartsCents } from '../core/refund-parts';
import { classifyReversalEvent } from '../core/reversal';
import { mergeRefreshedSnapshot } from '../core/snapshot-merge';
import type { ChargeSnapshot, RefundSnapshot } from '../core/types';
import type { NormalizedWebhookEvent } from '../core/webhook-event-types';
import { createWebhookReactor, type WebhookReactorPorts } from '../core/webhook-reactor';
import { goneOnRead, partCoverage, partNotice, refundOperation, wholeCoverage } from '../providers/stone-refund-part';
import { TENANT } from './fixtures';

/** The rules that count a part refund, one by one (FUT-8477). The wire cases are in `partial-refund-notice`. */

const TOTAL = 7_100;
const brl = (amountCents: number) => ({ amountCents, currency: 'BRL' as const });
const paid = (more: Partial<ChargeSnapshot> = {}): ChargeSnapshot => ({
  provider: 'stone',
  providerChargeId: 'ch_1',
  reference: 'order-1',
  status: 'PAID',
  amount: brl(TOTAL),
  method: 'PIX',
  ...more,
});
const refundOf = (id: string, cents: number, more: Partial<RefundSnapshot> = {}): RefundSnapshot => ({
  provider: 'stone',
  providerChargeId: 'ch_1',
  providerRefundId: id,
  status: 'REFUNDED',
  amount: brl(cents),
  coverage: 'PART',
  ...more,
});
const NAMELESS = 'ch_1';
const returned = (id: string | null, cents: number): RefundPart => ({ id, cents, state: 'RETURNED', told: true });

/** Apply each refund over what the one before left. */
const after = (...refunds: RefundSnapshot[]) =>
  refunds.reduce((stored, refund) => applyRefund(stored, refund).snapshot, paid());

describe('which refund a notice names', () => {
  it.each([
    ['its own id', 'r1', 'r1'],
    ["the charge's id, which names no refund", NAMELESS, null],
    ['an empty id', '', null],
  ])('%s', (_case, id, expected) => {
    expect(refundPartId(refundOf(id, 1))).toBe(expected);
  });
});

describe('what the parts prove', () => {
  it.each<[string, RefundPart[] | undefined, number]>([
    ['no parts', undefined, 0],
    ['named parts add up', [returned('a', 100), returned('b', 200)], 300],
    ['nameless parts do not', [returned(null, 100), returned(null, 200)], 200],
    ['a nameless part is never added to a named one', [returned('a', 100), returned(null, 250)], 250],
    ['a part still on its way is not counted', [returned('a', 100), { ...returned('b', 200), state: 'PENDING' }], 100],
  ])('%s', (_case, parts, expected) => {
    expect(returnedPartsCents(parts)).toBe(expected);
  });
});

describe('a part still on its way', () => {
  const pending = refundOf('r1', 1_000, { status: 'PENDING' });

  it('is kept, and moves neither the status nor the total', () => {
    const row = after(pending);
    expect(row).toMatchObject({ status: 'PAID', refundParts: [{ id: 'r1', state: 'PENDING' }] });
    expect(row.refundedAmount).toBeUndefined();
  });

  it('counts once it is back, at the amount that came back', () => {
    const row = after(pending, refundOf('r1', 900));
    expect(row).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: brl(900) });
    expect(row.refundParts).toEqual([{ id: 'r1', cents: 900, state: 'RETURNED', told: false }]);
  });

  it('is dropped when it does not go through', () => {
    expect(after(pending, refundOf('r1', 1_000, { status: 'FAILED' })).refundParts).toEqual([]);
  });

  it('never completes the whole, even when the stored figure includes it', () => {
    const stored = paid({ status: 'PARTIALLY_REFUNDED', refundedAmount: brl(TOTAL) });
    const { standing, snapshot } = applyRefund(stored, refundOf('r2', 100, { returnedSoFarCents: 6_000 }));
    expect(standing).toMatchObject({ whole: false, totalCents: 6_000 });
    expect(snapshot.status).toBe('PARTIALLY_REFUNDED');
  });
});

describe('the figure a row already holds when a part is told', () => {
  const holding = (status: ChargeSnapshot['status'], cents: number) => paid({ status, refundedAmount: brl(cents) });

  it('gives way to what is proven back on a charge still paid: it was money on its way', () => {
    const { standing, snapshot } = applyRefund(holding('PAID', 2_000), refundOf('r1', 1_000));
    expect(snapshot).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: brl(1_000) });
    expect(standing.totalCents).toBe(1_000);
  });

  it('stays when it is the larger one on a charge already refunded in part', () => {
    const { standing, snapshot } = applyRefund(holding('PARTIALLY_REFUNDED', 3_000), refundOf('r1', 1_000));
    expect(snapshot).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedAmount: brl(3_000) });
    expect(standing.totalCents).toBe(3_000);
  });

  it.each(['PAID', 'PARTIALLY_REFUNDED'] as const)('is not moved on a %s charge by a part pending or failed', (status) => {
    for (const told of ['PENDING', 'FAILED'] as const) {
      const { snapshot } = applyRefund(holding(status, 2_000), refundOf('r2', 5_000, { status: told }));
      expect(snapshot).toMatchObject({ status, refundedAmount: brl(2_000) });
    }
  });
});

describe('a part asked for, whose notice already names a returned figure', () => {
  it('counts nothing until it is back', () => {
    const asked = refundOf('r1', 1_000, { status: 'PENDING', returnedAtLeastCents: 1_000 });
    const { standing, snapshot } = applyRefund(paid(), asked);
    expect(standing.totalCents).toBe(0);
    expect(snapshot.status).toBe('PAID');
  });
});

describe('a refund that did not go through', () => {
  it('never takes back a part already returned', () => {
    const row = after(refundOf('r1', 1_000));
    expect(applyRefund(row, refundOf('r1', 1_000, { status: 'FAILED' })).snapshot).toBe(row);
  });
});

describe('a part with no id of its own', () => {
  it('told twice before the host heard it is one part', () => {
    expect(after(refundOf(NAMELESS, 1_000), refundOf(NAMELESS, 1_000)).refundParts).toHaveLength(1);
  });

  it('after another part is uncertain, and the total is the larger figure', () => {
    const { standing } = applyRefund(after(refundOf(NAMELESS, 1_000)), refundOf(NAMELESS, 3_000));
    expect(standing).toMatchObject({ uncertain: true, totalCents: 3_000 });
  });

  it('after a named part is uncertain too', () => {
    const { standing } = applyRefund(after(refundOf('r1', 1_000)), refundOf(NAMELESS, 3_000));
    expect(standing).toMatchObject({ uncertain: true, totalCents: 3_000 });
  });

  it('stays uncertain when it is told again', () => {
    const row = after(refundOf(NAMELESS, 1_000), refundOf(NAMELESS, 3_000));
    expect(applyRefund(row, refundOf(NAMELESS, 3_000)).standing.uncertain).toBe(true);
  });

  it('leaves no doubt on a named part when the provider total covers them all', () => {
    const row = after(refundOf(NAMELESS, 1_000));
    expect(applyRefund(row, refundOf('r2', 2_000)).standing.uncertain).toBe(true);
    expect(applyRefund(row, refundOf('r2', 2_000, { returnedAtLeastCents: 3_000 })).standing).toMatchObject({
      uncertain: false,
      totalCents: 3_000,
    });
  });
});

describe('the captured amount decides the whole', () => {
  it('a charge that settled short is whole at what was paid, not at what was raised', () => {
    const { standing, snapshot } = applyRefund(paid(), refundOf('r1', 5_000, { capturedCents: 5_000 }));
    expect(standing).toMatchObject({ whole: true, totalCents: 5_000 });
    expect(snapshot.status).toBe('REFUNDED');
  });

  it('a part told after the whole changes no total and no status', () => {
    const row = after(refundOf('ch_1', TOTAL, { coverage: 'WHOLE' }), refundOf('r1', 1_000));
    expect(row).toMatchObject({ status: 'REFUNDED', refundedAmount: brl(TOTAL) });
  });
});

describe('what a notice changes on the row, one thing at a time', () => {
  it('the status alone, when the whole amount was already on it', () => {
    const almost = paid({ status: 'PARTIALLY_REFUNDED', refundedAmount: brl(TOTAL) });
    const { snapshot } = applyRefund(almost, refundOf('ch_1', TOTAL, { coverage: 'WHOLE' }));
    expect(snapshot.status).toBe('REFUNDED');
  });

  it('the total alone, when a known part comes with a larger one', () => {
    const { snapshot } = applyRefund(after(refundOf('r1', 1_000)), refundOf('r1', 1_000, { returnedSoFarCents: 4_000 }));
    expect(snapshot.refundedAmount).toEqual(brl(4_000));
  });

  it('a whole refund is the whole captured amount, whatever amount it names', () => {
    const { standing, snapshot } = applyRefund(paid(), refundOf('ch_1', 1_000, { coverage: 'WHOLE' }));
    expect(standing).toMatchObject({ whole: true, totalCents: TOTAL });
    expect(snapshot.refundParts).toBeUndefined();
  });
});

describe('a refresh over recorded parts', () => {
  const stored = after(refundOf('r1', 1_000), refundOf('r2', 2_000));

  it.each([
    ['a smaller total does not lower it', 2_000, 3_000],
    ['a larger total is taken', 4_000, 4_000],
  ])('%s', (_case, told, expected) => {
    const merged = mergeRefreshedSnapshot(stored, paid({ status: 'PARTIALLY_REFUNDED', refundedAmount: brl(told) }));
    expect(merged.refundedAmount).toEqual(brl(expected));
    expect(merged.refundParts).toEqual(stored.refundParts);
  });
});

describe('a refresh that names the parts as undefined', () => {
  it('keeps the recorded ones', () => {
    const kept = after(refundOf('r1', 1_000));
    const merged = mergeRefreshedSnapshot(kept, paid({ status: 'PARTIALLY_REFUNDED', refundParts: undefined }));
    expect(merged.refundParts).toEqual(kept.refundParts);
  });
});

describe('our own refund', () => {
  const ASKED = { amount: brl(1_000) };
  const storeWith = (recordRefundPart?: ChargeStore['recordRefundPart']) => ({ recordRefundPart }) as ChargeStore;

  it('is recorded as already told', async () => {
    const record = vi.fn(async () => null);
    await recordOwnRefund({ charges: storeWith(record) }, TENANT, ASKED, refundOf('r1', 1_000));
    expect(record).toHaveBeenCalledWith(TENANT, refundOf('r1', 1_000), { told: true });
  });

  it('asked for whole is left to its own notice, whatever the adapter says of it', async () => {
    const record = vi.fn(async () => null);
    await recordOwnRefund({ charges: storeWith(record) }, TENANT, {}, refundOf('r1', TOTAL));
    expect(record).not.toHaveBeenCalled();
  });

  it('that the store could not keep is reported, and stays accepted', async () => {
    const onProviderFailure = vi.fn();
    const charges = storeWith(async () => {
      throw new Error('store down');
    });
    await recordOwnRefund({ charges, onProviderFailure }, TENANT, ASKED, refundOf('r1', 1_000, { reference: 'order-1' }));
    await recordOwnRefund({ charges, onProviderFailure }, TENANT, ASKED, refundOf('r1', 1_000));
    expect(onProviderFailure).toHaveBeenCalledTimes(2);
    const [first, second] = onProviderFailure.mock.calls.map(([failure]) => failure);
    expect(first).toMatchObject({ path: 'REFUND', provider: 'stone', reference: 'order-1' });
    expect(first.errorName).toBe('RefundNotRecorded');
    expect(first.message).toContain('accepted refund r1, but it was not recorded on the charge: store down');
    expect(second.reference).toBeNull();
  });

  it.each([
    ['refused', { status: 'FAILED' }],
    ['with no coverage said', { coverage: undefined }],
    ['of nothing', { amount: brl(0) }],
  ] as [string, Partial<RefundSnapshot>][])('%s is not recorded', async (_case, more) => {
    const record = vi.fn(async () => null);
    await recordOwnRefund({ charges: storeWith(record) }, TENANT, ASKED, refundOf('r1', 1_000, more));
    expect(record).not.toHaveBeenCalled();
  });

  it('on a store without the method does nothing', async () => {
    await expect(recordOwnRefund({ charges: storeWith() }, TENANT, ASKED, refundOf('r1', 1_000))).resolves.toEqual(refundOf('r1', 1_000));
  });
});

const notice = (refund: RefundSnapshot, refundStanding?: RefundStanding): NormalizedWebhookEvent => ({
  provider: 'stone',
  eventId: 'e1',
  type: 'REFUND_UPDATED',
  refund: { reference: 'order-1', ...refund },
  ...(refundStanding ? { refundStanding } : {}),
  raw: {},
});

describe('marking a notice as told', () => {
  const known = { capturedCents: TOTAL, totalCents: 1_000, whole: false, told: false, uncertain: false };

  it.each<[string, Partial<RefundStanding>, number]>([
    ['a part the host now knows', {}, 1],
    ['a part it already knew', { told: true }, 0],
    ['the whole', { whole: true }, 0],
  ])('%s', async (_case, change, writes) => {
    const recordRefundPart = vi.fn(async () => null);
    const event = notice(refundOf('r1', 1_000), { ...known, ...change });
    await markNoticeTold({ recordRefundPart } as unknown as ChargeStore, TENANT, event);
    expect(recordRefundPart).toHaveBeenCalledTimes(writes);
  });
});

describe('classifyReversalEvent on a part', () => {
  it('judges the notice alone when nothing was recorded', () => {
    const part = refundOf('r1', 1_000, { capturedCents: TOTAL, returnedAtLeastCents: 1_500 });
    expect(classifyReversalEvent(notice(part))).toEqual({
      kind: 'PARTIAL_REFUND',
      reference: 'order-1',
      providerChargeId: 'ch_1',
      providerRefundId: 'r1',
      refundedCents: 1_000,
      totalRefundedCents: 1_500,
      uncertain: false,
      told: false,
    });
  });

  it.each([
    ['this part is all of it', { capturedCents: 1_000 }],
    ['the provider total reaches it', { capturedCents: TOTAL, returnedAtLeastCents: TOTAL }],
    ['the bank list reaches it', { capturedCents: TOTAL, returnedSoFarCents: TOTAL }],
  ])('is a whole reversal by the notice alone when %s', (_case, more) => {
    expect(classifyReversalEvent(notice(refundOf('r1', 1_000, more)))).toMatchObject({
      kind: 'REFUND',
      refundedCents: more.capturedCents,
    });
  });

  it('is never the whole when the notice does not say what was captured', () => {
    expect(classifyReversalEvent(notice(refundOf('r1', TOTAL)))).toMatchObject({ kind: 'PARTIAL_REFUND' });
  });

  it('is the whole when the stored charge says so', () => {
    const standing = { capturedCents: TOTAL, totalCents: TOTAL, whole: true, told: false, uncertain: false };
    expect(classifyReversalEvent(notice(refundOf('r2', 1_000), standing))).toMatchObject({
      kind: 'REFUND',
      refundedCents: TOTAL,
    });
  });

  it.each([
    ['still pending', { status: 'PENDING' }],
    ['of nothing', { amount: brl(0) }],
  ] as [string, Partial<RefundSnapshot>][])('reverses nothing when %s', (_case, more) => {
    expect(classifyReversalEvent(notice(refundOf('r1', 1_000, more)))).toBeNull();
  });

  it('with no coverage said is read as it always was', () => {
    expect(classifyReversalEvent(notice(refundOf('r1', 1_000, { coverage: undefined })))).toMatchObject({
      kind: 'REFUND',
      refundedCents: 1_000,
    });
  });
});

describe('the reactor on a part', () => {
  const ports = (more: Partial<WebhookReactorPorts> = {}) => ({
    settlePayable: vi.fn(async () => undefined),
    payableIsOpen: vi.fn(async () => false),
    recordDispute: vi.fn(async () => undefined),
    referenceOf: vi.fn(async () => null),
    parkReversal: vi.fn(async () => undefined),
    ...more,
  });
  const part = refundOf('r1', 1_000, { capturedCents: TOTAL });

  it('a host with no port for it neither fails nor parks', async () => {
    const host = ports();
    await createWebhookReactor(host)(notice(part), null, TENANT);
    expect(host.parkReversal).not.toHaveBeenCalled();
    expect(host.settlePayable).not.toHaveBeenCalled();
  });

  it('says uncertain only when it is', async () => {
    const recordPartialRefund = vi.fn(async () => undefined);
    const react = createWebhookReactor(ports({ recordPartialRefund }));
    const facts = {
      reference: 'order-1',
      providerChargeId: 'ch_1',
      providerRefundId: 'r1',
      refundedCents: 1_000,
      totalRefundedCents: 1_000,
    };
    const standing = { capturedCents: TOTAL, totalCents: 1_000, whole: false, told: false };
    await react(notice(part, { ...standing, uncertain: false }), null, TENANT);
    await react(notice(part, { ...standing, uncertain: true }), null, TENANT);
    expect(recordPartialRefund.mock.calls).toEqual([
      [facts, TENANT],
      [{ ...facts, uncertain: true }, TENANT],
    ]);
  });
});

describe('the refund operation on a Pagar.me charge', () => {
  const op = { id: 'tran_1', amount: 1_000, operation_type: 'cancel', status: 'refunded' };
  const charge = { id: 'ch_1', paid_amount: TOTAL, canceled_amount: 1_000 };

  it.each(['refunded', 'partial_refunded', 'voided', 'partial_voided'])('%s is money back', (status) => {
    expect(refundOperation({ ...charge, last_transaction: { ...op, status } })).toEqual({
      id: 'tran_1',
      cents: 1_000,
      settled: true,
    });
  });

  it('any other state is only asked for', () => {
    expect(refundOperation({ ...charge, last_transaction: { ...op, status: 'pending_refund' } })?.settled).toBe(false);
  });

  it.each([
    ['the payment itself', { ...charge, last_transaction: { ...op, operation_type: 'auth_and_capture' } }],
    ['no id', { ...charge, last_transaction: { ...op, id: undefined } }],
    ['no amount', { ...charge, last_transaction: { ...op, amount: 0 } }],
    ['more than was returned', { ...charge, last_transaction: { ...op, amount: 1_001 } }],
    ['no returned amount', { id: 'ch_1', last_transaction: op }],
    ['no operation', charge],
    ['no charge', undefined],
  ])('%s is not a refund', (_case, value) => {
    expect(refundOperation(value)).toBeNull();
  });

  it('gives the notice its id and amount, in the currency of the charge', () => {
    const withOp = { ...charge, last_transaction: op };
    expect(partNotice(withOp)).toMatchObject({ providerRefundId: 'tran_1', amount: brl(1_000) });
    expect(partNotice({ ...withOp, currency: 'usd' }).amount).toEqual({ amountCents: 1_000, currency: 'USD' });
  });

  it.each(['refunded', 'pending', 'processing'])('a read names the refund that is %s', (status) => {
    expect(goneOnRead({ ...charge, last_transaction: { ...op, status } })).toEqual({
      returnedAtLeast: { cents: 1_000, refund: { id: 'tran_1', cents: 1_000 } },
    });
  });

  it.each(['failed', 'not_authorized', 'with_error'])('a read does not name a refund that is %s', (status) => {
    expect(goneOnRead({ ...charge, last_transaction: { ...op, status } })).toEqual({ returnedAtLeast: { cents: 1_000 } });
  });

  it('a read of a charge with nothing returned says nothing', () => {
    expect(goneOnRead({ ...charge, canceled_amount: 0, last_transaction: op })).toEqual({});
    expect(goneOnRead(undefined)).toEqual({});
  });

  it('says only the figures the charge names', () => {
    expect(partCoverage(charge)).toEqual({ coverage: 'PART', capturedCents: TOTAL, returnedAtLeastCents: 1_000 });
    expect(partCoverage(undefined)).toEqual({ coverage: 'PART' });
    expect(wholeCoverage(charge)).toEqual({ coverage: 'WHOLE', capturedCents: TOTAL });
    expect(wholeCoverage(undefined)).toEqual({ coverage: 'WHOLE' });
  });
});
