/**
 * FUT-9118: the web DataViews grid prices a keyword box opened from the
 * magnifier as a box. The open state is owned by the overflow hook, which hands
 * it to the ladder: kept in the bar, below the ladder, an opened box was priced
 * as the 38 px magnifier and the filters it should have shed stayed beside it.
 * jsdom has no ResizeObserver; the bar's width is installed by a fake, as in
 * `data-views-grid-keyword-clear.test.tsx`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "./test-utils";
import { ThemeProvider, createTheme } from "../../../../mui/styles";

import { DataViewsGrid } from "../DataViewsGrid";
import type { DataViewColumn, DataViewState, FilterFieldConfig } from "../data-views-types";

interface Row extends Record<string, unknown> {
  id: string;
  pedido: string;
}

const FIELDS: FilterFieldConfig<Row>[] = ["Pagamento", "Situação", "Método", "Cliente"].map((label, index) => ({
  id: `f${index}`,
  label,
  options: [{ value: "a", label: "A" }],
}));
const COLUMNS: DataViewColumn<Row>[] = [{ id: "pedido", header: "Pedido", accessor: "pedido", searchable: true }];
const state = (search: string): DataViewState => ({ search, pills: {}, ranges: {}, sortBy: [], visibleColumns: [] });

function stubResizeObserver(width: number): void {
  class FakeResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      this.callback([{ target, contentRect: { width } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
}

/** A bar on which the magnifier rests with one filter beside it. */
const WIDTH = 440;
const filtersOnBar = (): number => screen.queryAllByTestId(/^p-filter-f\d$/).length;

afterEach(() => vi.unstubAllGlobals());

describe("DataViewsGrid: pressing the magnifier", () => {
  it("sheds the filter beside it into 'Mais' for the open box", () => {
    stubResizeObserver(WIDTH);
    render(
      <ThemeProvider theme={createTheme()}>
        <DataViewsGrid<Row>
          inlineFilters
          rows={[{ id: "1", pedido: "1" }]}
          columns={COLUMNS}
          fields={FIELDS}
          appliedState={state("")}
          getRowId={(row) => row.id}
          testIdPrefix="p"
        />
      </ThemeProvider>,
    );
    expect(filtersOnBar()).toBe(1);

    fireEvent.click(screen.getByTestId("p-search-all-collapsed"));

    expect(screen.getByTestId("p-more-filters")).toBeTruthy();
    expect(filtersOnBar()).toBe(0);
  });
});
