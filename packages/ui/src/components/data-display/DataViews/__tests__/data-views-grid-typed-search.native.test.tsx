import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { layOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { DataViewsCopyProvider, DataViewsGrid } from "../index.native";
import { SEARCH_DEBOUNCE_MS } from "../data-views-search-draft";
import type {
  DataViewColumn,
  DataViewState,
  FilterFieldConfig,
} from "../data-views-types";

/**
 * FUT-9118: typing into the keyword box of the native DataViews grid keeps the
 * box, its focus and its keystrokes, as on the web
 * (`data-views-grid-typed-search.test`). Once the debounce committed the
 * keyword, the ladder priced its "Limpar", which tipped a bar with room for a
 * resting box onto the collapsed rung: the box became the magnifier under the
 * caret, and the next key went nowhere. A focused box is now priced and drawn
 * as an open one. The strip and the keyword box report no width, as in
 * `data-views-grid-keyword-clear.native.test`.
 */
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

/** A bar with room for the resting box, until a committed keyword prices "Limpar". */
const WIDTH = 560;
const box = (): HTMLInputElement | null =>
  screen.queryByTestId<HTMLInputElement>("p-search-all");
const filtersOnBar = (): number =>
  screen.queryAllByTestId(/^p-filter-f\d$/).length;

/**
 * The grid on a bar {@link WIDTH} wide, with the strip and the keyword box
 * reporting no width; `run` gets the resting box and a way to settle the layout.
 */
async function onTheBar(
  run: (input: HTMLInputElement, settle: () => Promise<void>) => Promise<void>,
): Promise<void> {
  const jsdomOffsetWidth = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetWidth",
  );
  const layout = layOut(
    { width: WIDTH, height: 640 },
    { width: WIDTH, height: 40 },
  );
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      const id = this.dataset.testid;
      return id === "content-toolbar-leading" ||
        this.parentElement?.dataset.testid === "p-inline-filters"
        ? 0
        : WIDTH;
    },
  });
  try {
    render(
      <UiProvider>
        <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
          <DataViewsGrid<Row>
            rows={[{ id: "1", pedido: "1" }]}
            columns={COLUMNS}
            fields={FIELDS}
            inlineFilters
            appliedState={state("")}
            getRowId={(row) => row.id}
            testIdPrefix="p"
          />
        </DataViewsCopyProvider>
      </UiProvider>,
    );
    await layout.settle();
    await layout.settle();
    const input = box() as HTMLInputElement;
    expect(input).not.toBeNull();
    await run(input, () => layout.settle());
  } finally {
    layout.undo();
    if (jsdomOffsetWidth)
      Object.defineProperty(
        HTMLElement.prototype,
        "offsetWidth",
        jsdomOffsetWidth,
      );
  }
}

/** Types a keyword into the resting box and waits out the debounce, so it is applied. */
async function typeApplied(
  input: HTMLInputElement,
  settle: () => Promise<void>,
  keyword: string,
): Promise<void> {
  vi.useFakeTimers();
  // Focus through the prototype: the flakiness lint flags `.focus()`.
  await act(async () => {
    HTMLElement.prototype.focus.call(input);
  });
  fireEvent.change(input, { target: { value: keyword } });
  act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 50));
  vi.useRealTimers();
  await settle();
}

describe("native DataViews grid: typing into the keyword box", () => {
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("keeps the box open and focused past the debounce, so the next key lands", async () => {
    await onTheBar(async (input, settle) => {
      await typeApplied(input, settle, "pix");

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
      await settle();
      await waitFor(() =>
        expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(
          1,
        ),
      );
      expect(box()).toBeNull();
    });
  });

  it("clears the keyword from the in-field clear while only the focus holds the box open", async () => {
    await onTheBar(async (input, settle) => {
      await typeApplied(input, settle, "pix");
      expect(screen.queryByTestId("p-clear-all")).not.toBeNull();
      const clear = screen.getByTestId("p-search-all-clear");

      // A press on react-native-web moves the focus onto the X, as a browser does,
      // before its click lands (FUT-9118 F6).
      await act(async () => {
        fireEvent.mouseDown(clear);
        HTMLElement.prototype.focus.call(clear);
      });
      await settle();
      vi.useFakeTimers();
      fireEvent.click(clear);
      expect(box()?.value).toBe("");
      // The cleared keyword reaches the grid: the search is no longer applied.
      act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 50));
      vi.useRealTimers();
      await settle();
      await waitFor(() =>
        expect(screen.queryAllByTestId("p-clear-all")).toHaveLength(0),
      );
      await waitFor(() => expect(document.activeElement).toBe(input));
      expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(0);
    });
  });
  it("goes back to the magnifier when the focus leaves from the in-field clear", async () => {
    await onTheBar(async (input, settle) => {
      await typeApplied(input, settle, "pix");
      const clear = screen.getByTestId("p-search-all-clear");
      await act(async () => {
        HTMLElement.prototype.focus.call(clear);
      });
      await settle();
      expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(0);

      // Tab again, or a click outside: the focus leaves the box from its X.
      await act(async () => {
        HTMLElement.prototype.blur.call(clear);
      });
      await settle();
      await waitFor(() =>
        expect(screen.queryAllByTestId("p-search-all-collapsed")).toHaveLength(
          1,
        ),
      );
      expect(box()).toBeNull();
    });
  });
});
