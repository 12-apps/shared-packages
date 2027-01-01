import { describe, expect, it } from "vitest";

import tables from "../../../tables/ibs-cbs-2026-12-26.json";
import { computeTax } from "../../engine/compute";
import type { RateTables, TaxInput, TaxRegime } from "../../engine/types";
import { CLASSES, GOLDEN_DATES, RESTAURANT_SELLER, SAO_PAULO, TABLES } from "../../engine/__tests__/fixtures/baskets";
import { documentLines, type LineDetails } from "../lines";
import { SALE } from "./fixtures";

/**
 * The ticket's acceptance on the service charge, through the engine and onto
 * the document: at most 15% of the food and drink and passed to the staff, it
 * is segregated as its own item, class 410019, with no tax; over 15% nothing
 * is excluded and the whole charge is a taxed item under the host's class.
 */

const BASE = SALE.lines[0]!;
const ENGINE_FIELDS = new Set(["id", "quantity", "valueCents", "ibsCbs"]);
const detail = (code: string): LineDetails =>
  ({ ...Object.fromEntries(Object.entries(BASE).filter(([key]) => !ENGINE_FIELDS.has(key))), code }) as LineDetails;
const DETAILS = { burger: detail("BURGER"), juice: detail("JUICE"), service: detail("SERVICE") };

function sale(serviceChargeCents: number): TaxInput {
  return {
    lines: [
      { id: "burger", valueCents: 6000, quantity: 1, foodAndDrink: true, taxClass: CLASSES.preparedFood },
      { id: "juice", valueCents: 4000, quantity: 2, foodAndDrink: true, taxClass: CLASSES.preparedFood },
    ],
    seller: RESTAURANT_SELLER,
    destinationIbge: SAO_PAULO,
    exclusions: {
      serviceCharge:
        serviceChargeCents === 0
          ? null
          : { id: "service", amountCents: serviceChargeCents, passedToStaff: true, taxClass: CLASSES.household },
      retainedIntermediation: null,
    },
    tables: TABLES,
    supplyDate: "2026-11-20",
  };
}

describe("the document lines from the engine's breakdown", () => {
  it("segregates a service charge at 15% of the food and drink as its own untaxed item, class 410019", () => {
    const lines = documentLines(computeTax(sale(1500)), DETAILS);
    const charge = lines.find((line) => line.id === "service")!;
    expect(charge).toMatchObject({ code: "SERVICE", valueCents: 1500, quantity: 1 });
    expect(charge.ibsCbs).toEqual({ cst: TABLES.exclusionClasses.GORJETA.cstIbsCbs, classCode: "410019", figures: null });
    expect(lines.map((line) => line.id)).toEqual(["burger", "juice", "service"]);
  });

  it("excludes nothing over 15%: the whole charge is a taxed item under the host's class", () => {
    const lines = documentLines(computeTax(sale(1501)), DETAILS);
    expect(lines.some((line) => line.ibsCbs?.classCode === "410019")).toBe(false);
    const charge = lines.find((line) => line.id === "service")!;
    expect(charge.ibsCbs).toMatchObject({ classCode: CLASSES.household.cClassTrib, figures: { baseCents: 1501 } });
    expect(charge.ibsCbs?.figures?.cbsCents).toBeGreaterThan(0);
  });

  it("writes the engine's figures on a taxed line, the restaurant reduction included", () => {
    const burger = documentLines(computeTax(sale(0)), DETAILS).find((line) => line.id === "burger")!;
    expect(burger.ibsCbs).toMatchObject({ classCode: "200047", figures: { baseCents: 6000, reductionBp: 4000 } });
  });

  it("writes no IBS/CBS group where the engine answers NONE, and refuses a line it has no details for", () => {
    const mei = computeTax({ ...sale(0), seller: { ...RESTAURANT_SELLER, regime: "MEI" } });
    expect(documentLines(mei, DETAILS).every((line) => line.ibsCbs === null)).toBe(true);
    expect(() => documentLines(computeTax(sale(0)), { burger: DETAILS.burger })).toThrow(/juice has no document details/);
  });

  it("writes the engine's vProdLiq on every line from 2027, and no key at all in 2026 (NT 2026.008)", () => {
    const breakdown = computeTax({ ...sale(1500), supplyDate: GOLDEN_DATES[2027] });
    const lines = documentLines(breakdown, DETAILS);
    expect(lines.map((line) => line.netValueCents)).toEqual(breakdown.lines.map((line) => line.netValueCents));
    expect(lines.every((line) => typeof line.netValueCents === "number")).toBe(true);
    expect(lines.find((line) => line.id === "service")?.netValueCents).toBe(1500);

    expect(documentLines(computeTax(sale(1500)), DETAILS).some((line) => "netValueCents" in line)).toBe(false);
  });
});

describe("the document lines by the seller's regime (FUT-9043)", () => {
  const on = (regime: TaxRegime, supplyDate: string) =>
    computeTax({ ...sale(1500), seller: { ...RESTAURANT_SELLER, regime }, tables: tables as RateTables, supplyDate });

  it("writes a pure Simples seller's CST and cClassTrib with no figures and no net value from 1 March 2027", () => {
    const breakdown = on("SIMPLES", "2027-03-01");
    expect(breakdown.lines.some((line) => line.taxCents > 0)).toBe(true);
    const lines = documentLines(breakdown, DETAILS);
    expect(lines.map((line) => line.ibsCbs)).toEqual(
      breakdown.lines.map((line) => ({ cst: line.taxClass.cstIbsCbs, classCode: line.taxClass.cClassTrib, figures: null })),
    );
    for (const line of lines) expect(line).not.toHaveProperty("netValueCents");
  });

  it.each(["SIMPLES_IBS_CBS_REGULAR", "REGIME_REGULAR"] as const)("keeps a %s seller's figures and net values on that date", (regime) => {
    const breakdown = on(regime, "2027-03-01");
    const lines = documentLines(breakdown, DETAILS);
    expect(lines.map((line) => line.netValueCents)).toEqual(breakdown.lines.map((line) => line.netValueCents));
    const burger = breakdown.lines.find((line) => line.lineId === "burger")!;
    expect(burger.cbsCents).toBeGreaterThan(0);
    expect(lines.find((line) => line.id === "burger")?.ibsCbs?.figures).toMatchObject({ baseCents: burger.taxBaseCents, cbsCents: burger.cbsCents });
  });

  it.each(["2026-11-20", "2027-02-28"])("writes a pure Simples seller no group and no net value on %s, its figures not applied", (supplyDate) => {
    for (const line of documentLines(on("SIMPLES", supplyDate), DETAILS)) {
      expect(line.ibsCbs).toBeNull();
      expect(line).not.toHaveProperty("netValueCents");
    }
  });

  const simplesIbsCbs = { ibs: { rateBp: 4, cents: 2 }, cbs: { rateBp: 36, cents: 14 } };
  const given = { ...DETAILS, burger: { ...DETAILS.burger, simplesActivity: "01" as const, simplesIbsCbs } };

  it("writes the host's activity code and Simples figures on the line that has them, and no key on the others (NT 2026.005)", () => {
    const breakdown = on("SIMPLES", "2027-03-01");
    const [burger, ...others] = documentLines(breakdown, given);
    expect(burger).toMatchObject({ id: "burger", simplesActivity: "01", ibsCbs: { figures: null, simples: simplesIbsCbs } });
    expect(burger).not.toHaveProperty("simplesIbsCbs");
    expect(others).toEqual(documentLines(breakdown, DETAILS).slice(1));
    for (const line of others) {
      expect(line).not.toHaveProperty("simplesActivity");
      expect(line.ibsCbs).not.toHaveProperty("simples");
    }
  });

  it("refuses Simples figures on a line with no IBS/CBS group, and takes null as none", () => {
    const breakdown = on("SIMPLES", "2027-02-28");
    expect(() => documentLines(breakdown, given)).toThrow(/line burger has Simples IBS\/CBS figures and no IBS\/CBS group/);
    const none = { ...DETAILS, burger: { ...DETAILS.burger, simplesIbsCbs: null } };
    expect(documentLines(breakdown, none)).toEqual(documentLines(breakdown, DETAILS));
  });
});
