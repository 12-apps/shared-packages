import { BillingBreakdownError } from "./errors";
import { prorateYear } from "./proration";
import type { CycleCharge, CycleChargeLine, OverageLine, ProratedLine, UnitLine } from "./usage-types";
import { isWhole } from "./whole";

export { isWhole };

/**
 * The check every cycle breakdown passes (FUT-5094).
 *
 * A breakdown is what the receipt says the customer paid for, so it must
 * explain the amount to the centavo: whole, non-negative lines, each overage
 * line's own arithmetic true, one period's overage of one meter at most once,
 * at most one base, and a sum EXACTLY equal to `amountCents`. A zero-amount
 * charge is never a charge. The host runs this before persisting and on every
 * read back; the collection guard runs it before every charge.
 */
export function checkBreakdown(charge: CycleCharge): void {
  if (typeof charge.currency !== "string" || charge.currency.trim() === "") {
    throw new BillingBreakdownError("a breakdown needs its currency");
  }
  if (!isWhole(charge.amountCents) || charge.amountCents === 0) {
    throw new BillingBreakdownError(`a charge of ${charge.amountCents} is not a positive whole amount`);
  }
  if (charge.lines.length === 0) {
    throw new BillingBreakdownError("a charge with an amount needs at least one line");
  }
  const seen = new Set<string>();
  let total = 0;
  for (const line of charge.lines) {
    checkLine(line);
    const key = lineKey(line);
    if (seen.has(key)) throw new BillingBreakdownError(`the breakdown repeats ${key}`);
    seen.add(key);
    total += line.amountCents;
  }
  if (total !== charge.amountCents) {
    throw new BillingBreakdownError(`the lines sum to ${total}, not to the charge's ${charge.amountCents}`);
  }
  checkUnitCount(charge);
}

/** The unit count a charge keeps is the count its unit lines bill (FUT-8321). */
function checkUnitCount(charge: CycleCharge): void {
  if (charge.units === undefined) return;
  if (!isWhole(charge.units)) throw new BillingBreakdownError(`a charge for ${charge.units} units is not a whole count`);
  const billed = charge.lines.reduce(
    (sum, line) => (line.kind === "UNITS" || line.kind === "PROMOTED_UNIT" ? sum + line.quantity : sum),
    0,
  );
  if (billed > 0 && billed !== charge.units) {
    throw new BillingBreakdownError(`the charge says ${charge.units} units, but its lines bill ${billed}`);
  }
}

function checkLine(line: CycleChargeLine): void {
  if (!isWhole(line.amountCents)) {
    throw new BillingBreakdownError(`a ${line.kind} line of ${line.amountCents} is not a whole amount`);
  }
  if (line.kind === "OVERAGE") checkOverageArithmetic(line);
  if (line.kind === "UNITS" || line.kind === "PROMOTED_UNIT") checkUnitArithmetic(line);
  if (line.kind === "PRORATED") checkProratedArithmetic(line);
}

/** A unit line bills at least one unit, and a promotion exactly one (FUT-8321). */
function checkUnitArithmetic(line: UnitLine): void {
  if (!isWhole(line.quantity) || !isWhole(line.unitPriceCents) || line.quantity === 0) {
    throw new BillingBreakdownError(`a ${line.kind} line of ${line.quantity} units at ${line.unitPriceCents} is not whole and positive`);
  }
  if (line.kind === "PROMOTED_UNIT" && line.quantity !== 1) {
    throw new BillingBreakdownError(`a promotion covers one unit's line, not ${line.quantity}`);
  }
  if (line.amountCents !== line.quantity * line.unitPriceCents) {
    throw new BillingBreakdownError(
      `a ${line.kind} line says ${line.amountCents}, but ${line.quantity} × ${line.unitPriceCents} is ${line.quantity * line.unitPriceCents}`,
    );
  }
}

/** A prorated line states the proration of its own days, and is a charge (FUT-8321). */
function checkProratedArithmetic(line: ProratedLine): void {
  const expected = prorateYear(line.yearPriceCents, line.daysLeft);
  if (line.amountCents !== expected || expected === 0) {
    throw new BillingBreakdownError(
      `the prorated line of ${line.unitId} says ${line.amountCents}, but ${line.daysLeft} days of ${line.yearPriceCents} is ${expected}`,
    );
  }
}

function checkOverageArithmetic(line: OverageLine): void {
  const numbers = [line.used, line.allowance, line.quantity, line.unitPriceCents];
  if (!numbers.every(isWhole)) {
    throw new BillingBreakdownError(`the overage line of ${line.meter} carries a number that is not whole`);
  }
  const quantity = Math.max(0, line.used - line.allowance);
  if (line.quantity !== quantity || quantity === 0) {
    throw new BillingBreakdownError(
      `the overage line of ${line.meter} bills ${line.quantity} units, but ${line.used} used against ${line.allowance} is ${quantity}`,
    );
  }
  if (line.amountCents !== quantity * line.unitPriceCents) {
    throw new BillingBreakdownError(
      `the overage line of ${line.meter} says ${line.amountCents}, but ${quantity} × ${line.unitPriceCents} is ${quantity * line.unitPriceCents}`,
    );
  }
}

/**
 * One BASE per breakdown; one OVERAGE per (meter, usage period); one UNITS
 * and one PROMOTED_UNIT per period; one PRORATED per (unit, entry).
 */
function lineKey(line: CycleChargeLine): string {
  const start = line.period.start.toISOString();
  switch (line.kind) {
    case "BASE":
      return "the base";
    case "OVERAGE":
      return `the overage of ${line.meter} for ${start}`;
    case "UNITS":
      return `the units for ${start}`;
    case "PROMOTED_UNIT":
      return `the promoted unit for ${start}`;
    case "PRORATED":
      return `the prorated share of ${line.unitId} from ${start}`;
  }
}
