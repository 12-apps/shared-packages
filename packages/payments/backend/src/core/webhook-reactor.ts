import { baseReference } from './reference';
import { classifyReversalEvent, type PartialRefundFacts } from './reversal';
import type { ChargeTransaction, MerchantRef } from './types';
import type { NormalizedWebhookEvent } from './webhook-event-types';
import type { StoredCharge, WebhookEventHandler } from './ports';

/**
 * What a verified webhook DOES, once the delivery is known to be real
 * (FUT-764).
 *
 * The package already normalized the event, verified it against the merchant's
 * own secret, and classified a reversal. What it stopped short of was the FAN-IN
 * — the order the reactions run in, and which of them may consume a delivery —
 * so every host wrote that itself. It is not host knowledge: every rule below
 * is a property of the webhook contract, and each one is a payment that went
 * wrong before it was written down.
 *
 * The five rules, in the order they must run:
 *
 * 1. **A parked legacy notification resolves first**, and each event it yields
 *    takes the same reactions. Their `charge` is null by construction: a legacy
 *    transaction code keys no stored charge row, so correlation is by the host
 *    reference the resolver preserved.
 * 2. **Reversal before settlement.** A `CHARGE_UPDATED` carrying `REFUNDED`
 *    must never be able to read as anything but money leaving.
 * 3. **The activation charge settles before everything else.** It is raised
 *    through the adapter directly, so it has no stored charge and no payable —
 *    and a guard written for those two facts drops it silently.
 * 4. **No stored charge is not "no payment".** The caller used to give up
 *    there, and that is how a real payment went missing: the buyer paid, the
 *    provider said so, and the reaction was dropped because OUR row was absent.
 *    Most sharply for a provider whose charge id IS the reference, where a
 *    second attempt collides with the first and can never be stored.
 * 5. **Branch on the MERCHANT, never on the reference's shape.** PLATFORM is a
 *    tenant paying the platform; TENANT is a shopper paying a store. Both
 *    references are opaque ids, so a shape test is a guess — while the merchant
 *    is what the credential store already resolved to verify this delivery, and
 *    is the half a payload cannot forge. Before that branch existed, a
 *    subscription confirmation was handed to the order path as an order id and
 *    settled nothing, silently.
 *
 * Every reference that reaches a port is resolved against the VERIFIED
 * merchant, so one naming another store's payable resolves to nothing.
 */

/** What the host does with a confirmed payment against one of its payables. */
export interface WebhookReactorPorts {
  /**
   * Settle the host's own payable. Must be idempotent on `providerChargeId` —
   * a webhook and a reconciliation sweep race each other routinely.
   *
   * `amountCents` is what the provider says it CAPTURED, which is not always
   * the payable: a provider that reports a short or over payment as a
   * settlement (Stone maps Pagar.me's `underpaid`/`overpaid` that way) sends
   * the real figure through here. So a host COMPARES it against what it is
   * owed rather than assuming coverage — settle iff it covers the payable, and
   * park the shortfall — which is what makes reporting the truth safe.
   *
   * `transaction` is the snapshot's own ids (FUT-2239) — the Pix end-to-end id,
   * the card's NSU and authorisation code, the PSP, the provider's paid-at —
   * present only when the provider named any, so a host records them without
   * re-reading the stored snapshot.
   */
  settlePayable(input: {
    reference: string;
    providerChargeId: string;
    method: 'PIX' | 'CARD';
    amountCents: number;
    transaction?: ChargeTransaction;
  }): Promise<void>;
  /**
   * Is this reference a payable this merchant can still settle? Answering
   * `false` for one already settled is what keeps rule 4 idempotent alongside
   * the host's own exactly-once guarantee.
   */
  payableIsOpen(merchant: MerchantRef, reference: string): Promise<boolean>;
  /**
   * Settle the PLATFORM direction — a tenant's subscription payment. Absent
   * means this host has no platform direction, and such a delivery is ignored
   * rather than misrouted into the payable path.
   *
   * `amountCents` carries the same warning as {@link settlePayable}'s, and it
   * is the easier of the two to miss: a host that guards its ORDER path against
   * a shortfall and records whatever this port hands it gives a tenant a full
   * billing cycle for a partial transfer. Both directions compare, or neither
   * is protected.
   */
  settlePlatformPayment?(input: {
    reference: string;
    amountCents: number;
    providerChargeId: string;
  }): Promise<void>;
  /**
   * Money left: take the payable out of settled, however this host spells it.
   *
   * Must be idempotent, for {@link settlePayable}'s reason and one of its own:
   * `ingestWebhookEvents` skips only a delivery that was already APPLIED, so
   * one that parked and then failed before `markProcessed` is replayed and
   * parks again. A provider may also announce a single reversal twice — as a
   * charge state change AND as a refund — and both reach here.
   */
  parkReversal(
    facts: { reference: string; providerChargeId: string; refundedCents: number },
    merchant: MerchantRef,
  ): Promise<void>;
  /**
   * PART of the money left; the payable stays settled (FUT-8477). Record it
   * and tell the store; the whole, or the part that completes it, goes to
   * {@link parkReversal} instead.
   *
   * Called once per part, and again when this port or the write after it
   * failed, so it must be idempotent. `providerRefundId` is null when the
   * provider named none; `uncertain` means its figures have two readings and
   * `totalRefundedCents` is the lower one, so a person must look. A part the
   * host asked for itself is not announced, unless the provider answered that
   * refund with no id (Pagar.me may): its later notice is counted once but told
   * as a new part, not `uncertain`. Absent: a part is only recorded on the
   * stored charge, and never parks the payable.
   */
  recordPartialRefund?(
    facts: {
      reference: string;
      providerChargeId: string;
      providerRefundId: string | null;
      refundedCents: number;
      totalRefundedCents: number;
      uncertain?: boolean;
    },
    merchant: MerchantRef,
  ): Promise<void>;
  /** Money HELD, neither outcome decided. Recorded without moving the payable. */
  recordDispute(
    // Both ids are nullable: a dispute can arrive naming neither the payable
    // nor the charge, and it is still news worth recording — a dispute nobody
    // hears about is lost by default.
    facts: { reference: string | null; providerChargeId: string | null; eventId: string },
    merchant: MerchantRef,
  ): Promise<void>;
  /**
   * The activation charge, if this host runs one. Returns true when the
   * delivery was one and has been consumed.
   */
  settleActivation?(
    providerChargeId: string,
    merchant: MerchantRef,
    provider: string,
  ): Promise<boolean>;
  /**
   * Parked legacy notifications this delivery resolves, if the host has any.
   * Returning a non-empty list consumes the original event in its favour.
   */
  resolveLegacyEvents?(
    event: NormalizedWebhookEvent,
    merchant: MerchantRef,
  ): Promise<NormalizedWebhookEvent[] | null>;
  /**
   * The stored charge row's reference for a provider charge id, scoped to the
   * merchant — the fallback when a reversal names none. Reading this package's
   * own table, so a host that has one need not re-derive the ownership scope.
   */
  referenceOf?(
    merchant: MerchantRef,
    provider: string,
    providerChargeId: string,
  ): Promise<string | null>;
}

export function createWebhookReactor(ports: WebhookReactorPorts): WebhookEventHandler {
  return async (event, charge, merchant) => {
    // Rule 1.
    const resolved = await ports.resolveLegacyEvents?.(event, merchant);
    if (resolved && resolved.length > 0) {
      for (const legacy of resolved) await react(ports, legacy, null, merchant);
      return;
    }
    await react(ports, event, charge, merchant);
  };
}

/** Rule 2: reversal first; an unknown event type falls through both. */
async function react(
  ports: WebhookReactorPorts,
  event: NormalizedWebhookEvent,
  charge: StoredCharge | null,
  merchant: MerchantRef,
): Promise<void> {
  if (await applyReversal(ports, event, charge, merchant)) return;
  await applyPaid(ports, event, charge, merchant);
}

/** {@link baseReference}, for the sources that may legitimately be absent. */
function baseReferenceOrNull(reference: string | null | undefined): string | null {
  return reference ? baseReference(reference) : null;
}

/**
 * WHICH payable a reversal names, in the only order that is safe.
 *
 * The event's own reference wins; then the stored charge row's; then this
 * package's table, scoped to the VERIFIED merchant — so a charge id belonging
 * to another store resolves to nothing here, whatever the payload claims.
 *
 * Every one of them is reduced to the payable's BASE, exactly as the settle
 * path does at both its own call sites. A reference carries the attempt that
 * raised the charge, so a reversal of any attempt after the first named
 * `order-1--1` here — an id no payable is keyed by.
 *
 * Defence in depth rather than a fix for a measured outage: the one host in
 * hand already reduces inside both of its own ports, so nothing observable
 * changes for it. The point is that it should not have to. A port is a
 * contract, and requiring every adopter to know the `--` attempt convention to
 * use it correctly is a contract that will eventually be got wrong silently —
 * a reversal parked against nothing is not an error anywhere, it is an order
 * that quietly stays settled.
 */
async function reversalReference(
  ports: WebhookReactorPorts,
  event: NormalizedWebhookEvent,
  reversal: { reference: string | null; providerChargeId: string | null },
  charge: StoredCharge | null,
  merchant: MerchantRef,
): Promise<string | null> {
  if (reversal.reference) return baseReference(reversal.reference);
  if (charge?.reference) return baseReference(charge.reference);
  if (!ports.referenceOf || !reversal.providerChargeId) return null;
  return baseReferenceOrNull(
    await ports.referenceOf(merchant, event.provider, reversal.providerChargeId),
  );
}

/** Tell the host of a part it does not know of yet. */
async function announcePart(
  ports: WebhookReactorPorts,
  reference: string,
  part: PartialRefundFacts,
  merchant: MerchantRef,
): Promise<void> {
  if (part.told) return;
  await ports.recordPartialRefund?.(
    {
      reference,
      providerChargeId: part.providerChargeId,
      providerRefundId: part.providerRefundId,
      refundedCents: part.refundedCents,
      totalRefundedCents: part.totalRefundedCents,
      ...(part.uncertain ? { uncertain: true } : {}),
    },
    merchant,
  );
}

async function applyReversal(
  ports: WebhookReactorPorts,
  event: NormalizedWebhookEvent,
  charge: StoredCharge | null,
  merchant: MerchantRef,
): Promise<boolean> {
  // Only the TENANT direction has a payable behind the charge; a refunded
  // subscription payment is left to the host's billing surfaces.
  if (merchant.kind !== 'TENANT') return false;
  const reversal = classifyReversalEvent(event);
  if (!reversal) return false;

  if (reversal.kind === 'DISPUTE') {
    await ports.recordDispute(
      {
        // Base-reduced for the reason the refund branch is, and missed there
        // first: `reversal.reference` carries the attempt that raised the
        // charge, so attempt 2's chargeback named `order-1--2`. (`charge` is
        // null on every path that reaches here today — the only emitter of a
        // dispute carries no snapshot by contract — so the second source is
        // defensive, not reachable.)
        reference: baseReferenceOrNull(reversal.reference ?? charge?.reference),
        providerChargeId: reversal.providerChargeId,
        eventId: event.eventId,
      },
      merchant,
    );
    return true;
  }

  const reference = await reversalReference(ports, event, reversal, charge, merchant);
  if (!reference) return false;

  if (reversal.kind === 'PARTIAL_REFUND') {
    await announcePart(ports, reference, reversal, merchant);
    return true;
  }

  await ports.parkReversal(
    {
      reference,
      providerChargeId: reversal.providerChargeId,
      refundedCents: reversal.refundedCents,
    },
    merchant,
  );
  return true;
}

async function applyPaid(
  ports: WebhookReactorPorts,
  event: NormalizedWebhookEvent,
  charge: StoredCharge | null,
  merchant: MerchantRef,
): Promise<void> {
  // A refund's notice may bring the charge to correct the stored row; that
  // payment settles under its own event, never again under the refund's.
  if (event.type === 'REFUND_UPDATED') return;
  const paid = event.charge;
  if (paid?.status !== 'PAID') return;

  // Rule 3.
  if (await ports.settleActivation?.(paid.providerChargeId, merchant, paid.provider)) return;

  // Rule 4.
  if (!charge) {
    if (merchant.kind !== 'TENANT' || !paid.reference) return;
    // The reference may carry a per-attempt suffix; the payable is its prefix.
    const reference = baseReference(paid.reference);
    if (!(await ports.payableIsOpen(merchant, reference))) return;
    await settle(ports, reference, paid);
    return;
  }

  await applyStoredCharge(ports, paid, charge);
}

/**
 * Rule 5, and the one function a reconciliation sweep shares with the webhook.
 *
 * Exported because the webhook is not the only caller: a sweep that re-reads
 * charges the provider never called back about settles them through this same
 * function. That sharing is the point — a second dispatch is a second place for
 * the PLATFORM/TENANT branch to be got wrong, on the money path.
 */
export async function applyStoredCharge(
  ports: WebhookReactorPorts,
  paid: NonNullable<NormalizedWebhookEvent['charge']>,
  charge: StoredCharge,
): Promise<void> {
  if (charge.merchant.kind === 'PLATFORM') {
    await ports.settlePlatformPayment?.({
      reference: charge.reference,
      amountCents: paid.amount.amountCents,
      providerChargeId: paid.providerChargeId,
    });
    return;
  }
  // The stored reference names the payable PLUS the attempt that raised the
  // charge. Passing it whole hands the host an id no payable has, so a payment
  // made on any attempt after the first settles nothing.
  await settle(ports, baseReference(charge.reference), paid);
}

function settle(
  ports: WebhookReactorPorts,
  reference: string,
  paid: NonNullable<NormalizedWebhookEvent['charge']>,
): Promise<void> {
  return ports.settlePayable({
    reference,
    providerChargeId: paid.providerChargeId,
    method: paid.method === 'CARD' ? 'CARD' : 'PIX',
    amountCents: paid.amount.amountCents,
    ...(paid.transaction ? { transaction: paid.transaction } : {}),
  });
}
