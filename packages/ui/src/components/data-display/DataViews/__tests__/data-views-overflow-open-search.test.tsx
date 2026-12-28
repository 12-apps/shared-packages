import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { fieldWidth, pricesFor } from "../data-views-overflow-costs";
import { toOverflowFields } from "../data-views-overflow-fields";
import type { OverflowLayout } from "../data-views-overflow.base";
import { restKey, useOverflowArrangement, type DrawnRest } from "../data-views-overflow.core";
import type { FilterFieldConfig } from "../data-views-types";
import type { RangeFieldConfig } from "../data-views-range-types";

/**
 * FUT-9118: a keyword box opened from the magnifier is priced as the box it
 * draws, never as the icon. Whether it was open lived in the bar, below the
 * ladder, so the ladder went on pricing the 38 px magnifier: on the native
 * story at 700 the opened box (300 px) kept "Pagamento", "Situação" and "Mais"
 * beside it and drew the row to 635 in a 455 strip, and typing a keyword then
 * put "Mais" and "Limpar" under the toolbar's controls (row 683).
 */
type Row = { data: string; valor: number };
const PILLS: FilterFieldConfig<Row>[] = ["Pagamento", "Situação", "Método", "Cliente"].map((label, index) => ({
  id: `pill${index}`,
  label,
  options: [{ value: "a", label: "A" }],
}));
const RANGES: RangeFieldConfig<Row>[] = [
  { id: "data", label: "Data", kind: "day", accessor: (row) => row.data },
  { id: "valor", label: "Valor", kind: "number", accessor: (row) => row.valor },
];
const ALL = toOverflowFields<Row>(PILLS, RANGES);
/** The toolbar row at a 700 px viewport, as the native story drew it. */
const ROW = 652;

/** What the story drew beside its strip at each rung: the right cluster, and the counter with its gap. */
function restDrawn(counter: number): DrawnRest {
  const at = (compactControls: boolean, counterHidden: boolean): [string, number] => [
    restKey({ compactControls, counterHidden }),
    (compactControls ? 152 : 282) + (counterHidden ? 0 : counter + 16),
  ];
  return Object.fromEntries([at(true, true), at(true, false), at(false, true), at(false, false)]);
}

type Layout = OverflowLayout<Row>;

/** The drawn strip: the OPEN box, each inline filter, "Mais" and "Limpar", with a gap between each two. */
function drawnRow(split: Layout, box: number, keyword: boolean): number {
  const price = pricesFor(1);
  const more = split.compactControls ? price.overflowButtonCompact : price.overflowButton;
  const children = [
    box,
    ...split.inline.map((field) => fieldWidth(1, field, {}, {})),
    ...(split.overflow.length === 0 ? [] : [more]),
    ...(keyword && !split.clearAllHidden ? [price.clearAll] : []),
  ];
  return children.reduce((sum, width) => sum + width, 0) + price.betweenControls * (children.length - 1);
}

/** The bar's first frame drew the resting box before it collapsed, so the ladder holds its width. */
const RESTING_BOX = 326;

function arrange(rest: DrawnRest, keyword: boolean, open: { box: number } | null): Layout {
  const { result } = renderHook(() =>
    useOverflowArrangement(ALL, {}, {}, {
      measured: ROW,
      scale: 1,
      frozen: false,
      hasExport: true,
      showCounter: true,
      searchApplied: keyword,
      searchOpen: open !== null,
      drawn: { rest, search: open?.box ?? RESTING_BOX },
    }),
  );
  return result.current;
}

describe("useOverflowArrangement: a box opened from the magnifier is priced as a box", () => {
  it.each([
    { state: "opened, nothing applied", box: 300, counter: 53, keyword: false },
    { state: "opened and a keyword typed", box: 326, counter: 45, keyword: true },
  ])("draws the row inside its strip at 700, $state", ({ box, counter, keyword }) => {
    const rest = restDrawn(counter);
    const resting = arrange(rest, keyword, null);
    // At rest the bar is down to the magnifier: the case the operator opens.
    expect(resting.searchCollapsed).toBe(true);

    const opened = arrange(rest, keyword, { box });
    const strip = ROW - (rest[restKey(opened)] ?? Number.NaN);
    expect(opened.searchTakeover).toBe(false);
    expect(drawnRow(opened, box, keyword)).toBeLessThanOrEqual(strip);
  });
});

describe("useOverflowArrangement: rung 6 with a box opened from the magnifier", () => {
  it("keeps 'Limpar' on the bar when hiding the counter made the room for the open box", () => {
    const rest = restDrawn(45);
    const opened = arrange(rest, true, { box: 326 });
    // Rungs 4 and 5 are taken and filters sit behind "Mais", so rung 6 could
    // drop "Limpar" to the panel's footer; with the counter gone the open box
    // fits, so "Limpar" stays on the bar beside the keyword it clears.
    expect(opened.searchCollapsed).toBe(true);
    expect(opened.counterHidden).toBe(true);
    expect(opened.overflow.length).toBeGreaterThan(0);
    expect(opened.clearAllHidden).toBe(false);
  });
});
