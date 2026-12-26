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
type Observed = { target: Element; callback: ResizeObserverCallback; self: ResizeObserver };
/** Stubs ResizeObserver at `width`; the returned `resizeTo` redraws every observed bar at a new width. */
function stubResizeObserver(width: number): (next: number) => void {
  const bar = { width, observers: [] as Observed[] };
  const fire = (entry: Observed): void =>
    entry.callback([{ target: entry.target, contentRect: { width: bar.width } } as unknown as ResizeObserverEntry], entry.self);
  class FakeResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      const entry = { target, callback: this.callback, self: this as unknown as ResizeObserver };
      bar.observers.push(entry);
      fire(entry);
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  return (next: number): void => {
    bar.width = next;
    act(() => bar.observers.forEach(fire));
  };
}
function drawGrid(): void {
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
    drawGrid();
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
    // Narrowed to 480 afterwards, only the focus the bar still counts keeps
    // the box drawn there: a focus state dropped by Escape shows as the
    // magnifier (FUT-9141 review, F2).
    const resizeTo = stubResizeObserver(700);
    drawGrid();
    const box = screen.getByTestId("p-search-all");
    act(() => HTMLElement.prototype.focus.call(box));

    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.getByTestId("p-search-all")).toBe(box);
    await waitFor(() => expect(document.activeElement).toBe(box));

    resizeTo(480);
    await waitFor(() => expect(screen.queryByTestId("p-search-all-collapsed")).toBeNull());
    expect(screen.getByTestId("p-search-all")).toBe(box);
    await waitFor(() => expect(document.activeElement).toBe(box));
  });

  it("keeps the focus of a box opened from the magnifier that rests once widened, through Escape and a narrowing", async () => {
    // Opened at 480, the bar widens to 700 where the box rests: Escape there
    // keeps the box and its caret, so narrowing back must not close a box
    // the operator is still typing in (FUT-9141 review, F11).
    const resizeTo = stubResizeObserver(480);
    drawGrid();
    fireEvent.click(screen.getByTestId("p-search-all-collapsed"));
    const box = screen.getByTestId("p-search-all");
    await waitFor(() => expect(document.activeElement).toBe(box));
    resizeTo(700);

    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.getByTestId("p-search-all")).toBe(box);
    await waitFor(() => expect(document.activeElement).toBe(box));

    resizeTo(480);
    await waitFor(() => expect(screen.queryByTestId("p-search-all-collapsed")).toBeNull());
    expect(screen.getByTestId("p-search-all")).toBe(box);
  });
});
