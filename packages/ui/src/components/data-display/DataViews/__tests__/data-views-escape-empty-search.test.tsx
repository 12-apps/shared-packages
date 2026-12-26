/**
 * FUT-9141, the web twin of `data-views-escape-empty-search.native.test.tsx`:
 * at the magnifier rung, Escape in the box opened from the magnifier, with
 * nothing typed, brings the magnifier back. The ladder prices an OPEN box as a
 * box, so on a bar where shedding the filters makes room for it the open bar
 * reads "not collapsed"; closing it then dropped only `searchOpen`, and the
 * focus it still held kept the box open. jsdom has no ResizeObserver; the
 * bar's width is installed by a fake, as in `data-views-grid-open-search.test.tsx`.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "./test-utils";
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
const filtersOnBar = (): number => screen.queryAllByTestId(/^p-filter-f\d$/).length;
afterEach(() => vi.unstubAllGlobals());
/**
 * Bars on which the magnifier rests without the takeover: at 480 the open box
 * reads "not collapsed" once the filter beside it is shed (the case that kept
 * the box open); at 440 it stays a `fill` box on the collapsed rung.
 */
const WIDTHS = [480, 440];

describe("DataViewsGrid: Escape in an empty box opened from the magnifier", () => {
  it.each(WIDTHS)("brings the magnifier and the shed filter back on a %ipx bar", async (width) => {
    stubResizeObserver(width);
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
    await waitFor(() => expect(screen.queryByTestId("p-search-close")).toBeNull());
    const box = screen.getByTestId("p-search-all");
    await waitFor(() => expect(document.activeElement).toBe(box));

    fireEvent.keyDown(box, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("p-search-all")).toBeNull());
    expect(screen.getByTestId("p-search-all-collapsed")).toBeTruthy();
    expect(filtersOnBar()).toBe(1);
  });

  it("keeps a resting box, and its focus, on Escape", async () => {
    // 700: the box rests on the bar; Escape there is no way to the magnifier.
    stubResizeObserver(700);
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
    const box = screen.getByTestId("p-search-all");
    act(() => HTMLElement.prototype.focus.call(box));

    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.getByTestId("p-search-all")).toBe(box);
    await waitFor(() => expect(screen.queryByTestId("p-search-all-collapsed")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(box));
  });
});
