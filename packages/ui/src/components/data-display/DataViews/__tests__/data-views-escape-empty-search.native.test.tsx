import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { View, type LayoutChangeEvent } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { InlineFilterControls } from "../data-views-inline-bar.native";
import { toOverflowFields, useFilterOverflow, type OverflowSplit } from "../data-views-overflow.native";
import type { FilterFieldConfig } from "../data-views-types";
import type { RangeFieldConfig } from "../data-views-range-types";

/**
 * FUT-9141: at the magnifier rung, Escape in the box opened from the
 * magnifier, with nothing typed, brings the magnifier back. The ladder prices
 * an OPEN box as a box, so while it is open the bar can read "not collapsed"
 * (the pills shed behind "Mais" make the room). Closing it then dropped only
 * `searchOpen`: the focus it still held kept the box open, and the two pills
 * stayed behind "Mais". Driven through the bar and the real overflow hook,
 * since the defect sat in the bar's `close()`, not in `InlineKeyword`.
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
/**
 * A toolbar row at the magnifier rung where the OPEN box fits once every
 * filter is shed (`searchCollapsed` false while open), as native 700 drew it.
 * At 600 the open box stays a `fill` box on the collapsed rung (the path that
 * always worked).
 */
const ROWS = [652, 600];
/** The resting box as the story drew it; the open box measured the same. */
const RESTING_BOX = 326;
const OPEN_BOX = 326;

function layoutEvent(width: number): LayoutChangeEvent {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } } as unknown as LayoutChangeEvent;
}
function restAt(split: OverflowSplit<Row>): number {
  return (split.compactControls ? 152 : 282) + (split.counterHidden ? 0 : 69);
}
interface Probe {
  row: number;
  split?: OverflowSplit<Row>;
}
function Bar({ probe }: { probe: Probe }): React.JSX.Element {
  const split = useFilterOverflow(ALL, {}, {}, false, true, true, false);
  probe.split = split;
  return (
    <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
      <InlineFilterControls
        testIdPrefix="pedidos"
        search=""
        pills={{}}
        ranges={{}}
        onSearchChange={vi.fn()}
        onTogglePill={vi.fn()}
        onChangeRange={vi.fn()}
        onClearField={vi.fn()}
        onClearAll={vi.fn()}
        activeFilterCount={0}
        split={split}
      />
    </DataViewsCopyProvider>
  );
}
async function settle(probe: Probe): Promise<void> {
  for (let pass = 0; pass < 4; pass += 1) {
    const split = probe.split as OverflowSplit<Row>;
    const open = split.searchOpen === true || split.searchFocused === true;
    const box = split.searchCollapsed && open ? OPEN_BOX : RESTING_BOX;
    act(() => split.searchMeasureProps.onLayout(layoutEvent(box)));
    const now = probe.split as OverflowSplit<Row>;
    act(() => now.stripMeasureProps.onLayout(layoutEvent(probe.row - restAt(now))));
    await act(async () => undefined);
  }
}
/** Draw the bar at `row` and let the ladder settle. */
async function drawBar(row: number): Promise<Probe> {
  const probe: Probe = { row };
  render(
    <UiProvider>
      <View>
        <Bar probe={probe} />
      </View>
    </UiProvider>,
  );
  act(() => probe.split?.searchMeasureProps.onLayout(layoutEvent(RESTING_BOX)));
  act(() => probe.split?.measureProps.onLayout(layoutEvent(row)));
  await act(async () => undefined);
  await settle(probe);
  return probe;
}

describe("InlineFilterControls (native): Escape in an empty box opened from the magnifier", () => {
  afterEach(cleanup);

  it.each(ROWS)("brings the magnifier and the shed pills back on a %ipx row", async (row) => {
    const probe = await drawBar(row);
    const resting = (probe.split as OverflowSplit<Row>).inline.map((field) => field.id);
    expect(screen.getByTestId("pedidos-search-all-collapsed")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("pedidos-search-all-collapsed"));
    await settle(probe);
    const box = screen.getByTestId("pedidos-search-all");
    await waitFor(() => expect(document.activeElement).toBe(box));

    fireEvent.keyDown(box, { key: "Escape" });
    await settle(probe);
    await waitFor(() => expect(screen.queryByTestId("pedidos-search-all")).not.toBeInTheDocument());
    expect(screen.getByTestId("pedidos-search-all-collapsed")).toBeInTheDocument();
    expect((probe.split as OverflowSplit<Row>).inline.map((field) => field.id)).toEqual(resting);
  });

  it("empties a typed box on the first Escape and closes it on the second", async () => {
    const probe = await drawBar(ROWS[0] as number);
    fireEvent.click(screen.getByTestId("pedidos-search-all-collapsed"));
    await settle(probe);
    const box = screen.getByTestId("pedidos-search-all");
    fireEvent.change(box, { target: { value: "pix" } });

    fireEvent.keyDown(box, { key: "Escape" });
    await settle(probe);
    expect(screen.getByTestId("pedidos-search-all")).toHaveValue("");

    fireEvent.keyDown(screen.getByTestId("pedidos-search-all"), { key: "Escape" });
    await settle(probe);
    expect(screen.getByTestId("pedidos-search-all-collapsed")).toBeInTheDocument();
  });

  it("keeps a resting box, and its focus, on Escape", async () => {
    // 760: the box rests beside a filter; Escape there is no way to the magnifier.
    const probe = await drawBar(760);
    const box = screen.getByTestId("pedidos-search-all");
    act(() => HTMLElement.prototype.focus.call(box));
    await waitFor(() => expect(probe.split?.searchFocused).toBe(true));

    fireEvent.keyDown(box, { key: "Escape" });
    await settle(probe);
    expect(screen.getByTestId("pedidos-search-all")).toBe(box);
    await waitFor(() => expect(screen.queryByTestId("pedidos-search-all-collapsed")).not.toBeInTheDocument());
    await waitFor(() => expect(probe.split?.searchFocused).toBe(true));
  });
});
