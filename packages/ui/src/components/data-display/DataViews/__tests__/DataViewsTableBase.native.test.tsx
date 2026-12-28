import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { layOut, type LaidOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { Text } from "../../../typography/Text/Text.native";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import {
  DataViewsCopyProvider,
  DataViewsTableBase,
  type DataViewsTableBaseProps,
} from "../index.native";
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

const FECHADAS: QuickFilterConfig = {
  id: "fechadas",
  label: "Fechadas",
  fieldId: "situacao",
  value: "fechada",
};

const COLUMNS: DataViewColumn<Row>[] = [
  { id: "pedido", header: "Comanda", accessor: "pedido", searchable: true },
  { id: "total", header: "Total", accessor: "total" },
];

const VIEWS: SavedViewSummary[] = [
  {
    id: "a",
    name: "Abertas",
    description: null,
    state: {
      search: "",
      pills: {},
      ranges: {},
      sortBy: [],
      visibleColumns: ["pedido", "total"],
    },
    shared: false,
    pinned: false,
    isDefault: true,
    isOwner: true,
  },
  {
    id: "b",
    name: "Caras",
    description: null,
    state: {
      search: "",
      pills: {},
      ranges: {},
      sortBy: [{ id: "total", dir: "desc" }],
      visibleColumns: ["pedido", "total"],
    },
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

function wiring(overrides: Partial<DataViewPersistence> = {}): {
  persistence: DataViewPersistence;
  router: DataViewRouter;
} {
  return {
    persistence: {
      create: vi.fn(async () => ({ ok: true as const })),
      update: vi.fn(async () => ({ ok: true as const })),
      remove: vi.fn(async () => ({ ok: true as const })),
      ...overrides,
    },
    router: { syncViewParam: vi.fn(), refresh: vi.fn() },
  };
}

function renderTable(
  props: Partial<DataViewsTableBaseProps<Row>> = {},
  persistence: Partial<DataViewPersistence> = {},
): ReturnType<typeof wiring> {
  const wired = wiring(persistence);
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
  return screen
    .getAllByText(/^Comanda \d$/)
    .map((node) => node.textContent ?? "");
}

async function openDisplayPanel(): Promise<HTMLElement> {
  fireEvent.click(screen.getByTestId("comandas-display-trigger"));
  return waitFor(() => screen.getByTestId("comandas-display-panel"));
}

/** Opens the "⋮" actions of saved view `id` from the display panel's view list. */
async function openViewActions(id: string): Promise<void> {
  await openDisplayPanel();
  fireEvent.click(screen.getByTestId("comandas-display-view-toggle"));
  fireEvent.click(
    await waitFor(() => screen.getByTestId(`comandas-view-${id}-menu`)),
  );
  await waitFor(() => screen.getByTestId("comandas-view-actions"));
}

/** Sorts by total, highest first, from the display panel (opened here). */
async function sortByTotalDesc(): Promise<void> {
  await openDisplayPanel();
  fireEvent.click(screen.getByTestId("comandas-display-tab-sort"));
  fireEvent.click(screen.getByTestId("comandas-sort-field-total"));
  fireEvent.click(screen.getByTestId("comandas-sort-dir-desc"));
}

function enterText(testId: string, value: string): void {
  const node = screen.getByTestId(testId);
  const field =
    node.tagName === "INPUT" || node.tagName === "TEXTAREA"
      ? node
      : node.querySelector("input, textarea");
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
    fireEvent.click(
      await waitFor(() => screen.getByTestId("comandas-search-all-collapsed")),
    );
    enterText("comandas-search-all", "Comanda 2");
    // The box commits after its debounce (`SEARCH_DEBOUNCE_MS`), as the web's does.
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 2"]), {
      timeout: 3000,
    });
  });

  it("filters the rows by a quick chip on the bar, and back", async () => {
    renderTable({
      inlineFilters: true,
      fields: [SITUACAO],
      quickFilters: [FECHADAS],
    });
    fireEvent.click(screen.getByTestId("comandas-quick-fechadas"));
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 2"]));
    fireEvent.click(screen.getByTestId("comandas-quick-fechadas"));
    await waitFor(() =>
      expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 2", "Comanda 3"]),
    );
  });

  it("sorts the rows from the display panel's sort tab", async () => {
    renderTable();
    await openDisplayPanel();
    fireEvent.click(screen.getByTestId("comandas-display-tab-sort"));
    fireEvent.click(screen.getByTestId("comandas-sort-field-total"));
    fireEvent.click(screen.getByTestId("comandas-sort-dir-asc"));
    await waitFor(() =>
      expect(drawnOrder()).toEqual(["Comanda 2", "Comanda 3", "Comanda 1"]),
    );
  });

  it("asks the server for the next page through the pagination", async () => {
    const onQueryChange = vi.fn();
    const server: DataViewServer = {
      totalCount: 60,
      page: 1,
      pageSize: 20,
      onQueryChange,
    };
    renderTable({ server });
    fireEvent.click(screen.getByTestId("comandas-pagination-next"));
    await waitFor(() =>
      expect(onQueryChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
      ),
    );
  });

  it("hands the selected rows to the bulk actions", async () => {
    renderTable({
      selectable: true,
      bulkActions: (selected) => (
        <Text testID="comandas-bulk">
          {selected.map((row) => row.pedido).join(", ")}
        </Text>
      ),
    });
    const boxes = within(screen.getByTestId("comandas")).getAllByRole(
      "checkbox",
    );
    // The first box is the header's select-all; the next is the first row's.
    fireEvent.click(boxes[1] as HTMLElement);
    await waitFor(() =>
      expect(screen.getByTestId("comandas-bulk")).toHaveTextContent(
        "Comanda 1",
      ),
    );
  });

  it("names the bulk bar's clear button after the selection, and pressing it keeps the filter (FUT-9037)", async () => {
    renderTable({
      selectable: true,
      inlineFilters: true,
      fields: [SITUACAO],
      quickFilters: [
        { id: "abertas", label: "Abertas", fieldId: "situacao", value: "aberta" },
      ],
      bulkActions: (selected) => (
        <Text testID="comandas-bulk">{`${selected.length}`}</Text>
      ),
    });
    fireEvent.click(screen.getByTestId("comandas-quick-abertas"));
    await waitFor(() =>
      expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 3"]),
    );
    const boxes = within(screen.getByTestId("comandas")).getAllByRole(
      "checkbox",
    );
    // The first box is the header's select-all; the next two are the rows'.
    fireEvent.click(boxes[1] as HTMLElement);
    fireEvent.click(boxes[2] as HTMLElement);
    await waitFor(() =>
      expect(screen.getByTestId("comandas-bulk")).toHaveTextContent("2"),
    );
    const clear = screen.getByTestId("comandas-clear-all");
    expect(clear).toHaveTextContent(copy.selection.clearSelection);
    expect(clear).not.toHaveTextContent(copy.filters.clearAll);
    fireEvent.click(clear);
    await waitFor(() =>
      expect(screen.queryByTestId("comandas-bulk")).toBeNull(),
    );
    // It cleared the selection, not the filters: the quick filter still holds the list.
    expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 3"]);
  });

  it("switches to another saved view and tells the router", async () => {
    const { router } = renderTable();
    await openDisplayPanel();
    fireEvent.click(screen.getByTestId("comandas-display-view-toggle"));
    fireEvent.click(await waitFor(() => screen.getByTestId("comandas-view-b")));
    await waitFor(() =>
      expect(router.syncViewParam).toHaveBeenLastCalledWith("b"),
    );
    await waitFor(() =>
      expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 3", "Comanda 2"]),
    );
  });

  it("saves the current view as a new one through the save dialog", async () => {
    const { persistence } = renderTable();
    await openDisplayPanel();
    fireEvent.click(screen.getByTestId("comandas-display-tab-sort"));
    fireEvent.click(screen.getByTestId("comandas-sort-field-total"));
    fireEvent.click(screen.getByTestId("comandas-sort-dir-desc"));
    fireEvent.click(
      await waitFor(() => screen.getByTestId("comandas-display-save-as")),
    );
    await waitFor(() =>
      expect(screen.getByTestId("comandas-views-save-name")).toBeTruthy(),
    );
    enterText("comandas-views-save-name", "Maiores");
    fireEvent.click(screen.getByTestId("comandas-views-save-submit"));
    await waitFor(() =>
      expect(persistence.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Maiores",
          state: expect.objectContaining({
            sortBy: [{ id: "total", dir: "desc" }],
          }),
        }),
      ),
    );
  });

  it("clears every filter with the bar's Limpar, through the shared filter core", async () => {
    renderTable({
      inlineFilters: true,
      fields: [SITUACAO],
      quickFilters: [FECHADAS],
    });
    fireEvent.click(screen.getByTestId("comandas-quick-fechadas"));
    await waitFor(() => expect(drawnOrder()).toEqual(["Comanda 2"]));
    fireEvent.click(
      await waitFor(() => screen.getByTestId("comandas-clear-all")),
    );
    await waitFor(() =>
      expect(drawnOrder()).toEqual(["Comanda 1", "Comanda 2", "Comanda 3"]),
    );
  });

  it("marks the view unsaved after a sort change, and updates it with that sort", async () => {
    const { persistence } = renderTable();
    await openDisplayPanel();
    expect(screen.getByTestId("comandas-display-save")).toBeDisabled();
    fireEvent.click(screen.getByTestId("comandas-display-tab-sort"));
    fireEvent.click(screen.getByTestId("comandas-sort-field-total"));
    fireEvent.click(screen.getByTestId("comandas-sort-dir-desc"));
    await waitFor(() =>
      expect(screen.getByTestId("comandas-display-dirty")).toBeTruthy(),
    );
    expect(screen.getByTestId("comandas-display-save")).toBeEnabled();
    fireEvent.click(screen.getByTestId("comandas-display-save"));
    await waitFor(() =>
      expect(screen.getByTestId("comandas-views-save-name")).toBeTruthy(),
    );
    const name = screen.getByTestId("comandas-views-save-name");
    expect(
      (name.tagName === "INPUT"
        ? name
        : name.querySelector("input")) as HTMLInputElement,
    ).toHaveValue("Abertas");
    fireEvent.click(screen.getByTestId("comandas-views-save-submit"));
    await waitFor(() =>
      expect(persistence.update).toHaveBeenCalledWith(
        "a",
        expect.objectContaining({
          state: expect.objectContaining({
            sortBy: [{ id: "total", dir: "desc" }],
          }),
        }),
      ),
    );
  });

  it("previews under Atualizar visão the changed sort it is about to save", async () => {
    // F35: the dialog previewed the view's stored state while the save sent
    // the live one, so a changed sort read "Nada foi alterado".
    renderTable();
    await sortByTotalDesc();
    await waitFor(() =>
      expect(screen.getByTestId("comandas-display-save")).toBeEnabled(),
    );
    fireEvent.click(screen.getByTestId("comandas-display-save"));
    const modal = await waitFor(() =>
      screen.getByTestId("comandas-views-save-modal"),
    );
    expect(modal).toHaveTextContent("Total (decrescente)");
    expect(modal).not.toHaveTextContent(copy.saveView.previewUnchanged);
  });

  it("carries a layout switch into the view it saves", async () => {
    const { persistence } = renderTable({
      renderListRow: (row) => <Text>{row.pedido}</Text>,
    });
    await openDisplayPanel();
    fireEvent.click(screen.getByTestId("comandas-display-tab-display"));
    fireEvent.click(screen.getByTestId("comandas-layout-list"));
    if (!screen.queryByTestId("comandas-display-panel"))
      await openDisplayPanel();
    await waitFor(() =>
      expect(screen.getByTestId("comandas-display-dirty")).toBeTruthy(),
    );
    fireEvent.click(screen.getByTestId("comandas-display-save-as"));
    await waitFor(() =>
      expect(screen.getByTestId("comandas-views-save-name")).toBeTruthy(),
    );
    enterText("comandas-views-save-name", "Em lista");
    fireEvent.click(screen.getByTestId("comandas-views-save-submit"));
    await waitFor(() =>
      expect(persistence.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Em lista",
          state: expect.objectContaining({ layout: "list" }),
        }),
      ),
    );
  });

  it("keeps the save dialog open with the host's reason when the save is refused", async () => {
    const { persistence } = renderTable(
      {},
      {
        create: vi.fn(async () => ({
          ok: false as const,
          error: "Nome em uso",
        })),
      },
    );
    await sortByTotalDesc();
    fireEvent.click(
      await waitFor(() => screen.getByTestId("comandas-display-save-as")),
    );
    await waitFor(() =>
      expect(screen.getByTestId("comandas-views-save-name")).toBeTruthy(),
    );
    enterText("comandas-views-save-name", "Caras");
    fireEvent.click(screen.getByTestId("comandas-views-save-submit"));
    await waitFor(() =>
      expect(screen.getByTestId("comandas-views-save-error")).toHaveTextContent(
        "Nome em uso",
      ),
    );
    expect(persistence.create).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("comandas-views-save-name")).toBeTruthy();
  });

  it("edits a saved view from its actions and sends the new name", async () => {
    const { persistence } = renderTable();
    await openViewActions("b");
    fireEvent.click(screen.getByTestId("comandas-view-action-edit"));
    await waitFor(() =>
      expect(screen.getByTestId("comandas-views-save-name")).toBeTruthy(),
    );
    enterText("comandas-views-save-name", "Mais caras");
    fireEvent.click(screen.getByTestId("comandas-views-save-submit"));
    await waitFor(() =>
      expect(persistence.update).toHaveBeenCalledWith(
        "b",
        expect.objectContaining({
          name: "Mais caras",
          state: expect.objectContaining({
            sortBy: [{ id: "total", dir: "desc" }],
          }),
        }),
      ),
    );
  });

  it("shows the host's reason when pinning a view is refused", async () => {
    const { persistence } = renderTable(
      {},
      {
        update: vi.fn(async () => ({
          ok: false as const,
          error: "Sem permissão",
        })),
      },
    );
    await openViewActions("b");
    fireEvent.click(screen.getByTestId("comandas-view-action-pin"));
    await waitFor(() =>
      expect(persistence.update).toHaveBeenCalledWith(
        "b",
        expect.objectContaining({ pinned: true }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByTestId("comandas-views-mutation-error"),
      ).toHaveTextContent("Sem permissão"),
    );
  });

  it("deletes a saved view only after the confirmation, and refreshes", async () => {
    const { persistence, router } = renderTable();
    await openViewActions("b");
    fireEvent.click(screen.getByTestId("comandas-view-action-delete"));
    const confirm = await waitFor(() =>
      screen.getByTestId("comandas-delete-confirm"),
    );
    expect(persistence.remove).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    await waitFor(() => expect(persistence.remove).toHaveBeenCalledWith("b"));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });
});
