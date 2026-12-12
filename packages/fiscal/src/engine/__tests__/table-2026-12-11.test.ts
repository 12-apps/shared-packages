import { describe, expect, it } from "vitest";

import tables20261211 from "../../../tables/ibs-cbs-2026-12-11.json";
import { computeTax } from "../compute";
import type { RateTables, TaxInput } from "../types";
import { CLASSES, NO_EXCLUSIONS, RESTAURANT_SELLER, SAO_PAULO, TABLES, marketInput, restaurantInput } from "./fixtures/baskets";

/**
 * The table `ibs-cbs/2026-12-11`: the CBS from the Senate's 2027 reference
 * rate. Every other test stays on `ibs-cbs/2026-11-13` (`fixtures/baskets.ts`),
 * because results already stamped with that version must reproduce from it.
 *
 * Resolução do Senado Federal nº 61, de 10/12/2026 (DOU 11/12/2026, nº 233,
 * Seção 1, p. 4), art. 1º: "A alíquota de referência da Contribuição Social
 * sobre Bens e Serviços (CBS) é de 10,5% (dez inteiros e cinco décimos por
 * cento) para o exercício de 2027." The CBS gives up 0.1 point in 2027 and
 * 2028 for the IBS test rate, so the 2027 rate is 10.4%.
 *
 * The official calculator still answers the TCU's 11.3% for 2027
 * (`aliquota-uniao`, checked 2026-12-11), so the table is checked against the
 * resolution's own figure, not a calculator recording.
 *
 * Goldens: the engine's figures cross-computed by an independent exact
 * reference (fractions, half-even, the largest base whose rounded taxes fit
 * inside the price), the same method as `golden.test.ts`.
 */

const NEW = tables20261211 as RateTables;
const OLD = TABLES;

/** RSF 61/2026 art. 1º: 10,5% for 2027. */
const RSF_61_2026_CBS_REFERENCE_BP = 1050;
/** The 0.1 point the CBS gives up in 2027 and 2028 for the IBS test rate. */
const CBS_TEST_RATE_OFFSET_BP = 10;

type Row = readonly [string, number, number, number, number, number | null];

function rows(input: TaxInput): Row[] {
  return computeTax(input).lines.map((l) => [l.lineId, l.taxBaseCents, l.cbsCents, l.ibsUfCents, l.ibsMunCents, l.netValueCents]);
}

function onNew(input: TaxInput): TaxInput {
  return { ...input, tables: NEW };
}

/** The object without the named keys. */
function omit<T extends object>(value: T, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

function periodAt(table: RateTables, date: string) {
  const period = table.periods.find((p) => p.from <= date && (p.to === null || date <= p.to));
  if (!period) throw new Error(`no period at ${date}`);
  return period;
}

describe("ibs-cbs/2026-12-11: the table against Resolução do Senado Federal nº 61/2026", () => {
  it("is a new version; nothing outside the periods differs from ibs-cbs/2026-11-13", () => {
    expect(NEW.version).toBe("ibs-cbs/2026-12-11");
    expect(OLD.version).toBe("ibs-cbs/2026-11-13");
    expect(omit(NEW, ["version", "periods"])).toEqual(omit(OLD, ["version", "periods"]));
  });

  it("2027: CBS = the resolution's 10.5% reference less 0.1 point = 1040 bp, status LAW, sourced to the act", () => {
    const period = periodAt(NEW, "2027-06-01");
    expect(period).toMatchObject({ from: "2027-01-01", to: "2027-12-31", status: "LAW" });
    expect(period.cbsBp).toBe(RSF_61_2026_CBS_REFERENCE_BP - CBS_TEST_RATE_OFFSET_BP);
    expect(period.cbsBp).toBe(1040);
    expect(period.source).toContain("Resolução do Senado Federal nº 61/2026");
    expect(period.source).toContain("10.5%");
  });

  it("2028: the act fixes 2027 only, so 1040 bp is carried as an ESTIMATE until the Senate fixes 2028", () => {
    const period = periodAt(NEW, "2028-06-01");
    expect(period).toMatchObject({ from: "2028-01-01", to: "2028-12-31", status: "ESTIMATE", cbsBp: 1040 });
    expect(period.source).toContain("year by year");
  });

  it("2029 onward: CBS at the 2027 reference rate, 1050 bp, every period an ESTIMATE that says it is a placeholder", () => {
    const later = NEW.periods.filter((p) => p.from >= "2029-01-01");
    expect(later.map((p) => p.from)).toEqual(["2029-01-01", "2030-01-01", "2031-01-01", "2032-01-01", "2033-01-01"]);
    for (const period of later) {
      expect(period.cbsBp).toBe(RSF_61_2026_CBS_REFERENCE_BP);
      expect(period.status).toBe("ESTIMATE");
      expect(period.source).toContain("placeholder");
      expect(period.source).not.toContain("8.8%,");
    }
  });

  it("no source carries the old CBS figure as its own: every 2027+ source is rewritten for 10.5%", () => {
    for (const period of NEW.periods.filter((p) => p.from >= "2027-01-01")) {
      expect(period.source).toContain("10.5%");
      const oldSource = periodAt(OLD, period.from).source;
      expect(period.source).not.toBe(oldSource);
    }
  });

  it("only the CBS, status and source change from 2027: every IBS figure and flag equals the old table's on the same day", () => {
    for (const period of NEW.periods.filter((p) => p.from >= "2027-01-01")) {
      const changed = ["cbsBp", "status", "source", "from", "to"] as const;
      expect(omit(period, changed)).toEqual(omit(periodAt(OLD, period.from), changed));
    }
    expect(NEW.periods.at(-1)?.to).toBeNull();
  });
});

describe("guard: 2026 is byte-identical on both tables (December 2026 is still being sold)", () => {
  it("the 2026 period is the same object", () => {
    expect(periodAt(NEW, "2026-06-01")).toEqual(periodAt(OLD, "2026-06-01"));
  });

  const dates = ["2026-01-01", "2026-11-20", "2026-12-31"] as const;
  const withExclusions = {
    exclusions: {
      serviceCharge: { id: "gorjeta", amountCents: 733, passedToStaff: true, taxClass: CLASSES.household },
      retainedIntermediation: { id: "platform", amountCents: 500 },
    },
  } satisfies Partial<TaxInput>;

  for (const date of dates) {
    it(`${date}: both baskets, with and without exclusions, price the same apart from tablesVersion`, () => {
      const inputs = [restaurantInput(date), marketInput(date), restaurantInput(date, withExclusions)];
      for (const input of inputs) {
        const { tablesVersion: oldVersion, ...onOld } = computeTax(input);
        const { tablesVersion: newVersion, ...onNewTable } = computeTax(onNew(input));
        expect(onNewTable).toEqual(onOld);
        expect([oldVersion, newVersion]).toEqual(["ibs-cbs/2026-11-13", "ibs-cbs/2026-12-11"]);
      }
    });
  }
});

describe("acceptance: one regular-regime line on the new table", () => {
  const line = (supplyDate: string): TaxInput => ({
    lines: [{ id: "notebook", valueCents: 4590, quantity: 1, foodAndDrink: false, taxClass: CLASSES.household }],
    seller: { ...RESTAURANT_SELLER, restaurantRegime: false },
    destinationIbge: SAO_PAULO,
    exclusions: NO_EXCLUSIONS,
    tables: NEW,
    supplyDate,
  });

  it("2027-06-01: CBS at 1040 bp, not provisional (a LAW period), stamped ibs-cbs/2026-12-11", () => {
    const result = computeTax(line("2027-06-01"));
    expect(result.lines[0]).toMatchObject({ cbsRateBp: 1040, ibsUfRateBp: 5, ibsMunRateBp: 5 });
    expect(result).toMatchObject({ provisional: false, taxInsidePrice: true, tablesVersion: "ibs-cbs/2026-12-11" });
  });

  it("the year boundary: 2027-12-31 is LAW, 2028-01-01 is provisional at the same rate", () => {
    expect(computeTax(line("2027-12-31"))).toMatchObject({ provisional: false, lines: [{ cbsRateBp: 1040 }] });
    expect(computeTax(line("2028-01-01"))).toMatchObject({ provisional: true, lines: [{ cbsRateBp: 1040 }] });
  });

  it("2029-06-01: CBS at the reference rate in force, 1050 bp, provisional", () => {
    expect(computeTax(line("2029-06-01"))).toMatchObject({ provisional: true, lines: [{ cbsRateBp: 1050 }] });
  });
});

describe("golden on ibs-cbs/2026-12-11: restaurant basket (restaurant regime, São Paulo, R$ 66,40)", () => {
  it("2027 (LAW) — burger 39,90 → vBC 37,54 + CBS 2,34 + 0,01 + 0,01; juice's taxes skip a cent; total 440 + 1 + 1 = 442", () => {
    const input = onNew(restaurantInput("2027-06-15"));
    expect(rows(input)).toEqual([
      ["burger", 3754, 234, 1, 1, 3754], // 3990 / (1 + 6.36%) = 3751.4 → 3754 fits: 3754 × 6.24% = 234.25 → 234
      ["juice", 1129, 70, 0, 0, 1130], // 1130 would give 1130 + 71 = 1201 > 1200; 1129 + 70 = 1199, so vProdLiq = 1200 − 70
      ["chips", 589, 61, 0, 0, 589], // 650 / 1.105 = 588.2; 589 × 10.4% = 61.26
      ["delivery", 725, 75, 0, 0, 725], // 800 / 1.105 = 723.9; 725 × 10.4% = 75.4
    ]);
    expect(computeTax(input)).toMatchObject({
      cbsCents: 440,
      ibsUfCents: 1,
      ibsMunCents: 1,
      totalTaxCents: 442,
      netValueCents: 6198,
      taxInsidePrice: true,
      informative: false,
      provisional: false,
      tablesVersion: "ibs-cbs/2026-12-11",
    });
  });

  it("2028 (ESTIMATE) — the same figures as 2027, stamped provisional", () => {
    const input = onNew(restaurantInput("2028-06-15"));
    expect(rows(input)).toEqual(rows(onNew(restaurantInput("2027-06-15"))));
    expect(computeTax(input)).toMatchObject({ totalTaxCents: 442, provisional: true });
  });

  it("2029 (ESTIMATE) — burger 39,90 → vBC 37,17 + 2,34 + 0,22 + 0,17; total 440 + 42 + 31 = 513", () => {
    expect(rows(onNew(restaurantInput("2029-03-01")))).toEqual([
      ["burger", 3717, 234, 22, 17, 3717],
      ["juice", 1118, 70, 7, 5, 1118],
      ["chips", 579, 61, 6, 4, 579],
      ["delivery", 713, 75, 7, 5, 713],
    ]);
    expect(computeTax(onNew(restaurantInput("2029-03-01")))).toMatchObject({ cbsCents: 440, ibsUfCents: 42, ibsMunCents: 31, totalTaxCents: 513 });
  });

  it("2033 (ESTIMATE) — burger 39,90 → vBC 34,12 + 2,15 + 2,05 + 1,58; total 399 + 380 + 292 = 1071", () => {
    expect(rows(onNew(restaurantInput("2033-01-01")))).toEqual([
      ["burger", 3412, 215, 205, 158, 3412],
      ["juice", 1026, 65, 62, 47, 1026],
      ["chips", 507, 53, 51, 39, 507],
      ["delivery", 624, 66, 62, 48, 624],
    ]);
    expect(computeTax(onNew(restaurantInput("2033-01-01")))).toMatchObject({ cbsCents: 399, ibsUfCents: 380, ibsMunCents: 292, totalTaxCents: 1071 });
  });
});

describe("golden on ibs-cbs/2026-12-11: market basket (no restaurant regime, Rio, R$ 106,07)", () => {
  it("2027 (LAW) — notebook 45,90 → vBC 41,54 + 4,32 + 0,02 + 0,02; detergent's taxes skip a cent; total 635 + 3 + 3 = 641", () => {
    const input = onNew(marketInput("2027-06-15"));
    expect(rows(input)).toEqual([
      ["rice-5kg", 2790, 0, 0, 0, 2790], // a 100% reduction: nothing inside the price
      ["honey", 1776, 74, 0, 0, 1776], // 1850 / (1 + 4.16%) = 1776.1
      ["detergent", 1245, 129, 1, 1, 1246], // 1246 would give 1246 + 132 = 1378 > 1377; 1245 + 131 = 1376
      ["notebook", 4154, 432, 2, 2, 4154], // 4590 / 1.105 = 4153.8; 4154 × 10.4% = 432.0
    ]);
    expect(computeTax(input)).toMatchObject({ cbsCents: 635, ibsUfCents: 3, ibsMunCents: 3, totalTaxCents: 641, netValueCents: 9966, provisional: false });
  });

  it("2029 (ESTIMATE) — total 632 + 60 + 45 = 737", () => {
    expect(rows(onNew(marketInput("2029-03-01")))).toEqual([
      ["rice-5kg", 2790, 0, 0, 0, 2790],
      ["honey", 1764, 74, 7, 5, 1764],
      ["detergent", 1227, 129, 12, 9, 1227],
      ["notebook", 4089, 429, 41, 31, 4089],
    ]);
    expect(computeTax(onNew(marketInput("2029-03-01"))).totalTaxCents).toBe(737);
  });

  it("2033 (ESTIMATE) — honey's taxes skip a cent; total 559 + 531 + 410 = 1500", () => {
    expect(rows(onNew(marketInput("2033-01-01")))).toEqual([
      ["rice-5kg", 2790, 0, 0, 0, 2790],
      ["honey", 1662, 70, 66, 51, 1663],
      ["detergent", 1074, 113, 107, 83, 1074],
      ["notebook", 3580, 376, 358, 276, 3580],
    ]);
    expect(computeTax(onNew(marketInput("2033-01-01"))).totalTaxCents).toBe(1500);
  });
});
