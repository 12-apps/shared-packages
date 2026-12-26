import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { layOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { DataViewsCopyProvider, DataViewsGrid } from "../index.native";
import type { DataViewColumn, DataViewState, FilterFieldConfig } from "../data-views-types";

/**
 * FUT-9118: the native DataViews grid prices a keyword box opened from the
 * magnifier as a box, as the web one does (`data-views-grid-open-search.test`).
 * The open state is owned by the overflow hook, which hands it to the ladder:
 * kept in the bar, below the ladder, an opened box was priced as the 38 px
 * magnifier and the filters it should have shed stayed beside it. The strip
 * and the keyword box report no width, as in
 * `data-views-grid-keyword-clear.native.test`.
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

/** A bar on which the magnifier rests with one filter beside it. */
const WIDTH = 440;
const filtersOnBar = (): number => screen.queryAllByTestId(/^p-filter-f\d$/).length;

describe("native DataViews grid: pressing the magnifier", () => {
  afterEach(cleanup);

  it("sheds the filter beside it into 'Mais' for the open box", async () => {
    const jsdomOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    const layout = layOut({ width: WIDTH, height: 640 }, { width: WIDTH, height: 40 });
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true,
      get(this: HTMLElement) {
        const id = this.dataset.testid;
        return id === "content-toolbar-leading" || this.parentElement?.dataset.testid === "p-inline-filters" ? 0 : WIDTH;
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
      expect(filtersOnBar()).toBe(1);

      fireEvent.click(screen.getByTestId("p-search-all-collapsed"));
      await act(async () => undefined);
      await layout.settle();

      expect(screen.getByTestId("p-more-filters")).toBeTruthy();
      expect(filtersOnBar()).toBe(0);
    } finally {
      layout.undo();
      if (jsdomOffsetWidth) Object.defineProperty(HTMLElement.prototype, "offsetWidth", jsdomOffsetWidth);
    }
  });
});
