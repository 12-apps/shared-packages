// @vitest-environment node
/**
 * An upgrade inside a paid period (FUT-9290) — the CONTRACT.
 *
 * The plan taken applies at once and the difference is owed for the days
 * left: per unit, `(to - from)` prorated (a year over 365, a month over its
 * own days), rounded half-up to whole cents, then times the units. Every
 * figure is a plain number; nothing is read from the package.
 */
import { describe, expect, it } from "vitest";

import {
  BillingBreakdownError,
  BillingUnitError,
  checkBreakdown,
  createUnitPricing,
  cycleChargeKey,
  prorateMonth,
  proratedChargeKey,
  upgradeChargeKey,
  type CycleCharge,
  type UnitUpgradeInput,
} from "../index";

const pricing = createUnitPricing({ currency: "BRL" });
const ZONE = "America/Sao_Paulo";
// 2026-03-01 00:00 and 2026-04-01 00:00 in São Paulo (UTC-3): a 31-day month.
const MARCH = new Date("2026-03-01T03:00:00.000Z");
const APRIL = new Date("2026-04-01T03:00:00.000Z");

const monthly = (over: Partial<UnitUpgradeInput> = {}): UnitUpgradeInput => ({
  subscriptionId: "sub-1",
  targetPlanKey: "max",
  interval: "MONTH",
  periodStart: MARCH,
  fromPriceCents: 14900,
  toPriceCents: 24900,
  units: 3,
  entry: new Date("2026-03-17T15:00:00.000Z"),
  renewal: APRIL,
  timeZone: ZONE,
  ...over,
});

describe("the proration of a paid month", () => {
  it("divides by the month's own days and rounds half-up", () => {
    expect(prorateMonth(10000, 15, 31)).toBe(4839); // 4838.709…
    expect(prorateMonth(10000, 15, 30)).toBe(5000);
    expect(prorateMonth(3, 1, 2)).toBe(2); // an exact half rounds up
    expect(prorateMonth(1, 1, 3)).toBe(0);
  });

  it("is capped at the month price and refuses a period of no days", () => {
    expect(prorateMonth(10000, 31, 30)).toBe(10000);
    expect(() => prorateMonth(10000, 1, 0)).toThrow(BillingUnitError);
    expect(() => prorateMonth(100.5, 1, 30)).toThrow(BillingUnitError);
  });
});

describe("an upgrade's charge", () => {
  it("charges the monthly difference per unit, rounded, then times the units", () => {
    // 17 to 31 March in São Paulo: 15 days of 31; 10000 × 15 / 31 = 4838.7 → 4839 a unit.
    const charge = pricing.upgrade(monthly());
    expect(charge).not.toBeNull();
    expect(charge?.amountCents).toBe(3 * 4839);
    expect(charge?.units).toBe(3);
    expect(charge?.lines).toEqual([
      expect.objectContaining({ kind: "UPGRADE_DIFFERENCE", interval: "MONTH", daysLeft: 15, periodDays: 31, quantity: 3, unitAmountCents: 4839 }),
    ]);
    expect(charge?.idempotencyKey).toBe(upgradeChargeKey("sub-1", MARCH, "max"));
  });

  it("divides a year by 365", () => {
    const yearStart = new Date("2026-01-10T03:00:00.000Z");
    const renewal = new Date("2027-01-10T03:00:00.000Z");
    const charge = pricing.upgrade(
      monthly({ interval: "YEAR", periodStart: yearStart, renewal, fromPriceCents: 100000, toPriceCents: 219000, units: 2, entry: new Date("2026-09-01T15:00:00.000Z") }),
    );
    // 1 Sep 2026 to 10 Jan 2027: 131 days; 119000 × 131 / 365 = 42709.58… → 42710.
    expect(charge?.lines[0]).toEqual(expect.objectContaining({ daysLeft: 131, periodDays: 365, unitAmountCents: 42710 }));
    expect(charge?.amountCents).toBe(85420);
  });

  it("is no charge for 0 units, on the renewal day, or when a unit's share rounds to 0", () => {
    expect(pricing.upgrade(monthly({ units: 0 }))).toBeNull();
    expect(pricing.upgrade(monthly({ entry: APRIL }))).toBeNull();
    expect(pricing.upgrade(monthly({ fromPriceCents: 100, toPriceCents: 101, entry: new Date("2026-03-31T15:00:00.000Z") }))).toBeNull();
  });

  it("refuses a target price not above the price left, an entry before the period, or a count that is not whole", () => {
    expect(() => pricing.upgrade(monthly({ toPriceCents: 14900 }))).toThrow(BillingUnitError);
    expect(() => pricing.upgrade(monthly({ toPriceCents: 9900 }))).toThrow(BillingUnitError);
    expect(() => pricing.upgrade(monthly({ entry: new Date("2026-02-27T15:00:00.000Z") }))).toThrow(BillingUnitError);
    expect(() => pricing.upgrade(monthly({ units: 1.5 }))).toThrow(BillingUnitError);
  });

  it("has a key disjoint from the cycle's and the prorated one's, one per plan taken", () => {
    const key = upgradeChargeKey("sub-1", MARCH, "max");
    expect(key).not.toBe(cycleChargeKey("sub-1", MARCH));
    expect(key).not.toBe(proratedChargeKey("sub-1", "max", MARCH));
    expect(key).not.toBe(upgradeChargeKey("sub-1", MARCH, "pro"));
    expect(JSON.parse(key)).toEqual(["upgrade", "sub-1", MARCH.toISOString(), "max"]);
  });
});

describe("the breakdown check reads the upgrade line's own arithmetic", () => {
  const made = (): CycleCharge => {
    const charge = pricing.upgrade(monthly());
    if (!charge) throw new Error("expected a charge");
    return { ...charge, lines: charge.lines.map((line) => ({ ...line })) };
  };

  it("passes the charge as made", () => {
    expect(() => checkBreakdown(made())).not.toThrow();
  });

  it("refuses a unit share that is not the proration of its days", () => {
    const charge = made();
    charge.lines = [{ ...charge.lines[0], unitAmountCents: 4838, amountCents: 3 * 4838 } as (typeof charge.lines)[number]];
    charge.amountCents = 3 * 4838;
    expect(() => checkBreakdown(charge)).toThrow(BillingBreakdownError);
  });

  it("refuses a year that does not divide by 365, and a unit count the line does not bill", () => {
    const year = made();
    year.lines = [{ ...year.lines[0], interval: "YEAR" } as (typeof year.lines)[number]];
    expect(() => checkBreakdown(year)).toThrow(BillingBreakdownError);
    const count = made();
    count.units = 4;
    expect(() => checkBreakdown(count)).toThrow(BillingBreakdownError);
  });
});
