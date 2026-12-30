import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { layOut, type LaidOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { MultiSelectDropdown } from "../../../layout/ContentToolbar/index.native";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import { useDataViewsStateCore, type DataViewsColumnBuilders } from "../data-views-core.native";
import type { DataViewColumn, DataViewQuery, FilterFieldConfig, RangeFieldConfig } from "../data-views-types";
import { DataViewsCopyProvider, DataViewsScopeTabs, DataViewsTableBase, type ScopeConfig } from "../index.native";

/** FUT-8568 on the native renderer: the bound pill and the strip with no tab lit. */

interface Row extends Record<string, unknown> {
  id: string;
  pedido: string;
}

const ROWS: Row[] = [{ id: "1", pedido: "Pedido 1" }];
const COLUMNS: DataViewColumn<Row>[] = [{ id: "pedido", header: "Pedido", accessor: "pedido", searchable: true }];
const SCOPES: ScopeConfig[] = [
  { id: "all", label: "Todos" },
  { id: "wait", label: "Aguardando pgto" },
  { id: "prep", label: "Em preparo" },
];
const SITUACAO: FilterFieldConfig<Row> = {
  id: "situacao",
  label: "Situação",
  bindsScopes: true,
  options: [
    { value: "wait", label: "Aguardando" },
    { value: "prep", label: "Preparando" },
  ],
};

const PAGAMENTO: FilterFieldConfig<Row> = {
  id: "pagamento",
  label: "Pagamento",
  options: [
    { value: "pago", label: "Pago" },
    { value: "aberto", label: "Em aberto" },
  ],
};
const VALOR: RangeFieldConfig<Row> = { id: "total", label: "Valor", accessor: () => 1, unit: "R$" };

let layout: LaidOut;
afterEach(() => layout.undo());

function Providers({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <StorageProvider binding={memoryStorage()}>{children}</StorageProvider>
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

interface Drawn {
  fields?: FilterFieldConfig<Row>[];
  pills?: Record<string, string[]>;
}

function table(
  onQueryChange: (query: DataViewQuery) => void,
  scopes?: string[],
  { fields = [SITUACAO], pills = {} }: Drawn = {},
): React.JSX.Element {
  return (
    <Providers>
      <DataViewsTableBase<Row>
        persistence={{
          create: vi.fn(async () => ({ ok: true as const })),
          update: vi.fn(async () => ({ ok: true as const })),
          remove: vi.fn(async () => ({ ok: true as const })),
        }}
        router={{ syncViewParam: vi.fn(), refresh: vi.fn() }}
        rows={ROWS}
        columns={COLUMNS}
        fields={fields}
        rangeFields={[VALOR]}
        getRowId={(row) => row.id}
        views={[]}
        initialState={{ search: "", pills, ranges: {}, sortBy: [], visibleColumns: ["pedido"], scopes }}
        dataTestId="pedidos"
        testIdPrefix="pedidos"
        inlineFilters
        scopes={SCOPES}
        scopeFieldId="situacao"
        server={{ totalCount: 1, page: 1, pageSize: 25, scopeCounts: { all: 9, wait: 7, prep: 2 }, onQueryChange }}
      />
    </Providers>
  );
}

const lit = (): string[] =>
  screen.getAllByRole("tab").filter((el) => el.getAttribute("aria-selected") === "true").map((el) => el.id);

describe("a pill bound to the scopes (native)", () => {
  beforeEach(() => {
    layout = layOut({ width: 1280, height: 800 }, { width: 1280, height: 600 });
  });

  it("two scopes light no tab and the pill names both; a tab replaces them", async () => {
    const queries: DataViewQuery[] = [];
    render(table((query) => queries.push(query), ["wait", "prep"]));
    expect(lit()).toEqual([]);
    expect(screen.getByTestId("pedidos-filter-situacao")).toHaveTextContent("Situação: Aguardando, Preparando");
    expect(screen.getByTestId("pedidos-scope-count-wait")).toHaveTextContent("7");

    fireEvent.click(screen.getByTestId("pedidos-scope-prep"));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-prep"]));
    expect(screen.getByTestId("pedidos-filter-situacao")).toHaveTextContent("Situação: Preparando");
    expect(queries.map((query) => query.scopes)).toEqual([["prep"]]);
  });

  it("Limpar lights the first tab again", async () => {
    const queries: DataViewQuery[] = [];
    render(table((query) => queries.push(query), ["wait", "prep"]));
    fireEvent.click(screen.getByTestId("pedidos-clear-all"));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-all"]));
    expect(queries.map((query) => query.scopes)).toEqual([[]]);
  });
});

describe("DataViewsScopeTabs (native), no tab lit", () => {
  beforeEach(() => {
    layout = layOut({ width: 390, height: 844 }, { width: 390, height: 800 });
  });

  it("selects none for null, keeps every tab named and pressable, and lights the first for undefined", () => {
    const onChange = vi.fn();
    const strip = (value: string | null | undefined) => (
      <Providers>
        <DataViewsScopeTabs scopes={SCOPES} value={value} onChange={onChange} testIdPrefix="dv" />
      </Providers>
    );
    const { rerender } = render(strip(null));
    expect(lit()).toEqual([]);
    expect(screen.getAllByRole("tab").map((el) => el.getAttribute("aria-selected"))).toEqual(["false", "false", "false"]);
    fireEvent.click(screen.getByRole("tab", { name: "Em preparo" }));
    expect(onChange).toHaveBeenLastCalledWith("prep");
    rerender(strip(undefined));
    expect(lit()).toEqual(["dv-scope-tab-all"]);
  });
});

describe("a pill that names its selection (native)", () => {
  beforeEach(() => {
    layout = layOut({ width: 390, height: 844 }, { width: 390, height: 800 });
  });

  it("past two picks counts the rest, and its accessible name says them all", () => {
    const options = ["A", "B", "C"].map((label) => ({ value: label, label }));
    const pill = (picked: string[]) => (
      <Providers>
        <MultiSelectDropdown
          label="Situação"
          options={options}
          selected={new Set(picked)}
          onToggle={vi.fn()}
          onClear={vi.fn()}
          clearLabel="Limpar"
          clearText="Limpar"
          extraOptionsHeading="Outros"
          layout="pill"
          namesSelection
          data-testid="pill"
        />
      </Providers>
    );
    const { rerender } = render(pill(["A", "B", "C"]));
    expect(screen.getByTestId("pill")).toHaveTextContent("Situação: A, B (+1)");
    expect(screen.getByTestId("pill")).toHaveAttribute("aria-label", "Situação: A, B, C");
    rerender(pill(["A", "B"]));
    expect(screen.getByTestId("pill")).not.toHaveAttribute("aria-label");
  });
});

describe("a bound pill while its menu is open (native)", () => {
  beforeEach(() => {
    layout = layOut({ width: 1280, height: 800 }, { width: 1280, height: 600 });
  });

  it("keeps the text it opened with, says the picks at once, and draws them on close", async () => {
    render(table(vi.fn()));
    const pill = (): HTMLElement => screen.getByTestId("pedidos-filter-situacao");
    fireEvent.click(pill());
    fireEvent.click(await screen.findByText("Aguardando"));
    expect(pill()).toHaveTextContent(/^Situação$/);
    expect(pill()).toHaveAttribute("aria-label", "Situação: Aguardando");
    // The cross would widen it too.
    const cross = PT_BR_DATA_VIEWS_COPY.filters.clearRange("Situação");
    await waitFor(() => expect(screen.queryByLabelText(cross)).toBeNull());
    fireEvent.click(screen.getByText("Preparando"));
    expect(pill()).toHaveTextContent(/^Situação$/);
    fireEvent.click(screen.getByTestId("pedidos-filter-situacao-backdrop"));
    await waitFor(() => expect(pill()).toHaveTextContent("Situação: Aguardando, Preparando"));
    expect(pill()).not.toHaveAttribute("aria-label");
    expect(screen.getByLabelText(cross)).toBeInTheDocument();
  });
});

describe("the other controls of a bar with a bound pill (native)", () => {
  beforeEach(() => {
    layout = layOut({ width: 1280, height: 800 }, { width: 1280, height: 600 });
  });
  const paid = (): HTMLElement => screen.getByTestId("pedidos-filter-pagamento");
  const valor = (): HTMLElement => screen.getByTestId("pedidos-range-total");
  const cross = PT_BR_DATA_VIEWS_COPY.filters.clearRange;

  it("keeps the count and the cross a counting pill opened with, and says the new count", async () => {
    render(table(vi.fn(), [], { fields: [SITUACAO, PAGAMENTO], pills: { pagamento: ["pago", "aberto"] } }));
    fireEvent.click(paid());
    fireEvent.click(await screen.findByText("Pago"));
    expect(paid()).toHaveTextContent("Pagamento (2)");
    expect(paid()).toHaveAttribute("aria-label", "Pagamento (1)");
    fireEvent.click(screen.getByText("Em aberto"));
    expect(paid()).toHaveTextContent("Pagamento (2)");
    expect(screen.getByLabelText(cross("Pagamento"))).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("pedidos-filter-pagamento-backdrop"));
    await waitFor(() => expect(paid()).toHaveTextContent(/^Pagamento$/));
    expect(paid()).not.toHaveAttribute("aria-label");
  });

  it("keeps a range pill's text while its panel is open, and draws the window on close", async () => {
    render(table(vi.fn()));
    fireEvent.click(valor());
    fireEvent.change(screen.getByTestId("pedidos-range-total-min"), { target: { value: "10" } });
    await waitFor(() => expect(valor()).toHaveAttribute("aria-label", "Valor: ≥ R$ 10"));
    expect(valor()).toHaveTextContent(/^Valor$/);
    await waitFor(() => expect(screen.queryByTestId("pedidos-range-total-clear-inline")).toBeNull());
    // An outside tap: the panel wants the whole press, not its click alone.
    const outside = screen.getByTestId("pedidos-range-total-popover-backdrop");
    fireEvent.mouseDown(outside);
    fireEvent.mouseUp(outside);
    fireEvent.click(outside);
    await waitFor(() => expect(valor()).toHaveTextContent("Valor: ≥ R$ 10"));
    expect(valor()).not.toHaveAttribute("aria-label");
  });

  it("changes nothing on a bar with no bound pill", async () => {
    render(table(vi.fn(), [], { fields: [PAGAMENTO] }));
    fireEvent.click(paid());
    fireEvent.click(await screen.findByText("Pago"));
    expect(paid()).toHaveTextContent("Pagamento (1)");
    expect(paid()).not.toHaveAttribute("aria-label");
  });
});

describe("useDataViewsStateCore with a bound pill (native)", () => {
  beforeEach(() => {
    layout = layOut({ width: 390, height: 844 }, { width: 390, height: 800 });
  });

  it("shows the picks as that pill's selection, and writes the pill to the scopes", () => {
    const builders: DataViewsColumnBuilders = {
      actionsColumn: () => ({ id: "__actions", header: "", cell: () => null }),
      gridColumns: (cols) => cols,
    };
    const onStateChange = vi.fn();
    const { result } = renderHook(
      () =>
        useDataViewsStateCore<Row>(
          {
            rows: ROWS,
            columns: COLUMNS,
            fields: [SITUACAO],
            rangeFields: [],
            getRowId: (row) => row.id,
            testIdPrefix: "dv",
            onStateChange,
            scopes: SCOPES,
            server: { totalCount: 1, page: 1, pageSize: 25, onQueryChange: vi.fn() },
          },
          builders,
        ),
      { wrapper: Providers },
    );
    act(() => result.current.toggleId("1"));
    act(() => result.current.patch(({ pills }) => ({ pills: { ...pills, situacao: ["prep", "wait"] } })));
    expect(result.current.state.pills.situacao).toEqual(["wait", "prep"]);
    expect(result.current.scopeTab).toBeNull();
    expect(result.current.activeFilterCount).toBe(1);
    // Rows picked under the old scopes may be off the screen now.
    expect(result.current.selectedIds.size).toBe(0);
    // What a saved view stores: the scopes, never the pill.
    expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ pills: {}, scopes: ["wait", "prep"] }));
    expect(result.current.currentQuery).toMatchObject({ pills: {}, scopes: ["wait", "prep"] });

    act(() => result.current.setScope("all"));
    expect(result.current.scopeTab).toBe("all");
    expect(result.current.state.pills.situacao).toEqual([]);
  });
});
