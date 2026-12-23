import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import {
  DataViewsCopyProvider,
  useDataViewsStateCore,
  type DataViewsColumnBuilders,
  type UseDataViewsStateArgs,
} from "../data-views-core.native";
import type { DataViewColumn, DataViewQuery, FilterFieldConfig } from "../data-views-types";

/**
 * FUT-7929: the DataViews view state runs with no MUI and no DOM, on the
 * builders a native host hands in. These are plain builders (no drawing), so
 * every assertion is on the state the hook derives.
 */

interface Row extends Record<string, unknown> {
  id: string;
  cliente: string;
  estado: string;
  total: number;
}

const rows: Row[] = [
  { id: "1", cliente: "Bruno", estado: "pago", total: 30 },
  { id: "2", cliente: "Ana", estado: "recusado", total: 10 },
  { id: "3", cliente: "Carla", estado: "pago", total: 20 },
];

const columns: DataViewColumn<Row>[] = [
  { id: "cliente", header: "Cliente", accessor: "cliente", searchable: true },
  { id: "estado", header: "Estado", accessor: "estado" },
  { id: "total", header: "Total", accessor: "total", type: "number" },
];

const fields: FilterFieldConfig<Row>[] = [
  {
    id: "estado",
    label: "Estado",
    options: [
      { value: "pago", label: "Pago" },
      { value: "recusado", label: "Recusado" },
    ],
    accessor: (row) => row.estado,
  },
];

const builders: DataViewsColumnBuilders = {
  actionsColumn: (build) => ({ id: "__actions", header: "", hideable: false, type: "actions", cell: () => build.testIdPrefix }),
  gridColumns: (cols, visible) => cols.filter((column) => column.hideable === false || visible.includes(column.id)),
};

function wrapper({ children }: { children: ReactNode }): React.JSX.Element {
  return <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>;
}

function useState(extra: Partial<UseDataViewsStateArgs<Row>> = {}) {
  return useDataViewsStateCore<Row>(
    { rows, columns, fields, rangeFields: [], getRowId: (row) => row.id, testIdPrefix: "dv", ...extra },
    builders,
  );
}

describe("useDataViewsStateCore (native)", () => {
  it("filters by search and by a pill, and clears both", () => {
    const { result } = renderHook(() => useState(), { wrapper });
    expect(result.current.matched.map((row) => row.id)).toEqual(["1", "2", "3"]);

    act(() => result.current.patch({ search: "ana" }));
    expect(result.current.matched.map((row) => row.id)).toEqual(["2"]);

    act(() => result.current.patch({ search: "", pills: { estado: ["pago"] } }));
    expect(result.current.matched.map((row) => row.id)).toEqual(["1", "3"]);

    act(() => result.current.clearFilters());
    expect(result.current.matched).toHaveLength(3);
  });

  it("reads the active sort off the view state, the grid's to apply", () => {
    const { result } = renderHook(() => useState(), { wrapper });
    act(() => result.current.patch({ sortBy: [{ id: "total", dir: "desc" }] }));
    expect(result.current.activeSortField).toBe("total");
    expect(result.current.activeSortOrder).toBe("desc");
    // Rows are not reordered here: the grid sorts what it is given.
    expect(result.current.matched.map((row) => row.id)).toEqual(["1", "2", "3"]);
  });

  it("selects one id, every row, and none", () => {
    const { result } = renderHook(() => useState(), { wrapper });
    act(() => result.current.toggleId("2"));
    expect(result.current.selectedRows.map((row) => row.id)).toEqual(["2"]);
    act(() => result.current.selectAll());
    expect(result.current.selectedIds.size).toBe(3);
    act(() => result.current.clearSelection());
    expect(result.current.selectedRows).toEqual([]);
  });

  it("derives the columns through the host's builders, the actions column appended", () => {
    const { result } = renderHook(
      () => useState({ rowActions: [{ id: "abrir", label: "Abrir", onSelect: vi.fn() }] }),
      { wrapper },
    );
    expect(result.current.gridColumns.map((column) => column.id)).toEqual(["cliente", "estado", "total", "__actions"]);
    expect(result.current.hideableColumns.map((column) => column.id)).toEqual(["cliente", "estado", "total"]);

    act(() => result.current.toggleColumn("estado", false));
    expect(result.current.gridColumns.map((column) => column.id)).toEqual(["cliente", "total", "__actions"]);
  });

  it("selecting a scope queries the server for it from page 1 and drops the selection", () => {
    const onQueryChange = vi.fn<(query: DataViewQuery) => void>();
    const { result } = renderHook(
      () =>
        useState({
          server: { totalCount: 3, page: 1, pageSize: 25, onQueryChange },
          scopes: [
            { id: "todos", label: "Todos" },
            { id: "pagos", label: "Pagos", predicate: { estado: "pago" } },
          ],
        }),
      { wrapper },
    );
    act(() => result.current.toggleId("1"));
    onQueryChange.mockClear();

    act(() => result.current.setScope("pagos"));

    expect(result.current.state.scope).toBe("pagos");
    expect(result.current.selectedIds.size).toBe(0);
    expect(onQueryChange).toHaveBeenLastCalledWith(expect.objectContaining({ scope: "pagos", page: 1 }));
  });
});
