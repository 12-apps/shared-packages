import { act, cleanup, render, screen } from "@testing-library/react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { afterEach, describe, expect, it } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { toOverflowFields, useFilterOverflow, type OverflowSplit } from "../data-views-overflow.native";
import type { FilterFieldConfig } from "../data-views-types";
import type { RangeFieldConfig } from "../data-views-range-types";

/**
 * FUT-9118: the box opened from the magnifier is measured, and its width is
 * kept apart from the resting box's. Filed in the same field, closing a box
 * that drew narrower than the resting one re-priced the resting box at the
 * open width: the bar un-collapsed for a frame, drew the box at its 200 px
 * floor, measured it and collapsed again.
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
/** A toolbar row on which the box opened from the magnifier stays a `fill` box, every filter shed. */
const ROW = 600;
/** The resting box as the story drew it, and an open (`fill`) box narrower than it. */
const RESTING_BOX = 326;
const OPEN_BOX = 250;

function layoutEvent(width: number): LayoutChangeEvent {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } } as unknown as LayoutChangeEvent;
}

/** What the bar draws beside its strip at a rung: the right cluster, and the counter with its gap. */
function restAt(split: OverflowSplit<Row>): number {
  return (split.compactControls ? 152 : 282) + (split.counterHidden ? 0 : 69);
}

interface Probe {
  split?: OverflowSplit<Row>;
  /** `searchCollapsed` at every render, to catch a frame that un-collapses. */
  collapsed: boolean[];
}

function Bar({ probe }: { probe: Probe }): React.JSX.Element {
  const split = useFilterOverflow(ALL, {}, {}, false, true, true, false);
  probe.split = split;
  probe.collapsed.push(split.searchCollapsed);
  return <Text testID="rung">{restAt(split)}</Text>;
}

/** Lay the strip out at what the rung on screen leaves it, until the ladder settles. */
async function settle(probe: Probe): Promise<void> {
  for (let pass = 0; pass < 4; pass += 1) {
    const split = probe.split as OverflowSplit<Row>;
    // The box the bar draws: opened from the magnifier it is the `fill` box.
    const box = split.searchCollapsed && split.searchOpen === true ? OPEN_BOX : RESTING_BOX;
    act(() => split.searchMeasureProps.onLayout(layoutEvent(box)));
    // Read after the box's width is in: the rung it drew at is the one on screen.
    const rest = Number(screen.getByTestId("rung").textContent);
    act(() => probe.split?.stripMeasureProps.onLayout(layoutEvent(ROW - rest)));
    await act(async () => undefined);
  }
}

describe("useFilterOverflow (native): closing an open box keeps the resting price", () => {
  afterEach(cleanup);

  it("stays collapsed on every frame from opening the magnifier to closing it", async () => {
    const probe: Probe = { collapsed: [] };
    render(
      <UiProvider>
        <View>
          <Bar probe={probe} />
        </View>
      </UiProvider>,
    );
    act(() => probe.split?.searchMeasureProps.onLayout(layoutEvent(RESTING_BOX)));
    act(() => probe.split?.measureProps.onLayout(layoutEvent(ROW)));
    await act(async () => undefined);
    await settle(probe);
    expect(probe.split?.searchCollapsed).toBe(true);

    probe.collapsed = [];
    act(() => probe.split?.onSearchOpenChange?.(true));
    await settle(probe);

    const whileOpen = probe.collapsed;
    probe.collapsed = [];
    act(() => probe.split?.onSearchOpenChange?.(false));
    await settle(probe);
    // Priced at the open box's width, the resting box "fitted" again: the bar
    // un-collapsed, drew the box at its floor, measured it and collapsed back.
    expect(whileOpen).not.toContain(false);
    expect(probe.collapsed.length).toBeGreaterThan(0);
    expect(probe.collapsed).not.toContain(false);
  });
});
