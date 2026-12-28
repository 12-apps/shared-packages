/**
 * THE WEB BAR DECIDES AS IT ALWAYS HAS.
 *
 * The native bar prices what it DREW (`DrawnFurniture`), and pricing that
 * moved through the shared ladder (`data-views-overflow.core`). The web hands
 * no drawn widths, so its arithmetic must be exactly the one it had: a rung-2
 * re-ask with "Mais" labelled made Exibir and Exportar icon-only at 455-750 px,
 * and a reordered sum of the furniture tipped a filter into "Mais" at a 1.3
 * type scale, where a fractional price lands on the other side of a tie
 * (FUT-7943 F39). Each case below is one the native change got wrong, pinned to
 * the decision the web made before it.
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useOverflowArrangement } from "../data-views-overflow.core";
import { toOverflowFields } from "../data-views-overflow-fields";
import type { QuickFilterConfig } from "../data-views-quick-types";
import type { RangeFieldConfig } from "../data-views-range-types";
import type { FilterFieldConfig, RangeValue } from "../data-views-types";

type Row = Record<string, unknown>;

const PILL_LABELS = ["Status do pagamento", "Método", "Origem do pedido", "Loja"];

function pills(count: number, lastInMore: boolean): FilterFieldConfig<Row>[] {
  return PILL_LABELS.slice(0, count).map((label, index) => ({
    id: `p${index}`,
    label,
    accessor: () => "a",
    inMore: lastInMore && index === count - 1,
    options: [
      { value: "a", label: "Opção A" },
      { value: "b", label: "Opção B longa" },
    ],
  }));
}

function ranges(count: number): RangeFieldConfig<Row>[] {
  return ["Valor cobrado"].slice(0, count).map((label, index) => ({
    id: `r${index}`,
    label,
    accessor: () => 1,
    kind: "number",
  }));
}

function quicks(count: number): QuickFilterConfig[] {
  return ["Hoje", "Pendentes de pagamento"].slice(0, count).map((label, index) => ({
    id: `q${index}`,
    label,
    fieldId: `qf${index}`,
    value: "x",
    count: index * 7,
  }));
}

interface Bar {
  pills: number;
  lastInMore?: boolean;
  ranges?: number;
  quicks?: number;
  /** The first pill and the first range carry a value. */
  applied?: boolean;
  width: number;
  scale: number;
  hasExport: boolean;
  showCounter: boolean;
}

/** What the web bar decides for `bar`: which ids sit where, and the labels rung. */
function decide(bar: Bar): { inline: string[]; overflow: string[]; compactControls: boolean } {
  const all = toOverflowFields<Row>(pills(bar.pills, bar.lastInMore ?? false), ranges(bar.ranges ?? 0), quicks(bar.quicks ?? 0));
  const pillValues: Record<string, string[]> = bar.applied && bar.pills > 0 ? { p0: ["a", "b"] } : {};
  const rangeValues: Record<string, RangeValue> = bar.applied && (bar.ranges ?? 0) > 0 ? { r0: { min: 1, max: 9 } } : {};
  const measure = { measured: bar.width, scale: bar.scale, frozen: false, hasExport: bar.hasExport, showCounter: bar.showCounter };
  const { result } = renderHook(() => useOverflowArrangement(all, pillValues, rangeValues, measure));
  return {
    inline: result.current.inline.map((field) => field.id),
    overflow: result.current.overflow.map((field) => field.id),
    compactControls: result.current.compactControls,
  };
}

describe("useOverflowArrangement on the web (no drawn widths): the decisions it made before native pricing", () => {
  it("keeps Exibir labelled at 465 px with two quick chips in Mais", () => {
    expect(decide({ pills: 0, quicks: 2, width: 465, scale: 1, hasExport: false, showCounter: false })).toEqual({
      inline: [],
      overflow: ["quick:q0", "quick:q1"],
      compactControls: false,
    });
  });

  it("keeps Exibir labelled at 600 px with a set range in Mais and the counter on", () => {
    expect(decide({ pills: 0, ranges: 1, applied: true, width: 600, scale: 1, hasExport: false, showCounter: true })).toEqual({
      inline: [],
      overflow: ["r0"],
      compactControls: false,
    });
  });

  it("keeps Exibir and Exportar labelled at 750 px with a set filter in Mais", () => {
    expect(
      decide({ pills: 1, lastInMore: true, applied: true, width: 750, scale: 1, hasExport: true, showCounter: true }),
    ).toEqual({ inline: [], overflow: ["p0"], compactControls: false });
  });

  it("keeps a filter on the bar at 845 px at a 1.3 type scale", () => {
    expect(decide({ pills: 3, lastInMore: true, width: 845, scale: 1.3, hasExport: true, showCounter: true })).toEqual({
      inline: ["p1"],
      overflow: ["p0", "p2"],
      compactControls: true,
    });
  });

  it("keeps a third filter on the bar at 1300 px at a 1.3 type scale", () => {
    expect(decide({ pills: 4, quicks: 1, width: 1300, scale: 1.3, hasExport: true, showCounter: false })).toEqual({
      inline: ["quick:q0", "p0", "p3"],
      overflow: ["p1", "p2"],
      compactControls: false,
    });
  });
});
