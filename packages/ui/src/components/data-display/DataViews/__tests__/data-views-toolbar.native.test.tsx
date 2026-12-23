import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { layOut, type LaidOut } from "../../../../platform/__tests__/laid-out";
import type { InlineLevel } from "../../../../platform/inline-level";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import {
  DataViewsExportMenu,
  type DataViewExportRequest,
  GridToolbar,
  ScopeTabsSlot,
  ShellToolbar,
} from "../data-views-core.native";
import { LAYOUT_STORAGE_KEY } from "../data-views-layout.core";
import { DataViewsLayoutProvider } from "../data-views-layout-context.native";
import type { DataViewQuery } from "../data-views-types";
import type { DataViewsController } from "../use-data-views-state.core";

/** FUT-7938 part 2: the native Exportar menu, the toolbar band, the shell's forwarding and the scope slot. */

type Row = { id: string; name: string };
const copy = PT_BR_DATA_VIEWS_COPY;
const QUERY = { page: 2, pageSize: 25, search: "maria" } as unknown as DataViewQuery;

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 1280, height: 800 }, { width: 260, height: 200 });
});
afterEach(() => layout.undo());

function Host({ children, layoutValue }: { children: React.ReactNode; layoutValue?: string }): React.JSX.Element {
  const store = memoryStorage();
  if (layoutValue) store.setItem(LAYOUT_STORAGE_KEY, layoutValue);
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={copy}>
        <StorageProvider binding={store}>
          <DataViewsLayoutProvider canUseCards canUseBoard>
            {children}
          </DataViewsLayoutProvider>
        </StorageProvider>
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

function controller(overrides: Partial<DataViewsController<Row>> = {}): DataViewsController<Row> {
  return {
    resolvedSortFields: [{ value: "name", label: "Nome" }],
    activeSortField: "name",
    activeSortOrder: "asc",
    hideableColumns: [
      { id: "name", label: "Nome" },
      { id: "total", label: "Total" },
    ],
    columnOrder: ["name", "total"],
    state: { visibleColumns: ["name"] },
    patch: vi.fn(),
    toggleColumn: vi.fn(),
    selectedIds: new Set<string>(),
    selectedRows: [],
    selectAll: vi.fn(),
    clearSelection: vi.fn(),
    filterOpen: false,
    setFilterOpen: vi.fn(),
    activeFilterCount: 2,
    matched: [{ id: "1", name: "a" }],
    serverMode: true,
    serverTotalCount: 40,
    currentQuery: QUERY,
    ...overrides,
  } as unknown as DataViewsController<Row>;
}

describe("DataViewsExportMenu (native)", () => {
  it("states what it will export, then hands the host the whole filtered query in the chosen format", async () => {
    const onExport = vi.fn<(request: DataViewExportRequest) => Promise<void>>(() => Promise.resolve());
    render(
      <Host>
        <DataViewsExportMenu
          config={{ onExport, formats: ["csv", "xlsx"] }}
          query={QUERY}
          totalCount={40}
          selectedIds={[]}
          columns={[{ id: "name", label: "Nome" }]}
          testIdPrefix="lista"
        />
      </Host>,
    );
    expect(screen.getByTestId("lista-export-trigger")).toHaveAttribute("aria-label", copy.export.trigger);
    fireEvent.click(screen.getByTestId("lista-export-trigger"));
    await waitFor(() => expect(screen.getByTestId("lista-export-panel")).toBeTruthy());
    expect(screen.getByTestId("lista-export-scope")).toHaveTextContent(copy.export.scopeLine(0, 40));
    expect(screen.getAllByTestId(/^lista-export-(csv|xlsx|json)$/)).toHaveLength(2);
    fireEvent.click(screen.getByTestId("lista-export-csv"));
    await waitFor(() => expect(onExport).toHaveBeenCalledTimes(1));
    expect(onExport.mock.calls[0]?.[0]).toEqual({
      format: "csv",
      query: { ...QUERY, page: 1, pageSize: 40 },
      selectedIds: undefined,
      columns: [{ id: "name", label: "Nome" }],
    });
    expect((DataViewsExportMenu as InlineLevel).inlineLevel).toBe(true);
  });

  it("holds the trigger busy until the host's export settles", async () => {
    const settle = { finish: (): void => undefined };
    const onExport = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          settle.finish = resolve;
        }),
    );
    render(
      <Host>
        <DataViewsExportMenu
          config={{ onExport }}
          query={QUERY}
          totalCount={3}
          selectedIds={[7]}
          columns={[]}
          testIdPrefix="lista"
        />
      </Host>,
    );
    fireEvent.click(screen.getByTestId("lista-export-trigger"));
    fireEvent.click(await screen.findByTestId("lista-export-json"));
    await waitFor(() => expect(screen.getByTestId("lista-export-trigger")).toHaveAttribute("aria-disabled", "true"));
    expect(onExport).toHaveBeenCalledWith(expect.objectContaining({ format: "json", selectedIds: [7] }));
    await act(async () => settle.finish());
    await waitFor(() =>
      expect(screen.getByTestId("lista-export-trigger")).not.toHaveAttribute("aria-disabled", "true"),
    );
  });

  it("reopens with its error line when the host's export fails, and leaves no rejection unhandled", async () => {
    const onExport = vi.fn(() => Promise.reject(new Error("falhou")));
    render(
      <Host>
        <DataViewsExportMenu
          config={{ onExport }}
          query={QUERY}
          totalCount={3}
          selectedIds={[]}
          columns={[]}
          testIdPrefix="lista"
        />
      </Host>,
    );
    fireEvent.click(screen.getByTestId("lista-export-trigger"));
    fireEvent.click(await screen.findByTestId("lista-export-csv"));
    await waitFor(() => expect(screen.getByTestId("lista-export-error")).toHaveTextContent(copy.export.failed));
    expect(screen.getByTestId("lista-export-error")).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("lista-export-trigger")).not.toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("lista-export-csv")).toBeTruthy();
  });
});

describe("GridToolbar and ShellToolbar (native)", () => {
  it("draws the counter, Exibir, Exportar and the funnel from the controller", () => {
    const c = controller();
    render(
      <Host>
        <ShellToolbar c={c} rows={[]} testIdPrefix="lista" showInline={false} exportConfig={{ onExport: vi.fn() }} />
      </Host>,
    );
    expect(screen.getByTestId("lista-toolbar")).toBeTruthy();
    expect(screen.getByTestId("lista-counter")).toHaveTextContent("1 de 40");
    expect(screen.getByTestId("lista-display-trigger")).toBeTruthy();
    expect(screen.getByTestId("lista-export-trigger")).toBeTruthy();
    fireEvent.click(screen.getByTestId("lista-filters-toggle"));
    expect(c.setFilterOpen).toHaveBeenCalledWith(true);
    expect((ShellToolbar as InlineLevel).inlineLevel).toBe(false);
    expect((GridToolbar as InlineLevel).inlineLevel).toBe(false);
  });

  it("drops the counter, Exportar and the funnel when the host asks it to", () => {
    render(
      <Host>
        <ShellToolbar c={controller()} rows={[]} testIdPrefix="lista" showInline counterHidden />
      </Host>,
    );
    expect(screen.getByTestId("lista-display-trigger")).toBeTruthy();
    expect(screen.queryAllByTestId(/^lista-(counter|export-trigger|filters-toggle)$/)).toHaveLength(0);
  });

  it("counts the page's rows when the list is not server-driven", () => {
    render(
      <Host>
        <ShellToolbar
          c={controller({ serverMode: false })}
          rows={[
            { id: "1", name: "a" },
            { id: "2", name: "b" },
          ]}
          testIdPrefix="lista"
          showInline
        />
      </Host>,
    );
    expect(screen.getByTestId("lista-counter")).toHaveTextContent("1 de 2");
  });
});

describe("ScopeTabsSlot (native)", () => {
  const scopes = [
    { id: "all", label: "Todos" },
    { id: "late", label: "Atrasados" },
  ];

  it("draws the scope tabs, and none when a board grouped by the same field shows that partition", () => {
    const { unmount } = render(
      <Host>
        <ScopeTabsSlot scopes={scopes} scopeFieldId="status" onChange={vi.fn()} testIdPrefix="lista" />
      </Host>,
    );
    expect(screen.getByTestId("lista-scope-late")).toBeTruthy();
    unmount();
    render(
      <Host layoutValue="board">
        <ScopeTabsSlot
          scopes={scopes}
          scopeFieldId="status"
          board={{ groupBy: "status" }}
          onChange={vi.fn()}
          testIdPrefix="lista"
        />
      </Host>,
    );
    expect(screen.queryAllByTestId(/^lista-scope/)).toHaveLength(0);
    expect((ScopeTabsSlot as InlineLevel).inlineLevel).toBe(false);
  });
});
