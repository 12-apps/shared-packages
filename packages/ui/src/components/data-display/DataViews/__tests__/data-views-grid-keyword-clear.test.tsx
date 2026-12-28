/**
 * FUT-9118: the web DataViews grid prices "Limpar" for a committed search, as
 * the native one does (`data-views-grid-keyword-clear.native.test`). The bar
 * draws it on the active count, which counts the keyword, and the grid hands
 * the ladder that keyword (data-views-grid-parts). jsdom has no
 * ResizeObserver; the bar's width is installed by a fake, as in
 * `data-views-show-counter.test.tsx`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "./test-utils";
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

/** The filters kept on a bar `width` wide, and whether it draws "Limpar". */
function barAt(width: number, search: string): { filters: number; clearAll: boolean } {
  stubResizeObserver(width);
  const view = render(
    <ThemeProvider theme={createTheme()}>
      <DataViewsGrid<Row>
        inlineFilters
        rows={[{ id: "1", pedido: "1" }]}
        columns={COLUMNS}
        fields={FIELDS}
        appliedState={state(search)}
        getRowId={(row) => row.id}
        testIdPrefix="p"
      />
    </ThemeProvider>,
  );
  const filters = screen.queryAllByTestId(/^p-filter-f\d$/).length;
  const clearAll = screen.queryAllByTestId("p-clear-all").length > 0;
  view.unmount();
  return { filters, clearAll };
}

afterEach(() => vi.unstubAllGlobals());

describe("DataViewsGrid with only a committed search", () => {
  it.each([820, 940])("sheds a filter for its Limpar on a %i px bar", (width) => {
    const bare = barAt(width, "");
    const searched = barAt(width, "zzz");

    expect(bare.clearAll).toBe(false);
    expect(searched.clearAll).toBe(true);
    expect(searched.filters).toBeLessThan(bare.filters);
  });
});
