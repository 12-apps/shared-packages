import { PaymentsError } from './errors';
import type { ChargeStore } from './ports';
import { reportProviderFailure, type ProviderFailureReporter } from './provider-failure';
import type { RefundPart, RefundStanding, ReturnedAtLeast } from './refund-part';
import { isForwardTransition } from './status';
import type { ChargeSnapshot, MerchantRef, RefundInput, RefundSnapshot } from './types';
import type { NormalizedWebhookEvent } from './webhook-event-types';

/**
 * COUNTING THE PARTS OF A CHARGE THAT WENT BACK (FUT-8477).
 *
 * A part refund is told more than once (our own request's answer, its notice,
 * a redelivery) and the provider's figures can be ambiguous, so:
 *
 *  - a part is known by the provider's id for it, and a known id adds nothing;
 *  - a part with no id is never added to another: the total takes the LARGER
 *    figure, and the part is `uncertain` so that a person looks;
 *  - a part not back yet (`PENDING`) is kept and is in no total;
 *  - a total or a status never goes down, but for the figure of a charge still
 *    PAID: nothing of it is back, so that is money on its way and proves nothing.
 *
 * Too low a total leaves a payment settled that a person can still correct; too
 * high a one takes a paid payable off every list, which is the defect this
 * replaced. Every tie here is broken towards the first.
 */

/** The provider's id for this refund, or null: an id that is the charge's own names no refund. */
export function refundPartId(refund: RefundSnapshot): string | null {
  const { providerRefundId: id, providerChargeId } = refund;
  return id && id !== providerChargeId ? id : null;
}

/** The parts added up, whatever their state. */
export const sumOf = (parts: readonly RefundPart[]): number => parts.reduce((sum, part) => sum + part.cents, 0);

/** What the parts alone prove went back: those with an id add up, one without never does. */
export function returnedPartsCents(parts: readonly RefundPart[] = []): number {
  const returned = parts.filter((part) => part.state === 'RETURNED');
  const named = sumOf(returned.filter((part) => part.id !== null));
  return Math.max(named, ...returned.filter((part) => part.id === null).map((part) => part.cents));
}

/** Is this the stored part the refund speaks of? With no id, only one the host has not heard of yet. */
function isSamePart(part: RefundPart, id: string | null, cents: number): boolean {
  if (id !== null) return part.id === id;
  return part.id === null && !part.told && part.cents === cents;
}

const refundedCents = (stored: ChargeSnapshot): number => stored.refundedAmount?.amountCents ?? 0;

/**
 * A recorded figure raised to what a read of the charge shows gone: a cancel
 * asks for what the figure leaves, and one too low asks for more than the bank
 * holds. So a part still on its way counts here, and the refund the read names
 * adds to the parts, for the reading where the provider's own figure is the
 * last refund alone.
 * A row with no figure gets none. What the notices prove is kept: the host is
 * told from it.
 */
export function raisedByRead(stored: ChargeSnapshot, gone: ReturnedAtLeast | undefined): Partial<ChargeSnapshot> {
  if (!stored.refundedAmount || !gone) return {};
  const others = (stored.refundParts ?? []).filter((part) => part.id !== gone.refund?.id);
  const leaving = others.map((part) => ({ ...part, state: 'RETURNED' as const }));
  const cents = Math.max(gone.cents, returnedPartsCents(leaving) + (gone.refund?.cents ?? 0));
  if (cents <= refundedCents(stored)) return {};
  const amountCents = Math.min(cents, stored.amount.amountCents);
  return {
    refundedAmount: { ...stored.refundedAmount, amountCents },
    noticedCents: stored.noticedCents ?? refundedCents(stored),
  };
}

/** An adapter's answer without its floor: the merge uses it, and no one else may take it for a total. */
export function withoutFloor(answer: ChargeSnapshot): ChargeSnapshot {
  const seen = { ...answer };
  delete seen.returnedAtLeast;
  return seen;
}

/** Can a part never seen before be read as money that is already counted? */
function isAmbiguous(stored: ChargeSnapshot, refund: RefundSnapshot, id: string | null): boolean {
  const others = (stored.refundParts ?? []).filter((part) => part.state === 'RETURNED');
  if (id === null) return others.length > 0 || refundedCents(stored) > 0;
  if (!others.some((part) => part.id === null)) return false;
  // A provider figure that covers every part added up leaves nothing to doubt.
  return (refund.returnedAtLeastCents ?? 0) < sumOf(others) + refund.amount.amountCents;
}

function advanced(known: RefundPart, refund: RefundSnapshot, told: boolean): RefundPart {
  const settles = known.state === 'PENDING' && refund.status === 'REFUNDED';
  if (!settles && (known.told || !told)) return known;
  return {
    ...known,
    ...(settles ? { state: 'RETURNED' as const, cents: refund.amount.amountCents } : {}),
    told: known.told || told,
  };
}

interface Noted {
  parts: readonly RefundPart[];
  /** The refund's own entry as it now stands; undefined when it did not go through. */
  part?: RefundPart;
}

/** The stored parts with this refund in them. */
function noted(stored: ChargeSnapshot, refund: RefundSnapshot, told: boolean): Noted {
  const before = stored.refundParts ?? [];
  const id = refundPartId(refund);
  const cents = refund.amount.amountCents;
  const known = before.find((part) => isSamePart(part, id, cents));
  if (refund.status === 'FAILED') {
    return { parts: known?.state === 'PENDING' ? before.filter((part) => part !== known) : before };
  }
  if (known) {
    const part = advanced(known, refund, told);
    return { part, parts: before.map((each) => (each === known ? part : each)) };
  }
  const part: RefundPart = {
    id,
    cents,
    state: refund.status === 'REFUNDED' ? 'RETURNED' : 'PENDING',
    told,
    ...(isAmbiguous(stored, refund, id) ? { uncertain: true as const } : {}),
  };
  return { part, parts: [...before, part] };
}

function samePartsIn(stored: ChargeSnapshot, parts: readonly RefundPart[]): boolean {
  const before = stored.refundParts ?? [];
  return parts.length === before.length && parts.every((part, at) => part === before[at]);
}

/** A paid charge's figure is money still on its way: once a part is back, only what is proven counts. */
function setsFigure(stored: ChargeSnapshot, status: ChargeSnapshot['status'], cents: number): boolean {
  const leavesPaid = stored.status === 'PAID' && status !== stored.status;
  return leavesPaid || cents > refundedCents(stored);
}

/** Everything on the row that a refund can change. */
const RECORDED = ['status', 'refundedAmount', 'noticedCents', 'refundParts'] as const;

/** The row with `cents` back on it, or the SAME object when it already says so. */
function withReturned(
  stored: ChargeSnapshot,
  parts: readonly RefundPart[],
  cents: number,
  whole: boolean,
): ChargeSnapshot {
  const reached = whole ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  const next = { ...stored };
  if (cents > 0 && isForwardTransition(stored.status, reached)) next.status = reached;
  if (setsFigure(stored, next.status, cents)) next.refundedAmount = { ...stored.amount, amountCents: cents };
  if (!samePartsIn(stored, parts)) next.refundParts = parts;
  if (cents > (stored.noticedCents ?? cents)) next.noticedCents = cents;
  return RECORDED.every((field) => next[field] === stored[field]) ? stored : next;
}

interface AppliedRefund {
  /** The row to store: the SAME object when the refund changes nothing. */
  snapshot: ChargeSnapshot;
  standing: RefundStanding;
}

function applyWhole(stored: ChargeSnapshot, refund: RefundSnapshot, captured: number): AppliedRefund {
  const cents = captured > 0 ? captured : refund.amount.amountCents;
  return {
    snapshot: withReturned(stored, stored.refundParts ?? [], cents, true),
    standing: { capturedCents: cents, totalCents: cents, whole: true, told: false, uncertain: false },
  };
}

/** What is proven back once `parts` holds this refund. */
function provenCents(refund: RefundSnapshot, parts: readonly RefundPart[]): number {
  const own = returnedPartsCents(parts);
  if (refund.status !== 'REFUNDED') return own;
  // A figure with two readings may hold a part still on its way, and that one can fail.
  const leaving = sumOf(parts.filter((part) => part.state === 'PENDING'));
  return Math.max(own, refund.returnedSoFarCents ?? 0, (refund.returnedAtLeastCents ?? 0) - leaving);
}

/**
 * Nothing of the payment stands: from what is PROVEN back, never from the
 * stored figure, which may include a refund still on its way (Itaú's does).
 */
function isWhole(stored: ChargeSnapshot, captured: number, proven: number): boolean {
  return stored.status === 'REFUNDED' || (captured > 0 && proven >= captured);
}

/** The total to tell the host: what the notices prove on the row, unless the refund names the exact one. */
function partialTotal(snapshot: ChargeSnapshot, refund: RefundSnapshot, proven: number): number {
  return refund.returnedSoFarCents === undefined ? (snapshot.noticedCents ?? refundedCents(snapshot)) : proven;
}

/**
 * A notice with no id, while a part of ours is on its way: its figure may be
 * that part with another one on top, and ours can still fail. Only a figure no
 * larger than the one part on its way says for itself what is back.
 */
function mayHoldLeaving(stored: ChargeSnapshot, refund: RefundSnapshot): boolean {
  if (stored.status === 'REFUNDED' || refund.returnedAtLeastCents === undefined) return false;
  if (refund.status !== 'REFUNDED' || refundPartId(refund) !== null) return false;
  const leaving = (stored.refundParts ?? []).filter((part) => part.state === 'PENDING');
  return leaving.length > 1 || leaving.some((part) => refund.amount.amountCents > part.cents);
}

/** Nothing is stored, and the host is told it as uncertain, at the total already proven: the next read decides. */
function applyUnclear(stored: ChargeSnapshot, captured: number): AppliedRefund {
  const totalCents = stored.noticedCents ?? refundedCents(stored);
  return { snapshot: stored, standing: { capturedCents: captured, totalCents, whole: false, told: false, uncertain: true } };
}

function applyPart(stored: ChargeSnapshot, refund: RefundSnapshot, captured: number, told: boolean): AppliedRefund {
  const { parts, part } = noted(stored, refund, told);
  const proven = provenCents(refund, parts);
  const whole = isWhole(stored, captured, proven);
  const snapshot = withReturned(stored, parts, whole ? captured : proven, whole);
  return {
    snapshot,
    standing: {
      capturedCents: captured,
      totalCents: whole ? captured : partialTotal(snapshot, refund, proven),
      whole,
      told: part?.told === true,
      uncertain: !whole && part?.uncertain === true,
    },
  };
}

/** A refund over the row it belongs to: what to store, and where the charge then stands. */
export function applyRefund(stored: ChargeSnapshot, refund: RefundSnapshot, told = false): AppliedRefund {
  const captured = refund.capturedCents ?? stored.amount.amountCents;
  if (refund.coverage === 'WHOLE') return applyWhole(stored, refund, captured);
  if (mayHoldLeaving(stored, refund)) return applyUnclear(stored, captured);
  return applyPart(stored, refund, captured, told);
}

/** Does this refund say enough to be recorded? With no coverage or no amount, it does not. */
function isRecordable(refund: RefundSnapshot): boolean {
  if (refund.coverage === 'WHOLE') return refund.status === 'REFUNDED';
  return refund.coverage === 'PART' && refund.amount.amountCents > 0;
}

/**
 * Record a notice's refund on the stored charge, and hand back the event with
 * where the charge stands. The event comes back as it was when there is nothing
 * to record, no row to record it on, or a store that cannot.
 */
export async function recordNoticedRefund(
  charges: ChargeStore,
  merchant: MerchantRef,
  event: NormalizedWebhookEvent,
): Promise<NormalizedWebhookEvent> {
  if (!event.refund || !isRecordable(event.refund)) return event;
  const recorded = await charges.recordRefundPart?.(merchant, event.refund);
  return recorded ? { ...event, refundStanding: recorded.standing } : event;
}

/** The host's reaction finished: a later telling of the same part is not news. */
export async function markNoticeTold(
  charges: ChargeStore,
  merchant: MerchantRef,
  { refund, refundStanding }: NormalizedWebhookEvent,
): Promise<void> {
  if (!refund || !refundStanding || refund.status !== 'REFUNDED') return;
  if (refundStanding.whole || refundStanding.told) return;
  await charges.recordRefundPart?.(merchant, refund, { told: true });
}

/**
 * Record a part the HOST asked for. The provider has already accepted it, so a
 * store that fails here is reported and never turns the refund into a failure:
 * the caller would ask for the money again. Answers the refund it was given.
 */
export async function recordOwnRefund(
  deps: { charges: ChargeStore; onProviderFailure?: ProviderFailureReporter },
  merchant: MerchantRef,
  asked: Pick<RefundInput, 'amount'>,
  refund: RefundSnapshot,
): Promise<RefundSnapshot> {
  // Asked with no amount, it is the whole: its own notice reverses the payable, as always.
  const isPart = asked.amount !== undefined && refund.coverage === 'PART';
  if (!isPart || refund.status === 'FAILED' || !isRecordable(refund)) return refund;
  try {
    await deps.charges.recordRefundPart?.(merchant, refund, { told: true });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    reportProviderFailure(deps.onProviderFailure, {
      path: 'REFUND',
      merchant,
      provider: refund.provider,
      reference: refund.reference ?? null,
      error: new PaymentsError(
        'RefundNotRecorded',
        `${refund.provider} accepted refund ${refund.providerRefundId}, but it was not recorded on the charge: ${detail}`,
      ),
    });
  }
  return refund;
}
