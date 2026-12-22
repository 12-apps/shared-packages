/**
 * The shapes of per-unit pricing (FUT-8321): one subscription that pays for
 * a number of units, each at the price the host passes in. See `./units.ts`.
 */
import type { ComposeBase, CycleCharge, UsagePeriod } from "./usage-types";

export interface UnitPricingPolicy {
  /** The one currency every line is in (ISO 4217). */
  currency: string;
}

/**
 * A promotion frozen at subscribe. It covers ONE unit's line, at
 * `unitPriceCents`, for every period that starts before `until` (null: for
 * as long as the subscription lives). The host decides how long it lasts.
 */
export interface UnitPromotion {
  unitPriceCents: number;
  until: Date | null;
}

export interface UnitCycleInput {
  /** The host's subscription id, for the idempotency key. */
  subscriptionId: string;
  /** Units covered by this cycle, as the host counts them now. */
  units: number;
  /** One unit's regular price for the cycle, in whole minor units. */
  unitPriceCents: number;
  promotion?: UnitPromotion | null;
  /** The period this cycle pays for. */
  period: UsagePeriod;
}

export interface UnitProrationInput {
  subscriptionId: string;
  /** The host's id of the unit that entered. */
  unitId: string;
  /** The plan's REGULAR per-unit year price — never a promoted one. */
  yearPriceCents: number;
  /** The start of the paid period the unit enters (the key's period). */
  periodStart: Date;
  /** When the unit entered. */
  entry: Date;
  /** When the paid year renews. */
  renewal: Date;
  /** The host's IANA time zone, in which calendar days are counted. */
  timeZone: string;
}

/**
 * A charge as made, frozen: `units` is the count it covered, never
 * recounted, and `idempotencyKey` is what the host stores under a unique
 * constraint so the same charge is never made twice.
 */
export interface UnitCharge extends CycleCharge {
  units: number;
  idempotencyKey: string;
}

export interface UnitPricing {
  /**
   * The cycle's charge, or null when it comes to 0: 0 units, a price of 0, or
   * one unit under a promotion of the whole price. A zero amount is never a
   * charge.
   */
  cycle(input: UnitCycleInput): UnitCharge | null;
  /**
   * The cycle's price as a `ComposeBase` for `createUsagePricing().compose`,
   * so usage past an allowance and the units land in ONE charge. Null when the
   * units come to 0, as for `cycle`: the compose then bills the overage
   * alone, or nothing.
   */
  base(input: UnitCycleInput): ComposeBase | null;
  /** A unit's share of a paid year, or null when it comes to 0 (no day left, a year price of 0). */
  prorate(input: UnitProrationInput): UnitCharge | null;
}
