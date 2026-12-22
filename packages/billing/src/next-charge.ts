import { BillingScheduleError, BillingUnitError } from "./errors";
import type { BillingInterval } from "./periods";
import type { UnitPromotion } from "./unit-types";
import { isWhole } from "./whole";

/**
 * A change of plan or period at the next charge (FUT-8321). Pure: the host
 * keeps the terms, this answers what they become.
 *
 * At most one change waits, and it takes effect at the next period start,
 * so there is never a difference to settle: marking it charges and refunds
 * nothing. A second change replaces the first; asking for the terms already
 * held clears it. The undo works until the next charge is made — the host
 * says when it was, since only the host knows its charge rows.
 */

/** What a subscription moves to: a paid plan at an interval, or free. */
export type PlanTarget = { kind: "PLAN"; plan: string; interval: BillingInterval } | { kind: "FREE" };

export interface ScheduledChange {
  target: PlanTarget;
  /** The next period start: when the change takes effect. */
  effectiveAt: Date;
}

/** The terms a paying subscription holds now, and the change waiting on them. */
export interface SubscriptionTerms {
  /** The host's own plan key. Opaque to the package. */
  plan: string;
  interval: BillingInterval;
  /** The next charge, which is also the next period start. */
  nextChargeAt: Date;
  scheduled: ScheduledChange | null;
}

/** The price of one unit on a plan at an interval, as the host sells it now. */
export interface UnitPrice {
  unitPriceCents: number;
  promotion?: UnitPromotion | null;
}

export interface NextChargeInput {
  /** The units the next charge would cover, as the host counts them now. */
  units: number;
  priceOf(plan: string, interval: BillingInterval): UnitPrice;
}

export type NextCharge =
  | { kind: "CHARGE"; at: Date; plan: string; interval: BillingInterval; units: number; amountCents: number }
  | { kind: "NONE"; reason: "FREE" | "NO_UNITS" | "NOTHING_DUE" };

export function scheduleChange(terms: SubscriptionTerms, target: PlanTarget): SubscriptionTerms {
  if (Number.isNaN(terms.nextChargeAt.getTime())) {
    throw new BillingScheduleError("the terms have no next charge date for a change to take effect at");
  }
  if (target.kind === "PLAN" && target.plan === terms.plan && target.interval === terms.interval) {
    return { ...terms, scheduled: null };
  }
  return { ...terms, scheduled: { target: { ...target }, effectiveAt: terms.nextChargeAt } };
}

export function undoChange(terms: SubscriptionTerms, state: { chargeMade: boolean }): SubscriptionTerms {
  if (!terms.scheduled) return terms;
  if (state.chargeMade) {
    throw new BillingScheduleError("the change already took effect with the charge made; it can no longer be undone");
  }
  return { ...terms, scheduled: null };
}

/**
 * What the next charge will be under the terms and the change waiting on
 * them: its date, plan, interval, unit count and amount, or no charge for a
 * move to free, for 0 units, or for units that come to 0 (a promotion of the
 * whole price, a price of 0): a zero amount is never a charge. The amount follows the per-unit rule — one
 * unit at the promoted price while a promotion lasts, the rest at the unit
 * price — for the period starting at the next charge.
 */
export function nextCharge(terms: SubscriptionTerms, input: NextChargeInput): NextCharge {
  const target: PlanTarget = terms.scheduled?.target ?? { kind: "PLAN", plan: terms.plan, interval: terms.interval };
  if (target.kind === "FREE") return { kind: "NONE", reason: "FREE" };
  if (!isWhole(input.units)) throw new BillingUnitError(`a unit count of ${input.units} is not a whole number, 0 or more`);
  if (input.units === 0) return { kind: "NONE", reason: "NO_UNITS" };
  const price = input.priceOf(target.plan, target.interval);
  const amountCents = amountAt(price, input.units, terms.nextChargeAt);
  if (amountCents === 0) return { kind: "NONE", reason: "NOTHING_DUE" };
  return {
    kind: "CHARGE",
    at: terms.nextChargeAt,
    plan: target.plan,
    interval: target.interval,
    units: input.units,
    amountCents,
  };
}

function amountAt(price: UnitPrice, units: number, at: Date): number {
  if (!isWhole(price.unitPriceCents)) throw new BillingUnitError(`a unit price of ${price.unitPriceCents} is not whole`);
  const promotion = price.promotion;
  const promoted = promotion && (promotion.until === null || at.getTime() < promotion.until.getTime());
  if (promoted && !isWhole(promotion.unitPriceCents)) {
    throw new BillingUnitError(`a promoted unit price of ${promotion.unitPriceCents} is not whole`);
  }
  const amount = promoted ? promotion.unitPriceCents + (units - 1) * price.unitPriceCents : units * price.unitPriceCents;
  if (!Number.isSafeInteger(amount)) throw new BillingUnitError(`a next charge of ${amount} leaves safe integers`);
  return amount;
}
