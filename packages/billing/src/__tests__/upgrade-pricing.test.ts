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

function pricing() {
  return createUnitPricing({ currency: "BRL" });
}
const ZONE = "America/Sao_Paulo";
// 2026-03-01 00:00 and 2026-04-01 00:00 in São Paulo (UTC-3): a 31-day month.
function march(): Date {
  return new Date("2026-03-01T03:00:00.000Z");
}
function april(): Date {
  return new Date("2026-04-01T03:00:00.000Z");
}

const monthly = (over: Partial<UnitUpgradeInput> = {}): UnitUpgradeInput => ({
  subscriptionId: "sub-1",
  targetPlanKey: "max",
  interval: "MONTH",
  periodStart: march(),
  fromPriceCents: 14900,
  toPriceCents: 24900,
  units: 3,
  entry: new Date("2026-03-17T15:00:00.000Z"),
  renewal: april(),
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
    const charge = pricing().upgrade(monthly());
    expect(charge).not.toBeNull();
    expect(charge?.amountCents).toBe(3 * 4839);
    expect(charge?.units).toBe(3);
    expect(charge?.lines).toEqual([
      expect.objectContaining({ kind: "UPGRADE_DIFFERENCE", interval: "MONTH", daysLeft: 15, periodDays: 31, quantity: 3, unitAmountCents: 4839 }),
    ]);
    expect(charge?.idempotencyKey).toBe(upgradeChargeKey("sub-1", march(), "max"));
  });

  it("divides a year by 365", () => {
    const yearStart = new Date("2026-01-10T03:00:00.000Z");
    const renewal = new Date("2027-01-10T03:00:00.000Z");
    const charge = pricing().upgrade(
      monthly({ interval: "YEAR", periodStart: yearStart, renewal, fromPriceCents: 100000, toPriceCents: 219000, units: 2, entry: new Date("2026-09-01T15:00:00.000Z") }),
    );
    // 1 Sep 2026 to 10 Jan 2027: 131 days; 119000 × 131 / 365 = 42709.58… → 42710.
    expect(charge?.lines[0]).toEqual(expect.objectContaining({ daysLeft: 131, periodDays: 365, unitAmountCents: 42710 }));
    expect(charge?.amountCents).toBe(85420);
  });

  it("is no charge for 0 units, on the renewal day, or when a unit's share rounds to 0", () => {
    expect(pricing().upgrade(monthly({ units: 0 }))).toBeNull();
    expect(pricing().upgrade(monthly({ entry: april() }))).toBeNull();
    expect(pricing().upgrade(monthly({ fromPriceCents: 100, toPriceCents: 101, entry: new Date("2026-03-31T15:00:00.000Z") }))).toBeNull();
  });

  it("refuses a target price not above the price left, an entry before the period, or a count that is not whole", () => {
    expect(() => pricing().upgrade(monthly({ toPriceCents: 14900 }))).toThrow(BillingUnitError);
    expect(() => pricing().upgrade(monthly({ toPriceCents: 9900 }))).toThrow(BillingUnitError);
    expect(() => pricing().upgrade(monthly({ entry: new Date("2026-02-27T15:00:00.000Z") }))).toThrow(BillingUnitError);
    expect(() => pricing().upgrade(monthly({ units: 1.5 }))).toThrow(BillingUnitError);
  });

  it("has a key disjoint from the cycle's and the prorated one's, one per plan taken", () => {
    const key = upgradeChargeKey("sub-1", march(), "max");
    expect(key).not.toBe(cycleChargeKey("sub-1", march()));
    expect(key).not.toBe(proratedChargeKey("sub-1", "max", march()));
    expect(key).not.toBe(upgradeChargeKey("sub-1", march(), "pro"));
    expect(JSON.parse(key)).toEqual(["upgrade", "sub-1", march().toISOString(), "max"]);
  });
});

/**
 * The money contract, case by case (FUT-9459): every expected figure is
 * worked by hand in the comment beside it. Dates are São Paulo midnights
 * (UTC-3, no daylight saving), so a period starts at 03:00 UTC.
 */
const local = (day: string): Date => new Date(`${day}T03:00:00.000Z`);
const noon = (day: string): Date => new Date(`${day}T15:00:00.000Z`);

interface ContractCase {
  id: string;
  input: Partial<UnitUpgradeInput>;
  daysLeft?: number;
  periodDays?: number;
  unitCents: number | null;
  totalCents: number | null;
}

const MONTHLY_CASES: ContractCase[] = [
  // 17-31 March: 15 of 31 days; 10000 × 15 / 31 = 4838.71 → 4839; × 3 = 14517 (never 14516, the unrounded total).
  { id: "M1 31-day month, rounds up", input: {}, daysLeft: 15, periodDays: 31, unitCents: 4839, totalCents: 14517 },
  // April 2026: 16-30 April, 15 of 30 days; 10000 × 15 / 30 = 5000; × 2 = 10000.
  {
    id: "M2 30-day month, exact",
    input: { periodStart: local("2026-04-01"), renewal: local("2026-05-01"), entry: noon("2026-04-16"), units: 2 },
    daysLeft: 15,
    periodDays: 30,
    unitCents: 5000,
    totalCents: 10000,
  },
  // February 2026: 15-28 February, 14 of 28 days; 10001 × 14 / 28 = 5000.5, an exact half → 5001.
  {
    id: "M3 28-day month, exact half rounds up",
    input: { periodStart: local("2026-02-01"), renewal: local("2026-03-01"), entry: noon("2026-02-15"), fromPriceCents: 14900, toPriceCents: 24901, units: 1 },
    daysLeft: 14,
    periodDays: 28,
    unitCents: 5001,
    totalCents: 5001,
  },
  // February 2028 (leap): 2-29 February, 28 of 29 days; 10000 × 28 / 29 = 9655.17 → 9655.
  {
    id: "M4 29-day month, rounds down",
    input: { periodStart: local("2028-02-01"), renewal: local("2028-03-01"), entry: noon("2028-02-02"), units: 1 },
    daysLeft: 28,
    periodDays: 29,
    unitCents: 9655,
    totalCents: 9655,
  },
  // The period's first day: 31 of 31 days, the whole difference (the cap); × 2 = 20000.
  { id: "M5 day 0, the whole difference", input: { entry: noon("2026-03-01"), units: 2 }, daysLeft: 31, periodDays: 31, unitCents: 10000, totalCents: 20000 },
  // The last day before the renewal: 1 of 31; 10000 / 31 = 322.58 → 323; × 3 = 969.
  { id: "M6 1 day left", input: { entry: noon("2026-03-31") }, daysLeft: 1, periodDays: 31, unitCents: 323, totalCents: 969 },
  // The renewal's own calendar day: 0 days left, no charge.
  { id: "M7 renewal day", input: { entry: new Date("2026-04-01T20:00:00.000Z") }, unitCents: null, totalCents: null },
  // A difference of 1 cent, 1 of 31 days: 0.03 → 0, no charge.
  { id: "M8 rounds to 0 cents", input: { fromPriceCents: 100, toPriceCents: 101, entry: noon("2026-03-31") }, unitCents: null, totalCents: null },
  // 0 units: no charge.
  { id: "M9 0 units", input: { units: 0 }, unitCents: null, totalCents: null },
  // 1 cent, 16 of 31 days: 0.516 → 1 a unit; × 10 = 10 (units × unrounded would be 5.16 → 5).
  {
    id: "M10 per unit rounded, then × units",
    input: { fromPriceCents: 100, toPriceCents: 101, entry: noon("2026-03-16"), units: 10 },
    daysLeft: 16,
    periodDays: 31,
    unitCents: 1,
    totalCents: 10,
  },
];

function yearly(over: Partial<UnitUpgradeInput>): Partial<UnitUpgradeInput> {
  return { interval: "YEAR", periodStart: local("2026-01-10"), renewal: local("2027-01-10"), fromPriceCents: 100000, toPriceCents: 219000, ...over };
}

const YEARLY_CASES: ContractCase[] = [
  // 1 Sep 2026 to 10 Jan 2027: 131 days; 119000 × 131 / 365 = 42709.59 → 42710; × 2 = 85420.
  { id: "Y1 131 days, rounds up", input: yearly({ entry: noon("2026-09-01"), units: 2 }), daysLeft: 131, periodDays: 365, unitCents: 42710, totalCents: 85420 },
  // Day 0 of a period holding 29 Feb 2028: 366 days; 100000 × 366 / 365 = 100274 → capped at 100000.
  {
    id: "Y2 day 0 of a 366-day year, capped",
    input: yearly({ periodStart: local("2027-03-01"), renewal: local("2028-03-01"), entry: noon("2027-03-01"), fromPriceCents: 100000, toPriceCents: 200000, units: 1 }),
    daysLeft: 366,
    periodDays: 365,
    unitCents: 100000,
    totalCents: 100000,
  },
  // The last day: 1 day; 119000 / 365 = 326.03 → 326; × 2 = 652.
  { id: "Y3 1 day left", input: yearly({ entry: noon("2027-01-09"), units: 2 }), daysLeft: 1, periodDays: 365, unitCents: 326, totalCents: 652 },
  // A 1-cent difference, 1 day: 0.003 → 0, no charge.
  { id: "Y4 rounds to 0 cents", input: yearly({ fromPriceCents: 100, toPriceCents: 101, entry: noon("2027-01-09") }), unitCents: null, totalCents: null },
  // 0 units: no charge.
  { id: "Y5 0 units", input: yearly({ entry: noon("2026-09-01"), units: 0 }), unitCents: null, totalCents: null },
  // 1 cent, 11 Jul 2026 to 10 Jan 2027 = 183 days: 0.501 → 1 a unit; × 7 = 7 (7 × 183 / 365 = 3.51 → 4 unrounded).
  {
    id: "Y6 per unit rounded, then × units",
    input: yearly({ fromPriceCents: 100, toPriceCents: 101, entry: noon("2026-07-11"), units: 7 }),
    daysLeft: 183,
    periodDays: 365,
    unitCents: 1,
    totalCents: 7,
  },
  // The renewal's own calendar day: no charge.
  { id: "Y7 renewal day", input: yearly({ entry: new Date("2027-01-10T20:00:00.000Z"), units: 2 }), unitCents: null, totalCents: null },
];

describe("the money contract of an upgrade", () => {
  it.each([...MONTHLY_CASES, ...YEARLY_CASES])("$id", ({ input, daysLeft, periodDays, unitCents, totalCents }) => {
    const upgradeCharge = pricing().upgrade(monthly(input));
    if (totalCents === null) {
      expect(upgradeCharge).toBeNull();
      return;
    }
    expect(upgradeCharge?.amountCents).toBe(totalCents);
    expect(upgradeCharge?.lines).toEqual([expect.objectContaining({ kind: "UPGRADE_DIFFERENCE", daysLeft, periodDays, unitAmountCents: unitCents, amountCents: totalCents })]);
    expect(() => checkBreakdown(upgradeCharge as CycleCharge)).not.toThrow();
  });

  it("asked twice, makes the same charge under the same key, and a retry later that day owes the same", () => {
    const first = pricing().upgrade(monthly());
    expect(pricing().upgrade(monthly())).toEqual(first);
    const retry = pricing().upgrade(monthly({ entry: new Date("2026-03-17T20:00:00.000Z") }));
    expect(retry?.idempotencyKey).toBe(first?.idempotencyKey);
    expect(retry?.amountCents).toBe(first?.amountCents);
  });
});

describe("the breakdown check reads the upgrade line's own arithmetic", () => {
  function made(): CycleCharge {
    const fresh = pricing().upgrade(monthly());
    if (!fresh) throw new Error("expected a charge");
    return { ...fresh, lines: fresh.lines.map((line) => ({ ...line })) };
  }

  it("passes the charge as made", () => {
    expect(() => checkBreakdown(made())).not.toThrow();
  });

  it("refuses a unit share that is not the proration of its days", () => {
    const charge = made();
    charge.lines = [{ ...charge.lines[0], unitAmountCents: 4838, amountCents: 3 * 4838 } as (typeof charge.lines)[number]];
    charge.amountCents = 3 * 4838;
    expect(() => checkBreakdown(charge)).toThrow(BillingBreakdownError);
  });

  it("refuses an amount that is not the unit share times the units, no unit, and no price rise", () => {
    const amount = made();
    amount.lines = [{ ...amount.lines[0], amountCents: 14516 } as (typeof amount.lines)[number]];
    amount.amountCents = 14516;
    expect(() => checkBreakdown(amount)).toThrow(BillingBreakdownError);
    const none = made();
    none.lines = [{ ...none.lines[0], quantity: 0, amountCents: 0 } as (typeof none.lines)[number]];
    none.amountCents = 0;
    none.units = 0;
    expect(() => checkBreakdown(none)).toThrow(BillingBreakdownError);
    const flat = made();
    flat.lines = [{ ...flat.lines[0], toPriceCents: 14900 } as (typeof flat.lines)[number]];
    expect(() => checkBreakdown(flat)).toThrow(BillingBreakdownError);
  });

  it("refuses a year that does not divide by 365, and a unit count the line does not bill", () => {
    const asYear = made();
    asYear.lines = [{ ...asYear.lines[0], interval: "YEAR" } as (typeof asYear.lines)[number]];
    expect(() => checkBreakdown(asYear)).toThrow(BillingBreakdownError);
    const count = made();
    count.units = 4;
    expect(() => checkBreakdown(count)).toThrow(BillingBreakdownError);
    const sealed = pricing().upgrade(monthly(yearly({ entry: noon("2026-09-01"), units: 2 })));
    if (!sealed) throw new Error("expected a yearly charge");
    const leap: CycleCharge = { ...sealed, lines: [{ ...sealed.lines[0], periodDays: 366 } as (typeof sealed.lines)[number]] };
    expect(() => checkBreakdown(leap)).toThrow(BillingBreakdownError);
    const dayless = made();
    dayless.lines = [{ ...dayless.lines[0], periodDays: 0 } as (typeof dayless.lines)[number]];
    expect(() => checkBreakdown(dayless)).toThrow(BillingBreakdownError);
  });

  it("refuses a falling price as a breakdown error, not as a proration one", () => {
    const falling = made();
    falling.lines = [{ ...falling.lines[0], toPriceCents: 9900 } as (typeof falling.lines)[number]];
    expect(() => checkBreakdown(falling)).toThrow(BillingBreakdownError);
  });

  it("refuses an upgrade line of no unit or of a 0-cent share even beside a line that carries the amount", () => {
    function beside(over: Record<string, number>): CycleCharge {
      const carrier = pricing().prorate({
        subscriptionId: "sub-1",
        unitId: "unit-1",
        yearPriceCents: 365000,
        periodStart: march(),
        entry: new Date("2026-03-17T15:00:00.000Z"),
        renewal: april(),
        timeZone: ZONE,
      });
      if (!carrier) throw new Error("expected a prorated charge");
      const line = { ...made().lines[0], ...over } as CycleCharge["lines"][number];
      const units = "quantity" in line ? line.quantity : 0;
      return { ...carrier, lines: [...carrier.lines, line], amountCents: carrier.amountCents + line.amountCents, units };
    }
    expect(() => checkBreakdown(beside({}))).not.toThrow();
    expect(() => checkBreakdown(beside({ quantity: 0, amountCents: 0 }))).toThrow(BillingBreakdownError);
    expect(() => checkBreakdown(beside({ fromPriceCents: 100, toPriceCents: 101, daysLeft: 1, unitAmountCents: 0, amountCents: 0 }))).toThrow(
      BillingBreakdownError,
    );
  });
});
