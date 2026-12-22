// @vitest-environment node
/**
 * Pricing per unit, the proration of a paid year, a change at the next
 * charge and the root check (FUT-8321) — the CONTRACT.
 *
 * Written before the implementation, which failed every `it` here: the root
 * entry exported no per-unit pricing, no proration, no scheduled change and
 * no root check. Every amount is an integer number of cents; every price and
 * date is the host's, passed in. The figures are the first adopter's
 * (24900 a unit a month, 119520 a unit a year) as plain numbers, never read
 * from the package.
 *
 * The rules this pins:
 *
 * - **Units x price.** `total = unitPriceCents x units`, integers only. 0 units
 *   is no charge (never a zero-amount charge). A promotion covers ONE unit's
 *   line while it lasts: `promoted + (units - 1) x unitPrice`.
 * - **Proration of a paid year.** `daysLeft` = whole calendar days from the
 *   entry date (inclusive) to the renewal date (exclusive), in the host's
 *   time zone. `amount = min(yearPrice, roundHalfUp(yearPrice x daysLeft / 365))`,
 *   the product taken in integers before the one division. 0 days is no
 *   charge; a leap year still divides by 365 and the cap holds. An exact half
 *   cannot occur: `2 x yearPrice x daysLeft` is even and 365 is odd, so the
 *   rounding cases below sit just above and just below the half.
 * - **A change at the next charge.** At most one, effective at the next period
 *   start; a second replaces the first; undo until the charge is made; marking
 *   it moves no money.
 * - **The unit count on each charge**, frozen: a later join or leave never
 *   changes a past record.
 * - **Idempotency keys**: cycle (subscription, period start) and prorated
 *   (subscription, unit, period start) never collide.
 * - **The root check**: subscribing and switching refuse a tenant the host says
 *   is not a root; a check that throws surfaces, never read as a root.
 */
import { describe, expect, it } from "vitest";

import {
  BillingBreakdownError,
  BillingNotRootError,
  BillingScheduleError,
  BillingUnitError,
  checkBreakdown,
  createRootGuard,
  createUnitPricing,
  createUsagePricing,
  cycleChargeKey,
  nextCharge,
  proratedChargeKey,
  prorateYear,
  prorationDaysLeft,
  scheduleChange,
  undoChange,
  type CycleCharge,
  type SubscriptionTerms,
  type UnitCycleInput,
  type UsagePeriod,
} from "../index";

const TZ = "America/Sao_Paulo";
const MONTH = 24_900;
const YEAR = 119_520;

/** UTC midnight. */
function utc(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Midnight in the host's zone (UTC-3, no daylight saving since 2019). */
function local(iso: string): Date {
  return new Date(`${iso}T03:00:00.000Z`);
}

const PERIOD: UsagePeriod = { start: utc("2026-12-10"), end: utc("2027-01-10") };

function cycle(over: Partial<UnitCycleInput> = {}): UnitCycleInput {
  return { subscriptionId: "sub-1", units: 12, unitPriceCents: MONTH, promotion: null, period: PERIOD, ...over };
}

describe("units x price", () => {
  it("charges 12 units as 12 x the unit price, in one UNITS line that sums", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const charge = pricing.cycle(cycle());
    expect(charge?.amountCents).toBe(298_800);
    expect(charge?.units).toBe(12);
    expect(charge?.lines).toEqual([
      { kind: "UNITS", period: PERIOD, quantity: 12, unitPriceCents: MONTH, amountCents: 298_800 },
    ]);
    expect(() => checkBreakdown(charge as CycleCharge)).not.toThrow();
  });

  it("charges one unit at the unit price", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(pricing.cycle(cycle({ units: 1 }))?.amountCents).toBe(MONTH);
  });

  it("charges nothing for 0 units: no charge, never a zero-amount one", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(pricing.cycle(cycle({ units: 0 }))).toBeNull();
  });

  it("refuses a unit count or a price that is not a whole number", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(() => pricing.cycle(cycle({ units: 1.5 }))).toThrow(BillingUnitError);
    expect(() => pricing.cycle(cycle({ units: -1 }))).toThrow(BillingUnitError);
    expect(() => pricing.cycle(cycle({ unitPriceCents: 249.9 }))).toThrow(BillingUnitError);
  });

  it("refuses a total past safe integers", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(() => pricing.cycle(cycle({ units: 2, unitPriceCents: Number.MAX_SAFE_INTEGER }))).toThrow(BillingUnitError);
  });

  it("refuses a policy with no currency", () => {
    expect(() => createUnitPricing({ currency: "" })).toThrow(/currency/);
  });
});

describe("a promotion covers one unit's line", () => {
  const promotion = { unitPriceCents: 9_960, until: utc("2027-12-10") };

  it("charges promoted + (units - 1) x unit price while it lasts, each line listed", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const charge = pricing.cycle(cycle({ promotion }));
    expect(charge?.amountCents).toBe(9_960 + 11 * MONTH);
    expect(charge?.units).toBe(12);
    expect(charge?.lines).toEqual([
      { kind: "PROMOTED_UNIT", period: PERIOD, quantity: 1, unitPriceCents: 9_960, amountCents: 9_960 },
      { kind: "UNITS", period: PERIOD, quantity: 11, unitPriceCents: MONTH, amountCents: 11 * MONTH },
    ]);
    expect(() => checkBreakdown(charge as CycleCharge)).not.toThrow();
  });

  it("charges one unit at the promoted price alone", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const charge = pricing.cycle(cycle({ units: 1, promotion }));
    expect(charge?.amountCents).toBe(9_960);
    expect(charge?.lines).toHaveLength(1);
  });

  it("charges nothing for 0 units, promotion or not", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(pricing.cycle(cycle({ units: 0, promotion }))).toBeNull();
  });

  it("lasts with no end date", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(pricing.cycle(cycle({ promotion: { unitPriceCents: 9_960, until: null } }))?.amountCents).toBe(9_960 + 11 * MONTH);
  });

  it("is over for a period that starts at its end: every unit at the unit price", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(pricing.cycle(cycle({ promotion: { unitPriceCents: 9_960, until: PERIOD.start } }))?.amountCents).toBe(298_800);
  });

  it("refuses a promoted price that is not whole", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(() => pricing.cycle(cycle({ promotion: { unitPriceCents: 99.6, until: null } }))).toThrow(BillingUnitError);
  });
});

describe("the breakdown check reads the unit lines' own arithmetic", () => {
  it("refuses a UNITS line whose amount is not quantity x price", () => {
    const charge: CycleCharge = {
      amountCents: 298_801,
      currency: "BRL",
      lines: [{ kind: "UNITS", period: PERIOD, quantity: 12, unitPriceCents: MONTH, amountCents: 298_801 }],
    };
    expect(() => checkBreakdown(charge)).toThrow(BillingBreakdownError);
  });

  it("refuses a PROMOTED_UNIT line covering more than one unit", () => {
    const charge: CycleCharge = {
      amountCents: 19_920,
      currency: "BRL",
      lines: [{ kind: "PROMOTED_UNIT", period: PERIOD, quantity: 2, unitPriceCents: 9_960, amountCents: 19_920 }],
    };
    expect(() => checkBreakdown(charge)).toThrow(BillingBreakdownError);
  });

  it("refuses a PRORATED line whose amount is not the proration of its days", () => {
    const charge: CycleCharge = {
      amountCents: 76_952,
      currency: "BRL",
      lines: [
        {
          kind: "PRORATED",
          unitId: "u-2",
          period: { start: local("2027-05-20"), end: local("2028-01-10") },
          daysLeft: 235,
          yearPriceCents: YEAR,
          amountCents: 76_952,
        },
      ],
    };
    expect(() => checkBreakdown(charge)).toThrow(BillingBreakdownError);
  });

  it("refuses the units of one period listed twice", () => {
    const line = { kind: "UNITS" as const, period: PERIOD, quantity: 1, unitPriceCents: MONTH, amountCents: MONTH };
    expect(() => checkBreakdown({ amountCents: 2 * MONTH, currency: "BRL", lines: [line, line] })).toThrow(/repeats/);
  });
});

describe("units composed with usage past an allowance (createUsagePricing, extended)", () => {
  const ENDED: UsagePeriod = { start: utc("2026-11-10"), end: PERIOD.start };

  it("composes the unit lines and the overage into ONE charge that sums and keeps the count", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const usage = createUsagePricing({ currency: "BRL", meters: [{ meter: "m", allowance: 10, unitPriceCents: 50 }] });
    const base = pricing.base(cycle({ units: 3 }));
    const result = usage.compose({
      base,
      usagePeriod: ENDED,
      readings: [{ meter: "m", period: ENDED, used: 12, final: true, overage: "BILLED" }],
      alreadyBilled: [],
    });
    expect(result.ready).toBe(true);
    if (!result.ready) return;
    expect(result.charge?.amountCents).toBe(3 * MONTH + 100);
    expect(result.charge?.units).toBe(3);
    expect(result.charge?.lines.map((line) => line.kind)).toEqual(["UNITS", "OVERAGE"]);
  });

  it("answers no base for 0 units, so only the overage is billed", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(pricing.base(cycle({ units: 0 }))).toBeNull();
  });

  it("refuses a base whose unit lines do not sum to its amount", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const usage = createUsagePricing({ currency: "BRL", meters: [{ meter: "m", allowance: 10, unitPriceCents: 50 }] });
    const base = pricing.base(cycle({ units: 3 }));
    expect(() =>
      usage.compose({
        base: base && { ...base, amountCents: base.amountCents + 1 },
        usagePeriod: ENDED,
        readings: [{ meter: "m", period: ENDED, used: 0, final: true, overage: "BILLED" }],
        alreadyBilled: [],
      }),
    ).toThrow(BillingBreakdownError);
  });
});

describe("days left in a paid year, in the host's time zone", () => {
  it("counts the entry day and not the renewal day", () => {
    expect(prorationDaysLeft(local("2027-01-09"), local("2027-01-10"), TZ)).toBe(1);
  });

  it("is 0 on the renewal day itself", () => {
    expect(prorationDaysLeft(local("2027-01-10"), local("2027-01-10"), TZ)).toBe(0);
  });

  it("is 366 across a leap year's 29 February", () => {
    expect(prorationDaysLeft(local("2027-03-01"), local("2028-03-01"), TZ)).toBe(366);
  });

  it("reads the calendar day in the host's zone, not in UTC", () => {
    // 2027-01-09 22:00 in São Paulo is already 2027-01-10 in UTC.
    const lateEvening = new Date("2027-01-10T01:00:00.000Z");
    expect(prorationDaysLeft(lateEvening, local("2027-01-10"), TZ)).toBe(1);
    expect(prorationDaysLeft(lateEvening, local("2027-01-10"), "UTC")).toBe(0);
  });

  it("refuses an entry after the renewal", () => {
    expect(() => prorationDaysLeft(local("2027-01-11"), local("2027-01-10"), TZ)).toThrow(BillingUnitError);
  });

  it("refuses a time zone it cannot read", () => {
    expect(() => prorationDaysLeft(local("2027-01-09"), local("2027-01-10"), "Mars/Olympus")).toThrow(BillingUnitError);
  });
});

describe("the prorated amount of a paid year", () => {
  it("matches the contract figure: 119520 x 235 / 365 = 76951", () => {
    expect(prorateYear(YEAR, 235)).toBe(76_951);
  });

  it("is 0 for 0 days", () => {
    expect(prorateYear(YEAR, 0)).toBe(0);
  });

  it("charges the last day as one 365th, rounded", () => {
    expect(prorateYear(YEAR, 1)).toBe(327); // 327.45...
  });

  it("is the year price at 365 days", () => {
    expect(prorateYear(YEAR, 365)).toBe(YEAR);
  });

  it("is capped at the year price at 366 days (a leap year still divides by 365)", () => {
    expect(prorateYear(YEAR, 366)).toBe(YEAR);
  });

  it("rounds up from the half cent and down below it", () => {
    expect(prorateYear(100, 2)).toBe(1); // 0.547...
    expect(prorateYear(100, 1)).toBe(0); // 0.273...
    expect(prorateYear(73, 3)).toBe(1); // 0.6
    expect(prorateYear(365, 1)).toBe(1); // exact
  });

  it("multiplies in integers before the one division", () => {
    expect(prorateYear(99_999_999, 364)).toBe(99_726_026); // 99726026.4
  });

  it("refuses a price or a day count that is not whole, or a product past safe integers", () => {
    expect(() => prorateYear(1195.2, 10)).toThrow(BillingUnitError);
    expect(() => prorateYear(YEAR, 1.5)).toThrow(BillingUnitError);
    expect(() => prorateYear(Number.MAX_SAFE_INTEGER, 2)).toThrow(BillingUnitError);
  });
});

describe("a unit that joins a paid year mid-cycle", () => {
  const periodStart = local("2027-01-10");
  const renewal = local("2028-01-10");

  it("is charged its prorated share, once, with the unit count of that charge (1)", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const charge = pricing.prorate({
      subscriptionId: "sub-1",
      unitId: "u-2",
      yearPriceCents: YEAR,
      periodStart,
      entry: local("2027-05-20"),
      renewal,
      timeZone: TZ,
    });
    expect(charge?.amountCents).toBe(76_951);
    expect(charge?.units).toBe(1);
    expect(charge?.idempotencyKey).toBe(proratedChargeKey("sub-1", "u-2", periodStart));
    expect(charge?.lines).toEqual([
      {
        kind: "PRORATED",
        unitId: "u-2",
        period: { start: local("2027-05-20"), end: renewal },
        daysLeft: 235,
        yearPriceCents: YEAR,
        amountCents: 76_951,
      },
    ]);
    expect(() => checkBreakdown(charge as CycleCharge)).not.toThrow();
  });

  it("is charged nothing when it joins on the renewal day: the cycle charge counts it", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const charge = pricing.prorate({
      subscriptionId: "sub-1",
      unitId: "u-2",
      yearPriceCents: YEAR,
      periodStart,
      entry: renewal,
      renewal,
      timeZone: TZ,
    });
    expect(charge).toBeNull();
  });

  it("refuses an entry before the period it enters", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(() =>
      pricing.prorate({
        subscriptionId: "sub-1",
        unitId: "u-2",
        yearPriceCents: YEAR,
        periodStart,
        entry: local("2027-01-09"),
        renewal,
        timeZone: TZ,
      }),
    ).toThrow(BillingUnitError);
  });
});

describe("the unit count kept on each charge", () => {
  it("never changes a past charge when a unit joins or leaves later", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const past = pricing.cycle(cycle({ units: 12 }));
    const joined = pricing.cycle(cycle({ units: 13, period: { start: PERIOD.end, end: utc("2027-02-10") } }));
    const left = pricing.cycle(cycle({ units: 11, period: { start: utc("2027-02-10"), end: utc("2027-03-10") } }));
    expect(past?.units).toBe(12);
    expect(past?.amountCents).toBe(12 * MONTH);
    expect(joined?.units).toBe(13);
    expect(left?.units).toBe(11);
    expect(Object.isFrozen(past)).toBe(true);
    expect(Object.isFrozen(past?.lines)).toBe(true);
  });

  it("charges a unit that left nothing back: the next cycle simply counts one fewer", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const left = pricing.cycle(cycle({ units: 11 }));
    expect(left?.lines.every((line) => line.amountCents > 0)).toBe(true);
    expect(left?.amountCents).toBe(11 * MONTH);
  });
});

describe("idempotency keys", () => {
  it("puts the cycle key on the cycle charge", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    expect(pricing.cycle(cycle())?.idempotencyKey).toBe(cycleChargeKey("sub-1", PERIOD.start));
  });

  it("never gives a cycle and a prorated charge the same key", () => {
    expect(cycleChargeKey("sub-1", PERIOD.start)).not.toBe(proratedChargeKey("sub-1", "u-1", PERIOD.start));
  });

  it("gives each unit and each period its own prorated key", () => {
    const keys = new Set([
      proratedChargeKey("sub-1", "u-1", PERIOD.start),
      proratedChargeKey("sub-1", "u-2", PERIOD.start),
      proratedChargeKey("sub-1", "u-1", PERIOD.end),
      proratedChargeKey("sub-2", "u-1", PERIOD.start),
    ]);
    expect(keys.size).toBe(4);
  });

  it("is the same key for the same charge, so a second attempt is the same charge", () => {
    expect(cycleChargeKey("sub-1", PERIOD.start)).toBe(cycleChargeKey("sub-1", new Date(PERIOD.start.getTime())));
  });

  it("does not collide when an id holds the separator", () => {
    expect(proratedChargeKey("a:b", "c", PERIOD.start)).not.toBe(proratedChargeKey("a", "b:c", PERIOD.start));
  });
});

describe("a change at the next charge", () => {
  const terms: SubscriptionTerms = {
    plan: "max",
    interval: "MONTH",
    nextChargeAt: utc("2027-01-10"),
    scheduled: null,
  };
  const prices = {
    units: 12,
    priceOf: (_plan: string, interval: "MONTH" | "YEAR") => ({
      unitPriceCents: interval === "YEAR" ? YEAR : MONTH,
      promotion: null,
    }),
  };

  it("answers the current terms when nothing is scheduled", () => {
    expect(nextCharge(terms, prices)).toEqual({
      kind: "CHARGE",
      at: utc("2027-01-10"),
      plan: "max",
      interval: "MONTH",
      units: 12,
      amountCents: 12 * MONTH,
    });
  });

  it("schedules a change of interval for the next charge, moving no money now", () => {
    const changed = scheduleChange(terms, { kind: "PLAN", plan: "max", interval: "YEAR" });
    expect(changed.scheduled).toEqual({
      target: { kind: "PLAN", plan: "max", interval: "YEAR" },
      effectiveAt: utc("2027-01-10"),
    });
    expect(changed.plan).toBe("max");
    expect(changed.interval).toBe("MONTH");
    expect(changed.nextChargeAt).toEqual(terms.nextChargeAt);
    expect(nextCharge(changed, prices)).toMatchObject({ kind: "CHARGE", interval: "YEAR", amountCents: 12 * YEAR });
  });

  it("answers no next charge for a change to free", () => {
    const changed = scheduleChange(terms, { kind: "FREE" });
    expect(nextCharge(changed, prices)).toEqual({ kind: "NONE", reason: "FREE" });
  });

  it("answers no next charge for 0 units", () => {
    expect(nextCharge(terms, { ...prices, units: 0 })).toEqual({ kind: "NONE", reason: "NO_UNITS" });
  });

  it("keeps one change at most: a second replaces the first", () => {
    const first = scheduleChange(terms, { kind: "FREE" });
    const second = scheduleChange(first, { kind: "PLAN", plan: "max", interval: "YEAR" });
    expect(second.scheduled?.target).toEqual({ kind: "PLAN", plan: "max", interval: "YEAR" });
  });

  it("clears the schedule when the change asked is the current terms", () => {
    const first = scheduleChange(terms, { kind: "FREE" });
    expect(scheduleChange(first, { kind: "PLAN", plan: "max", interval: "MONTH" }).scheduled).toBeNull();
  });

  it("undoes the change until the charge is made", () => {
    const changed = scheduleChange(terms, { kind: "FREE" });
    const undone = undoChange(changed, { chargeMade: false });
    expect(undone.scheduled).toBeNull();
    expect(nextCharge(undone, prices)).toMatchObject({ kind: "CHARGE", amountCents: 12 * MONTH });
  });

  it("refuses the undo once the charge is made", () => {
    const changed = scheduleChange(terms, { kind: "FREE" });
    expect(() => undoChange(changed, { chargeMade: true })).toThrow(BillingScheduleError);
  });

  it("refuses a change on terms with no next charge date it can land on", () => {
    expect(() => scheduleChange({ ...terms, nextChargeAt: new Date(Number.NaN) }, { kind: "FREE" })).toThrow(
      BillingScheduleError,
    );
  });

  it("never mutates the terms it was given", () => {
    scheduleChange(terms, { kind: "FREE" });
    expect(terms.scheduled).toBeNull();
  });
});

describe("the root check, given by the host", () => {
  it("lets a root subscribe and switch", async () => {
    const guard = createRootGuard({ isRoot: () => true });
    await expect(guard.assertCanSubscribe("t-root")).resolves.toBeUndefined();
    await expect(guard.assertCanSwitch("t-root")).resolves.toBeUndefined();
  });

  it("refuses subscribing and switching on a tenant that is not a root", async () => {
    const guard = createRootGuard({ isRoot: async () => false });
    await expect(guard.assertCanSubscribe("t-unit")).rejects.toBeInstanceOf(BillingNotRootError);
    await expect(guard.assertCanSwitch("t-unit")).rejects.toMatchObject({ tenantId: "t-unit", act: "switch" });
  });

  it("surfaces a check that throws, never reading it as a root", async () => {
    const lost = new Error("directory unreachable");
    const guard = createRootGuard({
      isRoot: () => {
        throw lost;
      },
    });
    await expect(guard.assertCanSubscribe("t-1")).rejects.toBe(lost);
    await expect(guard.assertCanSwitch("t-1")).rejects.toBe(lost);
  });

  it("reads only a plain true as a root", async () => {
    const guard = createRootGuard({ isRoot: () => "yes" as unknown as boolean });
    await expect(guard.assertCanSubscribe("t-1")).rejects.toBeInstanceOf(BillingNotRootError);
  });

  it("refuses a host with no check at construction", () => {
    expect(() => createRootGuard({} as never)).toThrow(/isRoot/);
  });
});

describe("a total of 0 is no charge, on every path (FUT-8321 round 1)", () => {
  const ENDED: UsagePeriod = { start: utc("2026-11-10"), end: PERIOD.start };
  const TERMS: SubscriptionTerms = {
    plan: "max",
    interval: "MONTH",
    nextChargeAt: PERIOD.start,
    scheduled: null,
  };

  /** The three answers for one input: the cycle, the next charge and the compose with no usage. */
  function answers(input: UnitCycleInput) {
    const units = () => createUnitPricing({ currency: "BRL" });
    const composed = createUsagePricing({
      currency: "BRL",
      meters: [{ meter: "m", allowance: 10, unitPriceCents: 50 }],
    }).compose({
      base: units().base(input),
      usagePeriod: ENDED,
      readings: [
        { meter: "m", period: ENDED, used: 0, final: true, overage: "BILLED" },
      ],
      alreadyBilled: [],
    });
    const next = nextCharge(TERMS, {
      units: input.units,
      priceOf: () => ({
        unitPriceCents: input.unitPriceCents,
        promotion: input.promotion,
      }),
    });
    return {
      cycle: units().cycle(input),
      base: units().base(input),
      composed,
      next,
    };
  }

  it("charges nothing for one unit under a 100% promotion, on all three paths", () => {
    const all = answers(
      cycle({ units: 1, promotion: { unitPriceCents: 0, until: null } }),
    );
    expect(all.cycle).toBeNull();
    expect(all.base).toBeNull();
    expect(all.composed).toEqual({ ready: true, charge: null });
    expect(all.next).toEqual({ kind: "NONE", reason: "NOTHING_DUE" });
  });

  it("charges nothing for units at a unit price of 0, on all three paths", () => {
    const all = answers(cycle({ units: 2, unitPriceCents: 0 }));
    expect(all.cycle).toBeNull();
    expect(all.base).toBeNull();
    expect(all.composed).toEqual({ ready: true, charge: null });
    expect(all.next).toEqual({ kind: "NONE", reason: "NOTHING_DUE" });
  });

  it("charges nothing when a fixed amount off reaches the unit price (the host floors it at 0)", () => {
    const promoted = Math.max(0, MONTH - 30_000);
    const all = answers(
      cycle({ units: 1, promotion: { unitPriceCents: promoted, until: null } }),
    );
    expect(all.cycle).toBeNull();
    expect(all.next).toEqual({ kind: "NONE", reason: "NOTHING_DUE" });
  });

  it("charges the other units in full when the promoted unit comes to 0, the 0 line still listed", () => {
    const all = answers(
      cycle({ units: 3, promotion: { unitPriceCents: 0, until: null } }),
    );
    expect(all.cycle?.amountCents).toBe(2 * MONTH);
    expect(all.cycle?.units).toBe(3);
    expect(
      all.cycle?.lines.map((line) => [line.kind, line.amountCents]),
    ).toEqual([
      ["PROMOTED_UNIT", 0],
      ["UNITS", 2 * MONTH],
    ]);
    expect(all.next).toMatchObject({
      kind: "CHARGE",
      units: 3,
      amountCents: 2 * MONTH,
    });
    expect(all.composed.ready && all.composed.charge?.amountCents).toBe(
      2 * MONTH,
    );
  });

  it("still bills the overage alone when the units come to 0", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const usage = createUsagePricing({
      currency: "BRL",
      meters: [{ meter: "m", allowance: 10, unitPriceCents: 50 }],
    });
    const result = usage.compose({
      base: pricing.base(
        cycle({ units: 1, promotion: { unitPriceCents: 0, until: null } }),
      ),
      usagePeriod: ENDED,
      readings: [
        { meter: "m", period: ENDED, used: 12, final: true, overage: "BILLED" },
      ],
      alreadyBilled: [],
    });
    expect(result.ready && result.charge?.amountCents).toBe(100);
  });

  it("prorates nothing for a year price of 0", () => {
    const pricing = createUnitPricing({ currency: "BRL" });
    const charge = pricing.prorate({
      subscriptionId: "sub-1",
      unitId: "u-1",
      yearPriceCents: 0,
      periodStart: local("2027-01-10"),
      entry: local("2027-05-10"),
      renewal: local("2028-01-10"),
      timeZone: TZ,
    });
    expect(charge).toBeNull();
  });
});
