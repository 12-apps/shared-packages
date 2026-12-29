/**
 * The shapes of usage pricing (FUT-5094): usage past an allowance, billed on
 * the next cycle. See `./usage.ts` for the composer and `./breakdown.ts` for
 * the check every persisted breakdown passes.
 */

/** One metered allowance — the host's commercial numbers, as config. */
export interface MeteredAllowance {
  /** The host's own name for what is counted. Opaque to the package. */
  meter: string;
  /** Units included in every period. A whole number, 0 or more. */
  allowance: number;
  /** The price of each unit past the allowance, in whole minor units (centavos). */
  unitPriceCents: number;
}

export interface UsagePricingPolicy {
  /** The one currency every line is in (ISO 4217). */
  currency: string;
  meters: readonly MeteredAllowance[];
}

export interface UsagePeriod {
  start: Date;
  end: Date;
}

/**
 * What the host counted for one meter over one period.
 *
 * `overage` is how a host switches billing past the allowance off without the
 * package knowing why: `OFF` (its own switch — per customer or platform-wide)
 * and `EXEMPT` (a customer out of scope) both bill nothing past the allowance,
 * and neither waits on a count that is not final.
 */
export interface UsageReading {
  meter: string;
  /** The period the count covers — must be the composed `usagePeriod`. */
  period: UsagePeriod;
  /** Units used. A whole number, 0 or more. */
  used: number;
  /**
   * True once nothing can still move the count. A host that dates each unit
   * by the moment it COMMITS (a late commit counts in the period it commits
   * in) can declare an ended period final at its boundary, with no grace
   * window.
   */
  final: boolean;
  /** `BILLED` bills past the allowance; `OFF` and `EXEMPT` bill nothing past it. */
  overage: "BILLED" | "OFF" | "EXEMPT";
  /**
   * A host-adjusted allowance for THIS period, else the meter's. Omit it to
   * bill a period cut short (a downgrade) against the FULL allowance.
   */
  allowance?: number;
}

export interface BaseLine {
  kind: "BASE";
  amountCents: number;
  /** The period this base price pays for (the new cycle). */
  period: UsagePeriod;
}

export interface OverageLine {
  kind: "OVERAGE";
  meter: string;
  /** The period whose usage this line bills (the one that ended). */
  period: UsagePeriod;
  used: number;
  allowance: number;
  /** `max(0, used - allowance)`. A line exists only when this is above 0. */
  quantity: number;
  unitPriceCents: number;
  /** `quantity * unitPriceCents`, exact. */
  amountCents: number;
}

export type CycleChargeLine = BaseLine | OverageLine | UnitLine | ProratedLine | UpgradeDifferenceLine;

/**
 * Units charged at one price for one period (FUT-8321): `quantity` units at
 * `unitPriceCents` each. A line exists only when `quantity` is above 0.
 */
export interface UnitsLine {
  kind: "UNITS";
  /** The period these units pay for (the new cycle). */
  period: UsagePeriod;
  quantity: number;
  unitPriceCents: number;
  /** `quantity * unitPriceCents`, exact. */
  amountCents: number;
}

/**
 * The ONE unit a promotion covers (FUT-8321): always `quantity: 1`, at the
 * promoted price, beside a `UNITS` line for the others at the unit price.
 */
export interface PromotedUnitLine {
  kind: "PROMOTED_UNIT";
  period: UsagePeriod;
  /** Always 1; typed wide so a breakdown read back can be checked for it. */
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
}

/** The lines a per-unit cycle is made of. */
export type UnitLine = UnitsLine | PromotedUnitLine;

/**
 * One unit's share of a year already paid (FUT-8321), charged when it
 * enters mid-period: `min(yearPriceCents, roundHalfUp(yearPriceCents *
 * daysLeft / 365))`. The period runs from the entry to the renewal.
 */
export interface ProratedLine {
  kind: "PRORATED";
  /** The host's own id of the unit that entered. Opaque to the package. */
  unitId: string;
  period: UsagePeriod;
  /** Whole calendar days, entry inclusive, renewal exclusive. */
  daysLeft: number;
  /** The regular per-unit year price, never a promoted one. */
  yearPriceCents: number;
  amountCents: number;
}

/**
 * The difference an upgrade owes for the rest of a paid period (FUT-9290):
 * per unit, `(toPriceCents - fromPriceCents)` prorated over the days left
 * (`prorateYear` for a year, `prorateMonth` over `periodDays` for a month),
 * rounded half-up to whole minor units, then times `quantity` units. The
 * period runs from the upgrade to the renewal.
 */
export interface UpgradeDifferenceLine {
  kind: "UPGRADE_DIFFERENCE";
  period: UsagePeriod;
  interval: "MONTH" | "YEAR";
  /** Whole calendar days, the upgrade's day inclusive, the renewal's exclusive. */
  daysLeft: number;
  /** The paid period's own days: the month's divisor; 365 for a year. */
  periodDays: number;
  /** The per-unit regular price of the plan left, never a promoted one. */
  fromPriceCents: number;
  /** The per-unit list price of the plan taken. */
  toPriceCents: number;
  /** The units the difference is owed for. */
  quantity: number;
  /** One unit's prorated difference. */
  unitAmountCents: number;
  /** `quantity * unitAmountCents`, exact. */
  amountCents: number;
}

export interface CycleCharge {
  amountCents: number;
  currency: string;
  lines: readonly CycleChargeLine[];
  /**
   * The units this charge covered, as charged (FUT-8321). Set on a per-unit
   * charge and kept: a later join or leave never recounts a past charge.
   */
  units?: number;
}

export type CycleChargeResult =
  /** `charge: null` when there is nothing to bill — never a zero-amount charge. */
  | { ready: true; charge: CycleCharge | null }
  /** Some BILLED meter's count is not final yet: compose again later. */
  | { ready: false; waitingFor: readonly string[] };

/** The new cycle's own price. */
export interface ComposeBase {
  amountCents: number;
  currency: string;
  period: UsagePeriod;
  /**
   * The per-unit lines this price is made of (FUT-8321), from
   * `createUnitPricing().base`. Given, they stand in the breakdown for the
   * single BASE line, must sum to `amountCents`, and the charge keeps their
   * unit count. Absent, the base is one BASE line, as before.
   */
  lines?: readonly UnitLine[];
}

/** One period's overage of one meter, already carried by a cycle. */
export interface BilledOverage {
  meter: string;
  periodStart: Date;
}

export interface ComposeInput {
  /**
   * The new cycle's own price; null for a final settlement (no further cycle,
   * e.g. a cancellation), whose charge is the overage alone, or nothing.
   */
  base: ComposeBase | null;
  /** The period whose usage this charge settles — the one that just ended. */
  usagePeriod: UsagePeriod;
  /** Exactly one reading per meter the policy declares. */
  readings: readonly UsageReading[];
  /**
   * Overage already carried by another cycle of this subscription that is
   * pending, paid OR REFUNDED: never billed again. A refund returns the whole
   * charge, overage included, and that overage is waived, not re-billed. Only
   * a FAILED cycle's lines are left out, so its retry carries the same overage.
   */
  alreadyBilled: readonly BilledOverage[];
}

export interface UsagePricing {
  compose(input: ComposeInput): CycleChargeResult;
}
