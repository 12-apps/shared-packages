import { checkBreakdown } from "./breakdown";
import { BillingConfigError, BillingUnitError } from "./errors";
import { prorateYear, prorationDaysLeft } from "./proration";
import type {
  UnitCharge,
  UnitCycleInput,
  UnitPricing,
  UnitPricingPolicy,
  UnitProrationInput,
} from "./unit-types";
import type { ComposeBase, CycleChargeLine, UnitLine } from "./usage-types";
import { isWhole } from "./whole";

/**
 * Pricing per unit (FUT-8321): one subscription pays for every unit it
 * covers, `units × unitPriceCents`, with a promotion on ONE unit's line, and
 * a unit that enters a paid year pays its prorated share. The package never
 * counts units and holds no price: the host passes both, every time.
 *
 * Every charge comes out frozen, with the unit count it covered and its
 * idempotency key, and passes `checkBreakdown` before it is returned.
 */
export function createUnitPricing(policy: UnitPricingPolicy): UnitPricing {
  if (typeof policy.currency !== "string" || policy.currency.trim() === "") {
    throw new BillingConfigError("unit pricing", "`currency` is required");
  }
  const { currency } = policy;

  return {
    cycle(input) {
      const lines = unitLines(input);
      if (lines.length === 0) return null;
      return seal({ currency, lines, units: input.units, idempotencyKey: cycleChargeKey(input.subscriptionId, input.period.start) });
    },
    base(input) {
      const lines = unitLines(input);
      if (lines.length === 0) return null;
      const base: ComposeBase = { amountCents: sum(lines), currency, period: input.period, lines };
      return base;
    },
    prorate(input) {
      const line = proratedLine(input);
      if (!line) return null;
      return seal({
        currency,
        lines: [line],
        units: 1,
        idempotencyKey: proratedChargeKey(input.subscriptionId, input.unitId, input.periodStart),
      });
    },
  };
}

/** The key of a cycle's charge: one per (subscription, period start). */
export function cycleChargeKey(subscriptionId: string, periodStart: Date): string {
  return JSON.stringify(["cycle", subscriptionId, periodStart.toISOString()]);
}

/** The key of a unit's prorated charge: one per (subscription, unit, period it enters). */
export function proratedChargeKey(subscriptionId: string, unitId: string, periodStart: Date): string {
  return JSON.stringify(["prorated", subscriptionId, unitId, periodStart.toISOString()]);
}

function unitLines(input: UnitCycleInput): UnitLine[] {
  assertWhole(input.units, "a unit count");
  assertWhole(input.unitPriceCents, "a unit price");
  if (input.units === 0) return [];
  const promotion = livePromotion(input);
  const lines: UnitLine[] = [];
  if (promotion !== null) {
    lines.push({ kind: "PROMOTED_UNIT", period: input.period, quantity: 1, unitPriceCents: promotion, amountCents: promotion });
  }
  const regular = promotion === null ? input.units : input.units - 1;
  if (regular > 0) {
    const amountCents = regular * input.unitPriceCents;
    if (!Number.isSafeInteger(amountCents)) {
      throw new BillingUnitError(`${regular} units × ${input.unitPriceCents} leaves safe integers`);
    }
    lines.push({ kind: "UNITS", period: input.period, quantity: regular, unitPriceCents: input.unitPriceCents, amountCents });
  }
  return lines;
}

/** The promoted price when the promotion covers this period, else null. */
function livePromotion(input: UnitCycleInput): number | null {
  const promotion = input.promotion;
  if (!promotion) return null;
  assertWhole(promotion.unitPriceCents, "a promoted unit price");
  if (promotion.until !== null && input.period.start.getTime() >= promotion.until.getTime()) return null;
  return promotion.unitPriceCents;
}

function proratedLine(input: UnitProrationInput): CycleChargeLine | null {
  if (input.entry.getTime() < input.periodStart.getTime()) {
    throw new BillingUnitError(`an entry on ${input.entry.toISOString()} is before the period it enters`);
  }
  const daysLeft = prorationDaysLeft(input.entry, input.renewal, input.timeZone);
  const amountCents = prorateYear(input.yearPriceCents, daysLeft);
  if (amountCents === 0) return null;
  return {
    kind: "PRORATED",
    unitId: input.unitId,
    period: { start: input.entry, end: input.renewal },
    daysLeft,
    yearPriceCents: input.yearPriceCents,
    amountCents,
  };
}

function seal(parts: { currency: string; lines: CycleChargeLine[]; units: number; idempotencyKey: string }): UnitCharge {
  const charge: UnitCharge = {
    amountCents: sum(parts.lines),
    currency: parts.currency,
    lines: Object.freeze(parts.lines.map((line) => Object.freeze(line))),
    units: parts.units,
    idempotencyKey: parts.idempotencyKey,
  };
  if (!Number.isSafeInteger(charge.amountCents)) {
    throw new BillingUnitError(`a charge of ${charge.amountCents} leaves safe integers`);
  }
  checkBreakdown(charge);
  return Object.freeze(charge);
}

function sum(lines: readonly CycleChargeLine[]): number {
  return lines.reduce((total, line) => total + line.amountCents, 0);
}

function assertWhole(value: number, what: string): void {
  if (!isWhole(value)) throw new BillingUnitError(`${what} of ${value} is not a whole number, 0 or more`);
}
