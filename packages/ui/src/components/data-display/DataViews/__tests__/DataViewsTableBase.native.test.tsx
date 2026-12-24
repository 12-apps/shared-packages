import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { layOut, type LaidOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { Text } from "../../../typography/Text/Text.native";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import { DataViewsCopyProvider, DataViewsTableBase, type DataViewsTableBaseProps } from "../index.native";
import type {
  DataViewColumn,
  DataViewPersistence,
  DataViewRouter,
  DataViewServer,
  FilterFieldConfig,
  SavedViewSummary,
} from "../data-views-types";
import type { QuickFilterConfig } from "../data-views-quick-types";

/**
 * FUT-7943: the native table, end to end through the public entry — the
 * controls a host's user drives (filter, sort, page, select, switch a view,
 * save one)
 * reach the host's wiring as the web's do.
 */

interface Row extends Record<string, unknown> {
  id: string;
  pedido: string;
  total: number;
  situacao: string;
}

const copy = PT_BR_DATA_VIEWS_COPY;

const ROWS: Row[] = [
  { id: "1", pedido: "Comanda 1", total: 30, situacao: "aberta" },
  { id: "2", pedido: "Comanda 2", total: 10, situacao: "fechada" },
  { id: "3", pedido: "Comanda 3", total: 20, situacao: "aberta" },
];

const SITUACAO: FilterFieldConfig<Row> = {
  id: "situacao",
  label: "Situação",
  options: [
    { value: "aberta", label: "Aberta" },
    { value: "fechada", label: "Fechada" },
  ],
};

const FECHADAS: QuickFilterConfig = { id: "fechadas", label: "Fechadas", fieldId: "situacao", value: "fechada" };

const COLUMNS: DataViewColumn<Row>[] = [
  { id: "pedido", header: "Comanda", accessor: "pedido", searchable: true },
  { id: "total", header: "Total", accessor: "total" },
];

const VIEWS: SavedViewSummary[] = [
  {
    id: "a",
    name: "Abertas",
    description: null,
    state: { search: "", pills: {}, ranges: {}, sortBy: [], visibleColumns: ["pedido", "total"] },
    shared: false,
    pinned: false,
    isDefault: true,
    isOwner: true,
  },
  {
    id: "b",
    name: "Caras",
    description: null,
    state: { search: "", pills: {}, ranges: {}, sortBy: [{ id: "total", dir: "desc" }], visibleColumns: ["pedido", "total"] },
    shared: false,
    pinned: false,
    isDefault: false,
    isOwner: true,
  },
];

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 390, height: 844 }, { width: 390, height: 800 });
});
afterEach(() => layout.undo());

function wiring(): { persistence: DataViewPersistence; router: DataViewRouter } {
  return {
    persistence: {
      create: vi.fn(async () => ({ ok: true as const })),
      update: vi.fn(async () => ({ ok: true as const })),
      remove: vi.fn(async () => ({ ok: true as const })),
    },
    router: { syncViewParam: vi.fn(), refresh: vi.fn() },
  };
}

function renderTable(props: Partial<DataViewsTableBaseProps<Row>> = {}): ReturnType<typeof wiring> {
  const wired = wiring();
  render(
    <UiProvider>
      <DataViewsCopyProvider copy={copy}>
        <StorageProvider binding={memoryStorage()}>
          <DataViewsTableBase<Row>
            persistence={wired.persistence}
            router={wired.router}
            rows={ROWS}
            columns={COLUMNS}
            fields={[]}
            getRowId={(row) => row.id}
            views={VIEWS}
            initialViewId="a"
            dataTestId="comandas"
            testIdPrefix="comandas"
            sortFields={[
              { value: "pedido", label: "Comanda" },
              { value: "total", label: "Total" },
            ]}
            {...props}
          />
        </StorageProvider>
      </DataViewsCopyProvider>
    </UiProvider>,
  );
  return wired;
}

/** The comandas in the order the grid draws them. */
function drawnOrder(): string[] {
  return screen.getAllByText(/^Comanda \d$/).map((node) => node.textContent ?? "");
}

async function openDisplayPanel(): Promise<HTMLElement> {
  fireEvent.click(screen.getByTestId("comandas-display-trigger"));
  return waitFor(() => screen.getByTestId("comandas-display-panel"));
}

function enterText(testId: string, value: string): void {
  const node = screen.getByTestId(testId);
  const field = node.tagName === "INPUT" || node.tagName === "TEXTAREA" ? node : node.querySelector("input, textarea");
  fireEvent.change(field as HTMLInputElement, { target: { value } });
}

describe("DataViewsTableBase (native), end to end", () => {
  it("draws every row of the default view in the table", () => {
    renderTable();
    expect(screen.getByTestId("comandas")).toBeTruthy();
    expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 2", "Comanda 3"]);
  });

  it("filters the rows by the bar's keyword search", async () => {
    renderTable({ inlineFilters: true, fields: [SITUACAO] });
    // Every node is laid out at the window's width here, so the bar has no room
    // for the box: the search sheds to its magnifier, and a press opens it.
    fireEvent.click(await waitFor(() => screen.getByTestId("comandas-search-all-collapsed")));
    enterText("comandas-search-all", "Comanda 2");
    // The box commits after its debounce (`SEARCH_DEBOUNCE_MS`), as the web's does.
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 2"]), { timeout: 3000 });
  });

  it("filters the rows by a quick chip on the bar, and back", async () => {
    renderTable({ inlineFilters: true, fields: [SITUACAO], quickFilters: [FECHADAS] });
    fireEvent.click(screen.getByTestId("comandas-quick-fechadas"));
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 2"]));
    fireEvent.click(screen.getByTestId("comandas-quick-fechadas"));
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 2", "Comanda 3"]));
  });

  it("sorts the rows from the display panel's sort tab", async () => {
    renderTable();
    await openDisplayPanel();
    fireEvent.click(screen.getByTestId("comandas-display-tab-sort"));
    fireEvent.click(screen.getByTestId("comandas-sort-field-total"));
    fireEvent.click(screen.getByTestId("comandas-sort-dir-asc"));
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 2", "Comanda 3", "Comanda 1"]));
  });

  it("asks the server for the next page through the pagination", async () => {
    const onQueryChange = vi.fn();
    const server: DataViewServer = { totalCount: 60, page: 1, pageSize: 20, onQueryChange };
    renderTable({ server });
    fireEvent.click(screen.getByTestId("comandas-pagination-next"));
    await waitFor(() => expect(onQueryChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
  });

  it("hands the selected rows to the bulk actions", async () => {
    renderTable({
      selectable: true,
      bulkActions: (selected) => <Text testID="comandas-bulk">{selected.map((row) => row.pedido).join(", ")}</Text>,
    });
    const boxes = within(screen.getByTestId("comandas")).getAllByRole("checkbox");
    // The first box is the header's select-all; the next is the first row's.
    fireEvent.click(boxes[1] as HTMLElement);
    await waitFor(() => expect(screen.getByTestId("comandas-bulk")).toHaveTextContent("Comanda 1"));
  });

  it("switches to another saved view and tells the router", async () => {
    const { router } = renderTable();
    await openDisplayPanel();
    fireEvent.click(screen.getByTestId("comandas-display-view-toggle"));
    fireEvent.click(await waitFor(() => screen.getByTestId("comandas-view-b")));
    await waitFor(() => expect(router.syncViewParam).toHaveBeenLastCalledWith("b"));
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 3", "Comanda 2"]));
  });

  it("saves the current view as a new one through the save dialog", async () => {
    const { persistence } = renderTable();
    await openDisplayPanel();
    fireEvent.click(screen.getByTestId("comandas-display-tab-sort"));
    fireEvent.click(screen.getByTestId("comandas-sort-field-total"));
    fireEvent.click(screen.getByTestId("comandas-sort-dir-desc"));
    fireEvent.click(await waitFor(() => screen.getByTestId("comandas-display-save-as")));
    await waitFor(() => expect(screen.getByTestId("comandas-views-save-name")).toBeTruthy());
    enterText("comandas-views-save-name", "Maiores");
    fireEvent.click(screen.getByTestId("comandas-views-save-submit"));
    await waitFor(() =>
      expect(persistence.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Maiores",
          state: expect.objectContaining({ sortBy: [{ id: "total", dir: "desc" }] }),
        }),
      ),
    );
  });
});
