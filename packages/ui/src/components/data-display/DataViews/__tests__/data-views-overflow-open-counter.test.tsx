import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { toOverflowFields } from "../data-views-overflow-fields";
import { useOverflowArrangement } from "../data-views-overflow.core";
import type { FilterFieldConfig } from "../data-views-types";
import type { RangeFieldConfig } from "../data-views-range-types";
import type { QuickFilterConfig } from "../data-views-quick-types";

/**
 * FUT-9170, the web twin: the native fix prices the counter beside an open box
 * at what the controls after the box drew. The web draws nothing back to the
 * ladder (it prices estimates), so the fix must leave it as it was: on the web
 * story (`quick-filters-sticky`) at 652 px and 700 px the counter stays beside
 * the open box, empty or with a keyword, and nothing is cut.
 */
type Row = { data: string; valor: number };
const PILLS: FilterFieldConfig<Row>[] = [
  { id: "pagamento", label: "Pagamento", options: [{ value: "pendente", label: "Pendente" }] },
  ...["Situação", "Método", "Cliente"].map((label, index) => ({
    id: `pill${index}`,
    label,
    options: [{ value: "a", label: "A" }],
    inMore: true,
  })),
];
const RANGES: RangeFieldConfig<Row>[] = [
  { id: "data", label: "Data", kind: "day", accessor: (row) => row.data },
  { id: "valor", label: "Valor", kind: "number", accessor: (row) => row.valor },
];
const QUICK: QuickFilterConfig[] = [
  { id: "pendente", label: "Pagamento pendente", fieldId: "pagamento", value: "pendente", count: 4, tone: "warning" },
];
const ALL = toOverflowFields<Row>(PILLS, RANGES, QUICK);

function arrange(row: number, keyword: boolean) {
  const { result } = renderHook(() =>
    useOverflowArrangement(ALL, {}, {}, {
      measured: row,
      scale: 1,
      frozen: false,
      hasExport: true,
      showCounter: true,
      searchApplied: keyword,
      searchOpen: true,
    }),
  );
  return result.current;
}

describe("useOverflowArrangement (web): the counter stays beside an open search (FUT-9170)", () => {
  it.each([
    { window: 652, row: 604, keyword: false },
    { window: 652, row: 604, keyword: true },
    { window: 700, row: 652, keyword: false },
    { window: 700, row: 652, keyword: true },
  ])("keeps the counter at $window px with the box open, keyword typed: $keyword", ({ row, keyword }) => {
    const opened = arrange(row, keyword);
    expect(opened.searchTakeover).toBe(false);
    expect(opened.counterHidden).toBe(false);
  });
});
