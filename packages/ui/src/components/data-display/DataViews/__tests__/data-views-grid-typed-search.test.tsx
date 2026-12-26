/**
 * FUT-9118: typing into the keyword box of the web DataViews grid keeps the
 * box, its focus and its keystrokes. Once the debounce committed the keyword,
 * the ladder priced its "Limpar", which tipped a bar with room for a resting
 * box onto the collapsed rung: the box became the magnifier under the caret,
 * and the next key went nowhere. A focused box is now priced and drawn as an
 * open one. jsdom has no ResizeObserver; the bar's width is installed by a
 * fake, as in `data-views-grid-keyword-clear.test.tsx`.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "./test-utils";
import { ThemeProvider, createTheme } from "../../../../mui/styles";

import { DataViewsGrid } from "../DataViewsGrid";
import { SEARCH_DEBOUNCE_MS } from "../data-views-search-draft";
import type {
  DataViewColumn,
  DataViewState,
  FilterFieldConfig,
} from "../data-views-types";

interface Row extends Record<string, unknown> {
  id: string;
  pedido: string;
}

const FIELDS: FilterFieldConfig<Row>[] = [
  "Pagamento",
  "Situação",
  "Método",
  "Cliente",
].map((label, index) => ({
  id: `f${index}`,
  label,
  options: [{ value: "a", label: "A" }],
}));
const COLUMNS: DataViewColumn<Row>[] = [
  { id: "pedido", header: "Pedido", accessor: "pedido", searchable: true },
];
const state = (search: string): DataViewState => ({
  search,
  pills: {},
  ranges: {},
  sortBy: [],
  visibleColumns: [],
});

function stubResizeObserver(width: number): void {
  class FakeResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      this.callback(
        [{ target, contentRect: { width } } as unknown as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      );
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
}

/** A bar with room for the resting box, until a committed keyword prices "Limpar". */
const WIDTH = 560;
const box = (): HTMLInputElement | null =>
  screen.queryByTestId<HTMLInputElement>("p-search-all");
const filtersOnBar = (): number =>
  screen.queryAllByTestId(/^p-filter-f\d$/).length;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("DataViewsGrid: typing into the keyword box", () => {
  it("keeps the box open and focused past the debounce, so the next key lands", async () => {
    vi.useFakeTimers();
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
    const input = box() as HTMLInputElement;
    expect(input).not.toBeNull();
    // Focus through the prototype: the flakiness lint flags `.focus()`.
    await act(async () => {
      HTMLElement.prototype.focus.call(input);
    });
    fireEvent.change(input, { target: { value: "pix" } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 50));
    vi.useRealTimers();

    expect(screen.queryByTestId("p-clear-all")).not.toBeNull();
    expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(0);
    expect(box()).toBe(input);
    await waitFor(() => expect(document.activeElement).toBe(input));
    // Priced as the open box it is drawn as: the filter beside it went into "Mais".
    expect(filtersOnBar()).toBe(0);

    fireEvent.change(input, { target: { value: "pixz" } });
    expect(box()?.value).toBe("pixz");

    // Left, the box goes back to the magnifier on this collapsed rung: only the
    // field's blur reports the focus lost (FUT-9118 F7).
    await act(async () => {
      HTMLElement.prototype.blur.call(input);
    });
    await waitFor(() =>
      expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(1),
    );
    expect(box()).toBeNull();
  });
});
