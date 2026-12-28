import { act, cleanup, render, screen } from "@testing-library/react";
import { View, Text, type LayoutChangeEvent } from "react-native";
import { afterEach, describe, expect, it } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { fieldWidth, pricesFor } from "../data-views-overflow-costs";
import { toOverflowFields, useFilterOverflow, type MeasureProps, type OverflowSplit } from "../data-views-overflow.native";
import type { FilterFieldConfig } from "../data-views-types";
import type { RangeFieldConfig } from "../data-views-range-types";

/**
 * FUT-9118: the bar draws "Limpar" whenever anything is applied, a committed
 * search keyword included (the active count counts it), so the ladder prices it
 * then too. It priced "Limpar" only for a pill or a range: with just a keyword
 * committed, the split spent the clear-all's width on another filter, the row
 * came out wider than its strip, and the clear-all ran under the toolbar's
 * controls (measured on the native story at 768: row 534 in a 507 strip).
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
/** What the story drew for the keyword box at 768 and at 900. */
const SEARCH = 326;

/** What the bar draws beside its strip at a rung (counter and right cluster), as the story drew it. */
function restAt(compact: boolean): number {
  return compact ? 213 : 338;
}

function layoutEvent(width: number): LayoutChangeEvent {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } } as unknown as LayoutChangeEvent;
}

interface Probe {
  row: number;
  split?: OverflowSplit<Row>;
  bar?: MeasureProps;
  strip?: MeasureProps;
  search?: MeasureProps;
}

function KeywordBar({ probe }: { probe: Probe }): React.JSX.Element {
  const split = useFilterOverflow(ALL, {}, {}, false, false, true, true);
  probe.split = split;
  probe.bar = split.measureProps;
  probe.strip = split.stripMeasureProps;
  probe.search = split.searchMeasureProps;
  return <Text testID="rung">{String(split.compactControls)}</Text>;
}

/** Lay the strip out at what the rung on screen leaves it, until the ladder settles. */
async function settle(probe: Probe): Promise<void> {
  for (let pass = 0; pass < 4; pass += 1) {
    const compact = screen.getByTestId("rung").textContent === "true";
    act(() => probe.strip?.onLayout(layoutEvent(probe.row - restAt(compact))));
    await act(async () => undefined);
  }
}

/** The drawn strip: the keyword box (or its magnifier), each inline filter, "Mais" and "Limpar", each with its gap. */
function drawnRow(split: OverflowSplit<Row>): number {
  const price = pricesFor(1);
  const gap = price.betweenControls;
  const filters = split.inline.reduce((sum, field) => sum + fieldWidth(1, field, {}, {}) + gap, 0);
  const more = split.overflow.length === 0 ? 0 : split.compactControls ? price.overflowButtonCompact : price.overflowButton;
  // A collapsed box is drawn as its magnifier; the term stays committed.
  const search = split.searchCollapsed ? price.searchIcon : SEARCH;
  return search + filters + more + gap + price.clearAll;
}

describe("useFilterOverflow (native): a committed keyword prices 'Limpar'", () => {
  afterEach(cleanup);

  it.each([
    { viewport: 768, row: 720 },
    { viewport: 900, row: 852 },
  ])("draws the row inside its strip at $viewport with only a search applied", async ({ row }) => {
    const probe: Probe = { row };
    render(
      <UiProvider>
        <View>
          <KeywordBar probe={probe} />
        </View>
      </UiProvider>,
    );
    act(() => probe.search?.onLayout(layoutEvent(SEARCH)));
    act(() => probe.bar?.onLayout(layoutEvent(row)));
    await act(async () => undefined);
    await settle(probe);

    const split = probe.split as OverflowSplit<Row>;
    const strip = row - restAt(split.compactControls);
    // The clear-all is the last control of the strip: a row wider than the
    // strip puts it under the toolbar's controls, which sit right after it.
    expect(drawnRow(split)).toBeLessThanOrEqual(strip);
  });
});
