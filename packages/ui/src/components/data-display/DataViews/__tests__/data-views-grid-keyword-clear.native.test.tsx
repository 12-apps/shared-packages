import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { layOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { DataViewsCopyProvider, DataViewsGrid } from "../index.native";
import type { DataViewColumn, DataViewState, FilterFieldConfig } from "../data-views-types";

/**
 * FUT-9118: the native DataViews grid prices "Limpar" for a committed search.
 * The bar draws it on the active count, which counts the keyword, and the grid
 * hands the ladder that keyword (data-views-grid-parts.native): unpriced, a
 * search alone drew "Limpar" past the strip, under the toolbar's controls.
 * The strip and the keyword box report no width, so the ladder prices them by
 * its estimate; the row is the width under test, as in
 * `data-views-toolbar-measure.native.test`.
 */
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

/** The filters kept on the bar of a grid `width` wide, and whether it draws "Limpar". */
async function barAt(width: number, search: string): Promise<{ filters: number; clearAll: boolean }> {
  const jsdomOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
  const layout = layOut({ width, height: 640 }, { width, height: 40 });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      const id = this.dataset.testid;
      return id === "content-toolbar-leading" || this.parentElement?.dataset.testid === "p-inline-filters" ? 0 : width;
    },
  });
  const view = render(
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <DataViewsGrid<Row>
          rows={[{ id: "1", pedido: "1" }]}
          columns={COLUMNS}
          fields={FIELDS}
          inlineFilters
          appliedState={state(search)}
          getRowId={(row) => row.id}
          testIdPrefix="p"
        />
      </DataViewsCopyProvider>
    </UiProvider>,
  );
  await layout.settle();
  await layout.settle();
  const filters = screen.queryAllByTestId(/^p-filter-f\d$/).length;
  const clearAll = screen.queryAllByTestId("p-clear-all").length > 0;
  view.unmount();
  layout.undo();
  if (jsdomOffsetWidth) Object.defineProperty(HTMLElement.prototype, "offsetWidth", jsdomOffsetWidth);
  return { filters, clearAll };
}

describe("native DataViews grid: a committed search alone prices 'Limpar'", () => {
  afterEach(cleanup);

  it.each([720, 940])("sheds a filter for it on a %i px bar", async (width) => {
    const bare = await barAt(width, "");
    const searched = await barAt(width, "zzz");
    expect(bare.clearAll).toBe(false);
    expect(searched.clearAll).toBe(true);
    // The same bar with only the keyword committed: "Limpar" takes the room of
    // a filter, instead of being drawn past the strip with every filter kept.
    expect(searched.filters).toBeLessThan(bare.filters);
  });
});
