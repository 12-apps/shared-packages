import { describe, expect, it } from "vitest";

import type { OverflowField } from "../data-views-overflow.base";
import { estimateWidth, fieldWidth } from "../data-views-overflow-costs";
import type { RangeFieldConfig, RangeValue } from "../data-views-types";

/**
 * A SET RANGE COSTS WHAT IT WRITES (FUT-8412).
 *
 * It was priced as its bare label plus 100px, whatever the pill said. "Valor:
 * R$ 10,00–R$ 9.000,00" drew 253px against 194, so the bar kept a control it
 * had no room for, and "Limpar" at its end was cut.
 */
type Row = Record<string, unknown>;

const bar = (range: RangeFieldConfig<Row>): OverflowField<Row> => ({ id: range.id, label: range.label, group: "range", range });
const width = (field: OverflowField<Row>, value?: RangeValue, scale = 1): number =>
  fieldWidth(scale, field, {}, value ? { [field.id]: value } : {});

const money = bar({ id: "valor", label: "Valor", kind: "number", unit: "R$", step: 0.01, accessor: () => 0 });
const day = bar({ id: "data", label: "Data", kind: "day", accessor: () => null });

describe("the price of a range on the bar", () => {
  it("covers the 253px the pill was measured at with both money bounds set", () => {
    expect(width(money, { min: 10, max: 9000 })).toBeGreaterThanOrEqual(253);
  });

  it.each([
    [money, { min: 10, max: 9000 }, "Valor: R$ 10,00–R$ 9.000,00"],
    [money, { min: 20 }, "Valor: ≥ R$ 20,00"],
    [money, { max: 20 }, "Valor: ≤ R$ 20,00"],
    [day, { min: "2026-07-01", max: "2026-07-31" }, "Data: 01/07–31/07"],
  ])("is the price of the text the pill writes (%#)", (field, value, text) => {
    expect(width(field, value)).toBe(estimateWidth(1, text, 0));
    expect(width(field, value, 1.5)).toBe(estimateWidth(1.5, text, 0));
  });

  it("is the bare label with no bound set", () => {
    expect(width(money)).toBe(estimateWidth(1, "Valor", 0));
    expect(width(money, {})).toBe(estimateWidth(1, "Valor", 0));
  });
});
