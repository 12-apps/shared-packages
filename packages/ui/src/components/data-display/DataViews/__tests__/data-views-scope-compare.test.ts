import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { useTableBaseController, type DataViewsTableBaseProps } from "../data-views-table-base.core";
import type { DataViewQuery, DataViewState, FilterFieldConfig } from "../data-views-types";

/**
 * Two states are compared by what they READ as on a table with a bound pill
 * (FUT-8568): the unsaved-changes flag and the URL echo, in the controller web
 * and native share.
 */

type Row = Record<string, unknown>;

const SITUACAO: FilterFieldConfig<Row> = {
  id: "situacao",
  label: "Situação",
  options: [
    { value: "wait", label: "Aguardando" },
    { value: "prep", label: "Preparando" },
  ],
};
const BOUND: FilterFieldConfig<Row> = { ...SITUACAO, bindsScopes: true };

const state = (over: Partial<DataViewState> = {}): DataViewState => ({
  search: "",
  pills: {},
  ranges: {},
  sortBy: [],
  visibleColumns: ["pedido"],
  ...over,
});

const done = async (): Promise<{ ok: true }> => ({ ok: true });

function controller(field: FilterFieldConfig<Row>, initialState?: DataViewState) {
  const props: DataViewsTableBaseProps<Row> = {
    persistence: { create: done, update: done, remove: done },
    router: { syncViewParam: vi.fn(), refresh: vi.fn() },
    rows: [],
    columns: [{ id: "pedido", header: "Pedido", accessor: "pedido" }],
    fields: [field],
    getRowId: () => "1",
    views: [],
    initialState,
    scopes: [
      { id: "all", label: "Todos" },
      { id: "wait", label: "Aguardando" },
      { id: "prep", label: "Em preparo" },
    ],
    server: { totalCount: 0, page: 1, pageSize: 25, onQueryChange: vi.fn() },
  };
  return renderHook((seed: DataViewState | undefined) => useTableBaseController<Row>({ ...props, initialState: seed }), {
    initialProps: initialState,
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(DataViewsCopyProvider, { copy: PT_BR_DATA_VIEWS_COPY, children }),
  });
}

/** Dirty after each state the grid emits, the first being the baseline. */
function dirtyAfter(field: FilterFieldConfig<Row>, ...states: DataViewState[]): boolean[] {
  const { result } = controller(field);
  return states.map((next) => {
    act(() => result.current.noteState(next));
    return result.current.displayView.dirty;
  });
}

describe("unsaved changes on a table with a bound pill", () => {
  it.each<[string, DataViewState, DataViewState]>([
    ["the first scope's id", state({ scope: "all" }), state()],
    ["the pill's own old key", state({ pills: { situacao: ["wait"] } }), state()],
    ["a scope that is gone", state({ scopes: ["archived", "wait"] }), state({ scope: "wait" })],
  ])("a view holding %s is clean again once the change is undone", (_name, saved, undone) => {
    expect(dirtyAfter(BOUND, saved, state({ scopes: ["wait", "prep"] }), undone)).toEqual([false, true, false]);
  });

  it("a table with no bound pill still compares what it stored", () => {
    expect(dirtyAfter(SITUACAO, state({ scope: "all" }), state(), state({ scope: "all" }))).toEqual([false, true, false]);
    expect(dirtyAfter(SITUACAO, state({ pills: { situacao: ["wait"] } }), state())).toEqual([false, true]);
  });
});

describe("the URL echo on a table with a bound pill", () => {
  const query = (scopes: string[]): DataViewQuery => ({ search: "", pills: {}, ranges: {}, sortBy: [], scopes, page: 1, pageSize: 25 });

  it("knows its own query from a host that reads an empty address as the first scope", () => {
    const { result, rerender } = controller(BOUND, state({ scopes: ["wait"] }));
    const before = result.current.syncState;
    act(() => result.current.server?.onQueryChange(query([])));
    rerender(state({ scope: "all" }));
    expect(result.current.syncState).toBe(before);
    rerender(state({ scopes: ["prep"] }));
    expect(result.current.syncState).toMatchObject({ scopes: ["prep"] });
  });
});
