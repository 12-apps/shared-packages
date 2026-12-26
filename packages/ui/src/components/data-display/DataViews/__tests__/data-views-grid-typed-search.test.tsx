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

/** The grid on a bar {@link WIDTH} wide, with `keyword` typed into the resting box and applied. */
async function typeApplied(keyword: string): Promise<HTMLInputElement> {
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
  fireEvent.change(input, { target: { value: keyword } });
  act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 50));
  vi.useRealTimers();
  return input;
}

/** Waits out the debounce of the cleared box, so the empty keyword reaches the grid. */
async function commitCleared(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 50);
  });
  vi.useRealTimers();
}

describe("DataViewsGrid: typing into the keyword box", () => {
  it("keeps the box open and focused past the debounce, so the next key lands", async () => {
    const input = await typeApplied("pix");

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

  it("clears the keyword from the in-field clear while only the focus holds the box open", async () => {
    const input = await typeApplied("pix");
    expect(screen.queryByTestId("p-clear-all")).not.toBeNull();
    const clear = screen.getByTestId("p-search-all-clear");

    // A press the page does not cancel takes the focus off the field before its
    // click lands: onto the button, or, in Safari, which does not focus a
    // pressed button, onto nothing (FUT-9118 F6). The harsher case is played.
    await act(async () => {
      if (fireEvent.mouseDown(clear)) HTMLElement.prototype.blur.call(input);
    });
    vi.useFakeTimers();
    fireEvent.click(clear);
    expect(box()?.value).toBe("");
    await commitCleared();

    // The search is no longer applied, and the box is still where the user types.
    await waitFor(() =>
      expect(screen.queryAllByTestId("p-clear-all")).toHaveLength(0),
    );
    expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(0);
    await waitFor(() => expect(document.activeElement).toBe(input));
  });

  it("clears the keyword from the in-field clear reached by Tab, and gives the focus back to the box", async () => {
    const input = await typeApplied("pix");
    const clear = screen.getByTestId("p-search-all-clear");

    // Tab moves the focus from the field to its own X: the box stays open.
    await act(async () => {
      HTMLElement.prototype.focus.call(clear);
    });
    expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(0);
    // Enter there is the button's own press: the box must not cancel it, as it
    // does its field's Enter. jsdom does not turn the key into the click itself.
    expect(fireEvent.keyDown(clear, { key: "Enter" })).toBe(true);
    vi.useFakeTimers();
    fireEvent.click(clear);
    expect(box()?.value).toBe("");
    await commitCleared();

    await waitFor(() =>
      expect(screen.queryAllByTestId("p-clear-all")).toHaveLength(0),
    );
    await waitFor(() => expect(document.activeElement).toBe(input));
  });
  it("goes back to the magnifier when the focus leaves from the in-field clear", async () => {
    await typeApplied("pix");
    const clear = screen.getByTestId("p-search-all-clear");
    await act(async () => {
      HTMLElement.prototype.focus.call(clear);
    });
    expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(0);

    // Tab again, or a click outside: the focus leaves the box from its X.
    await act(async () => {
      HTMLElement.prototype.blur.call(clear);
    });
    await waitFor(() =>
      expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(1),
    );
    expect(box()).toBeNull();
  });
});
