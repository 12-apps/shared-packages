import { describe, expect, it } from "vitest";

import tables20261211 from "../../../tables/ibs-cbs-2026-12-11.json";
import tables20261226 from "../../../tables/ibs-cbs-2026-12-26.json";
import { computeTax } from "../compute";
import type { RateTables, SellerProfile, TaxInput } from "../types";
import { assertRateTables } from "../validate";
import { CLASSES, NO_EXCLUSIONS, RESTAURANT_SELLER, SAO_PAULO, marketInput, restaurantInput } from "./fixtures/baskets";

/**
 * The table `ibs-cbs/2026-12-26`: the reform's start moved to 1 March 2027
 * (FUT-9040). Comunicado Conjunto CGIBS/RFB of 23 Dec 2026: CBS and IBS are due
 * from 1 Mar 2027; until 28 Feb 2027 they stay a test with nothing due, the
 * documents show the real 2027 rates, and pure Simples Nacional optants need not
 * show them. NT 2025.002 v1.62 (23 Dec 2026): until 28 Feb 2027 IBS and CBS
 * "não devem compor o valor a pagar, nem ser cobrados ou repassados ao
 * adquirente", so the tax is not inside the price.
 *
 * So January and February 2027 get a period of their own: the 2027 rates,
 * informative, not inside the price, not applied to Simples optants. Every
 * other day prices exactly as on `ibs-cbs/2026-12-11`.
 */

const NEW = tables20261226 as RateTables;
const OLD = tables20261211 as RateTables;

function periodAt(table: RateTables, date: string) {
  const period = table.periods.find((p) => p.from <= date && (p.to === null || date <= p.to));
  if (!period) throw new Error(`no period at ${date}`);
  return period;
}

/** The object without the named keys. */
function omit<T extends object>(value: T, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

function on(table: RateTables, input: TaxInput): TaxInput {
  return { ...input, tables: table };
}

/** The result without its version stamp, to compare two tables' figures. */
function figures(input: TaxInput): Record<string, unknown> {
  return omit(computeTax(input), ["tablesVersion"]);
}

const SIMPLES_SELLER: SellerProfile = { ...RESTAURANT_SELLER, regime: "SIMPLES", restaurantRegime: false };
/** A Simples optant on the regular IBS/CBS regime (the "Simples híbrido"). */
const HYBRID_SELLER: SellerProfile = { ...RESTAURANT_SELLER, regime: "SIMPLES_IBS_CBS_REGULAR", restaurantRegime: false };

function line(supplyDate: string, seller: SellerProfile = { ...RESTAURANT_SELLER, restaurantRegime: false }): TaxInput {
  return {
    lines: [{ id: "notebook", valueCents: 4590, quantity: 1, foodAndDrink: false, taxClass: CLASSES.household }],
    seller,
    destinationIbge: SAO_PAULO,
    exclusions: NO_EXCLUSIONS,
    tables: NEW,
    supplyDate,
  };
}

describe("ibs-cbs/2026-12-26: the table against the joint notice of 23 Dec 2026", () => {
  it("is a valid table with a new version; nothing outside the periods differs from ibs-cbs/2026-12-11", () => {
    expect(() => assertRateTables(tables20261226)).not.toThrow();
    expect(NEW.version).toBe("ibs-cbs/2026-12-26");
    expect(OLD.version).toBe("ibs-cbs/2026-12-11");
    expect(omit(NEW, ["version", "periods"])).toEqual(omit(OLD, ["version", "periods"]));
  });

  it("January and February 2027: the 2027 rates, informative, not inside the price, not for Simples optants", () => {
    const period = periodAt(NEW, "2027-01-01");
    expect(period).toMatchObject({
      from: "2027-01-01",
      to: "2027-02-28",
      status: "LAW",
      informative: true,
      taxInsidePrice: false,
      appliesToSimplesNacional: false,
      appliesToSimplesIbsCbsRegular: true,
      cbsBp: 1040,
      ibsUf: { referenceBp: 5, byUf: {} },
      ibsMun: { referenceBp: 5, byMunicipality: {} },
    });
    expect(periodAt(NEW, "2027-02-28")).toBe(period);
    expect(period.source).toContain("Comunicado Conjunto CGIBS/RFB of 23 Dec 2026");
    expect(period.source).toContain("NT 2025.002 v1.62");
  });

  it("the rates of January and February are the old table's 2027 rates; only the three flags differ", () => {
    const flags = ["informative", "taxInsidePrice", "appliesToSimplesNacional", "appliesToSimplesIbsCbsRegular", "from", "to", "source"] as const;
    expect(omit(periodAt(NEW, "2027-01-15"), flags)).toEqual(omit(periodAt(OLD, "2027-01-15"), flags));
  });

  it("from 1 March 2027 every period equals the old table's, apart from the 2027 period's start and source", () => {
    const march = periodAt(NEW, "2027-03-01");
    expect(march).toMatchObject({ from: "2027-03-01", to: "2027-12-31", informative: false, taxInsidePrice: true, appliesToSimplesNacional: true });
    expect(omit(march, ["from", "source"])).toEqual(omit(periodAt(OLD, "2027-03-01"), ["from", "source"]));
    expect(march.source.startsWith(periodAt(OLD, "2027-03-01").source)).toBe(true);
    expect(march.source).toContain("due from 1 Mar 2027");
    expect(NEW.periods.filter((p) => p.from >= "2028-01-01")).toEqual(OLD.periods.filter((p) => p.from >= "2028-01-01"));
  });

  it("the periods run with no gap from 2026 on: each starts the day after the previous ends", () => {
    const sorted = [...NEW.periods].sort((a, b) => a.from.localeCompare(b.from));
    for (let i = 1; i < sorted.length; i += 1) {
      const end = new Date(`${sorted[i - 1]!.to}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      expect(sorted[i]!.from).toBe(end.toISOString().slice(0, 10));
    }
  });
});

describe("computeTax on ibs-cbs/2026-12-26", () => {
  it("2027-01-15, regular seller: CBS 10.4% + IBS 0.05% + 0.05% on the whole price, informative, no net value", () => {
    const result = computeTax(line("2027-01-15"));
    // 4590 × 10.4% = 477.36 → 477; 4590 × 0.05% = 2.295 → 2. The base is the price itself.
    expect(result.lines).toEqual([expect.objectContaining({ taxBaseCents: 4590, cbsCents: 477, ibsUfCents: 2, ibsMunCents: 2, netValueCents: null, cbsRateBp: 1040 })]);
    expect(result).toMatchObject({ informative: true, taxInsidePrice: false, provisional: false, netValueCents: null, tablesVersion: "ibs-cbs/2026-12-26" });
  });

  it("the boundary: 2027-02-28 is informative outside the price, 2027-03-01 is due inside the price", () => {
    expect(computeTax(line("2027-02-28"))).toMatchObject({ informative: true, taxInsidePrice: false, netValueCents: null });
    expect(computeTax(line("2027-03-01"))).toMatchObject({ informative: false, taxInsidePrice: true, netValueCents: 4154 });
  });

  it("a Simples Nacional optant in January and February: no rates, as in 2026; from 1 March: the rates", () => {
    const january = computeTax(line("2027-01-15", SIMPLES_SELLER));
    expect(january).toMatchObject({ totalTaxCents: 0, taxInsidePrice: false });
    expect(january.lines[0]).toMatchObject({ cbsCents: 0, ibsUfCents: 0, ibsMunCents: 0 });
    expect(computeTax(line("2027-03-01", SIMPLES_SELLER)).totalTaxCents).toBeGreaterThan(0);
  });

  it("a Simples optant on the regular IBS/CBS regime in January and February: the rates, informative, as a regular seller (R1-A1)", () => {
    const hybrid = computeTax(line("2027-01-15", HYBRID_SELLER));
    expect(hybrid.lines).toEqual([expect.objectContaining({ taxBaseCents: 4590, cbsCents: 477, ibsUfCents: 2, ibsMunCents: 2, netValueCents: null })]);
    expect(hybrid).toMatchObject({ informative: true, taxInsidePrice: false });
    expect(omit(hybrid, ["tablesVersion", "regime"])).toEqual(omit(computeTax(line("2027-01-15")), ["tablesVersion", "regime"]));
    expect(hybrid.regime).toBe("SIMPLES_IBS_CBS_REGULAR");
  });

  it("guard: the hybrid optant prices as on ibs-cbs/2026-12-11 in 2026 (no rates) and from 1 March 2027", () => {
    expect(computeTax(line("2026-12-31", HYBRID_SELLER)).totalTaxCents).toBe(0);
    for (const date of ["2026-12-31", "2027-03-01", "2027-06-15"]) {
      expect(figures(line(date, HYBRID_SELLER))).toEqual(figures(on(OLD, line(date, HYBRID_SELLER))));
    }
  });

  it("the hybrid flag is optional; a non-boolean one is refused", () => {
    const withFlag = (value: unknown) => ({ ...NEW, periods: NEW.periods.map((p, i) => (i === 0 ? { ...p, appliesToSimplesIbsCbsRegular: value } : p)) });
    expect(() => assertRateTables(OLD)).not.toThrow();
    expect(() => assertRateTables(withFlag("yes"))).toThrow(/appliesToSimplesIbsCbsRegular/);
    expect(() => assertRateTables(withFlag(false))).not.toThrow();
  });

  it("guard: every basket prices the same on both tables in 2026 and from 1 March 2027, apart from the version", () => {
    for (const date of ["2026-01-01", "2026-12-31", "2027-03-01", "2027-06-15", "2028-06-15", "2029-03-01", "2033-01-01"]) {
      for (const input of [restaurantInput(date), marketInput(date)]) {
        expect(figures(on(NEW, input))).toEqual(figures(on(OLD, input)));
      }
    }
  });

  it("January 2027 on the old table took the tax out of the price; on the new one the price is the base", () => {
    expect(computeTax(on(OLD, line("2027-01-15")))).toMatchObject({ informative: false, taxInsidePrice: true, netValueCents: 4154 });
    expect(computeTax(line("2027-01-15")).lines[0]!.taxBaseCents).toBe(4590);
  });
});
