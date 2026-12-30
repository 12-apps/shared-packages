import { useMemo, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createTheme, ThemeProvider } from "../../../../mui/styles";
import { DataViewsScopeTabs, type ScopeConfig } from "../data-views-scopes";
import type {
  DataViewColumn,
  DataViewQuery,
  DataViewState,
  FilterFieldConfig,
  SavedViewSummary,
} from "../data-views-types";
import { DataViewsTableBase } from "../DataViewsTableBase";
import { fireEvent, render, screen, waitFor, within } from "./test-utils";

/**
 * FUT-8568: a table whose Situação pill is bound to its scopes, through the
 * public entry and a host that keeps the selection in its URL. The one-scope
 * host is compared, byte for byte, with what it sent before the ticket.
 */

interface Row extends Record<string, unknown> {
  id: string;
  pedido: string;
}

const ROWS: Row[] = [
  { id: "1", pedido: "Pedido 1" },
  { id: "2", pedido: "Pedido 2" },
];
const COLUMNS: DataViewColumn<Row>[] = [{ id: "pedido", header: "Pedido", accessor: "pedido", searchable: true }];

const SCOPES: ScopeConfig[] = [
  { id: "all", label: "Todos" },
  { id: "wait", label: "Aguardando pgto" },
  { id: "prep", label: "Em preparo" },
  { id: "cancelled", label: "Cancelados" },
];
const COUNTS = { all: 214, wait: 180, prep: 32, cancelled: 2 };

const PAGAMENTO: FilterFieldConfig<Row> = {
  id: "pagamento",
  label: "Pagamento",
  options: [
    { value: "pago", label: "Pago" },
    { value: "aberto", label: "Em aberto" },
  ],
};
const SITUACAO: FilterFieldConfig<Row> = {
  id: "situacao",
  label: "Situação",
  bindsScopes: true,
  options: [
    { value: "wait", label: "Aguardando pgto" },
    { value: "prep", label: "Em preparo" },
    { value: "cancelled", label: "Cancelado" },
  ],
};

const wiring = {
  persistence: {
    create: vi.fn(async () => ({ ok: true as const })),
    update: vi.fn(async () => ({ ok: true as const })),
    remove: vi.fn(async () => ({ ok: true as const })),
  },
  router: { syncViewParam: vi.fn(), refresh: vi.fn() },
};

/** `scope=wait,prep`, the address the first host writes; one value is today's link. */
function stateOfUrl(url: string): DataViewState {
  const ids = url === "" ? [] : url.split(",");
  return { search: "", pills: {}, ranges: {}, sortBy: [], visibleColumns: ["pedido"], scopes: ids };
}

interface HostProps {
  queries: DataViewQuery[];
  url?: string;
  fields?: FilterFieldConfig<Row>[];
  views?: SavedViewSummary[];
  viewId?: string;
  /** `false`: the host hands no `initialState`, so the saved view is all there is. */
  seeded?: boolean;
}

/** A host that writes the query to its URL and seeds the table from it. */
function Host({ queries, url: first = "", fields = [SITUACAO, PAGAMENTO], views = [], viewId, seeded = true }: HostProps): React.JSX.Element {
  const [url, setUrl] = useState(first);
  const initialState = useMemo(() => stateOfUrl(url), [url]);
  return (
    <ThemeProvider theme={createTheme()}>
      <button type="button" data-testid="back" onClick={() => setUrl(first)}>
        back
      </button>
      <output data-testid="url">{url}</output>
      <DataViewsTableBase<Row>
        {...wiring}
        rows={ROWS}
        columns={COLUMNS}
        fields={fields}
        getRowId={(row) => row.id}
        views={views}
        initialViewId={viewId}
        initialState={seeded ? initialState : undefined}
        dataTestId="pedidos"
        testIdPrefix="pedidos"
        inlineFilters
        scopes={SCOPES}
        scopeFieldId="situacao"
        rowActions={[{ id: "x", label: "X", onSelect: vi.fn() }]}
        server={{
          totalCount: 214,
          page: 1,
          pageSize: 25,
          scopeCounts: COUNTS,
          onQueryChange: (query) => {
            queries.push(query);
            setUrl((query.scopes ?? []).join(","));
          },
        }}
      />
    </ThemeProvider>
  );
}

const tab = (id: string): HTMLElement => screen.getByTestId(`pedidos-scope-${id}`);
const pill = (): HTMLElement => screen.getByTestId("pedidos-filter-situacao");
const lit = (): string[] =>
  screen.getAllByRole("tab", { hidden: true }).filter((el) => el.getAttribute("aria-selected") === "true").map((el) => el.id);
const tabStops = (): string[] =>
  screen.getAllByRole("tab", { hidden: true }).filter((el) => el.tabIndex === 0).map((el) => el.id);

/** What the host was sent, in order: each query's scopes, and each query as it goes on the wire. */
const sentScopes = (sent: DataViewQuery[]): (string[] | undefined)[] => sent.map((query) => query.scopes);
const sentBytes = (sent: DataViewQuery[]): string[] => sent.map((query) => JSON.stringify(query));

/** Opens the pill once and ticks each option in turn; the menu stays open between them. */
async function pickInPill(...labels: string[]): Promise<void> {
  fireEvent.click(pill());
  const menu = await screen.findByRole("menu");
  for (const label of labels) fireEvent.click(within(menu).getByRole("menuitem", { name: label }));
}

beforeEach(() => window.localStorage.clear());

describe("a pill bound to the scopes", () => {
  it("lights the first tab and leaves the pill bare when nothing is picked, with no query", () => {
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} />);
    expect(lit()).toEqual(["pedidos-scope-tab-all"]);
    expect(pill()).toHaveTextContent(/^Situação$/);
    expect(queries).toHaveLength(0);
  });

  it("a tab picked is the pill's one value", async () => {
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} />);
    fireEvent.click(tab("cancelled"));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-cancelled"]));
    // The pill's own word, which is not the tab's.
    expect(pill()).toHaveTextContent("Situação: Cancelado");
    expect(queries).toHaveLength(1);
    expect(queries[0]).toMatchObject({ scopes: ["cancelled"], pills: {}, page: 1 });
    expect(queries[0]).not.toHaveProperty("scope");
  });

  it("two values in the pill light no tab, keep one tab stop, and the pill names both", async () => {
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} />);
    await pickInPill("Em preparo");
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-prep"]));
    fireEvent.click(screen.getByRole("menuitem", { name: "Aguardando pgto" }));

    await waitFor(() => expect(lit()).toEqual([]));
    expect(tabStops()).toEqual(["pedidos-scope-tab-all"]);
    // The pill draws them once its menu closes (FUT-8412).
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(pill()).toHaveTextContent("Situação: Aguardando pgto, Em preparo");
    expect(sentScopes(queries)).toEqual([["prep"], ["wait", "prep"]]);
    expect(queries.every((query) => !("situacao" in query.pills))).toBe(true);
    expect(screen.getByTestId("url")).toHaveTextContent("wait,prep");
    // The server's counts, whatever is picked.
    expect(screen.getByTestId("pedidos-scope-count-wait")).toHaveTextContent("180");
    expect(screen.getByTestId("pedidos-scope-count-all")).toHaveTextContent("214");
  });

  it("a tab replaces the list, and the first tab empties it", async () => {
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} url="wait,prep" />);
    expect(lit()).toEqual([]);
    fireEvent.click(tab("prep"));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-prep"]));
    fireEvent.click(tab("all"));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-all"]));
    expect(pill()).toHaveTextContent(/^Situação$/);
    expect(sentScopes(queries)).toEqual([["prep"], []]);
  });

  it.each([
    ["Limpar", "pedidos-clear-all"],
    ["the pill's own cross", "pedidos-filter-situacao-clear"],
  ])("%s empties the list", async (_name, testId) => {
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} url="wait,prep" />);
    fireEvent.click(screen.getByTestId(testId));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-all"]));
    expect(sentScopes(queries)).toEqual([[]]);
  });

  it("the arrows still work from the tab stop when no tab is lit", async () => {
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} url="wait,prep" />);
    fireEvent.keyDown(tab("all"), { key: "ArrowRight" });
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-wait"]));
    await waitFor(() => expect(tab("wait")).toHaveFocus());
    expect(tabStops()).toEqual(["pedidos-scope-tab-wait"]);
    expect(sentScopes(queries)).toEqual([["wait"]]);
  });

  it("drops the row selection when the address changes the scopes, with no tab pressed", async () => {
    render(<Host queries={[]} url="wait,prep" />);
    fireEvent.click(tab("prep"));
    await waitFor(() => expect(pill()).toHaveTextContent("Situação: Em preparo"));
    // With rows selected the toolbar is the selection's, and the pill is not drawn.
    fireEvent.click(screen.getByLabelText("Selecionar todas as linhas"));
    await waitFor(() => expect(screen.queryByTestId("pedidos-filter-situacao")).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId("back"));
    await waitFor(() => expect(pill()).toHaveTextContent("Situação: Aguardando pgto, Em preparo"));
  });

  it("past two picks the pill counts the rest, and its accessible name says them all", () => {
    render(<Host queries={[]} url="wait,prep,cancelled" />);
    expect(pill()).toHaveTextContent("Situação: Aguardando pgto, Em preparo (+1)");
    expect(pill()).toHaveAttribute("aria-label", "Situação: Aguardando pgto, Em preparo, Cancelado");
  });

  it("follows the URL back without sending it to the host again", async () => {
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} url="wait,prep" />);
    fireEvent.click(tab("cancelled"));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-cancelled"]));
    fireEvent.click(screen.getByTestId("back"));
    await waitFor(() => expect(lit()).toEqual([]));
    expect(pill()).toHaveTextContent("Situação: Aguardando pgto, Em preparo");
    expect(queries).toHaveLength(1);
  });

  it("opens a view a one-scope host saved, and drops a scope that is gone", () => {
    const saved = (id: string, over: Partial<DataViewState>): SavedViewSummary => ({
      id,
      name: id,
      description: null,
      state: { search: "", pills: {}, ranges: {}, sortBy: [], visibleColumns: ["pedido"], ...over },
      shared: false,
      pinned: false,
      isDefault: false,
      isOwner: true,
    });
    const views = [saved("old", { scope: "prep" }), saved("gone", { scopes: ["archived", "wait"] })];
    const { unmount } = render(<Host queries={[]} views={views} viewId="old" seeded={false} />);
    expect(lit()).toEqual(["pedidos-scope-tab-prep"]);
    expect(pill()).toHaveTextContent("Situação: Em preparo");
    unmount();
    render(<Host queries={[]} views={views} viewId="gone" seeded={false} />);
    expect(lit()).toEqual(["pedidos-scope-tab-wait"]);
    expect(pill()).toHaveTextContent("Situação: Aguardando pgto");
  });

  // What a one-scope table stored: the first scope by id, or the pill's own key from before it was bound.
  it.each([
    ["the first scope's id", { scope: "all" }],
    ["the bound pill's old key", { pills: { situacao: ["wait"] } }],
  ])("a view holding %s reads saved again once the change is undone", async (_name, over) => {
    const view: SavedViewSummary = {
      id: "v",
      name: "v",
      description: null,
      state: { ...stateOfUrl(""), scopes: undefined, ...over },
      shared: false,
      pinned: false,
      isDefault: false,
      isOwner: true,
    };
    render(<Host queries={[]} views={[view]} viewId="v" seeded={false} />);
    fireEvent.click(screen.getByTestId("pedidos-display-trigger"));
    const reset = (): HTMLElement => screen.getByTestId("pedidos-display-reset");
    expect(reset()).toBeDisabled();
    fireEvent.click(tab("wait"));
    await waitFor(() => expect(reset()).toBeEnabled());
    fireEvent.click(tab("all"));
    await waitFor(() => expect(lit()).toEqual(["pedidos-scope-tab-all"]));
    await waitFor(() => expect(reset()).toBeDisabled());
  });

  it("refuses a bound pill whose options are not the scopes", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const short = { ...SITUACAO, options: SITUACAO.options.slice(1) };
    expect(() => render(<Host queries={[]} fields={[short]} />)).toThrow(/on one side only: wait/);
  });

  it("still refuses a second pill over the scopes' field", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Host queries={[]} fields={[{ ...SITUACAO, bindsScopes: undefined }]} />)).toThrow(/situacao/);
  });
});

describe("DataViewsScopeTabs", () => {
  const strip = (value: string | null | undefined) =>
    render(<DataViewsScopeTabs scopes={SCOPES} value={value} onChange={vi.fn()} testIdPrefix="pedidos" />);

  it("lights no tab for null, and the first for undefined as it always did", () => {
    const { unmount } = strip(null);
    expect(lit()).toEqual([]);
    expect(tabStops()).toEqual(["pedidos-scope-tab-all"]);
    unmount();
    strip(undefined);
    expect(lit()).toEqual(["pedidos-scope-tab-all"]);
  });
});

describe("a host that passes one scope", () => {
  it("sends the same bytes and draws the same strip and pill as before FUT-8568", async () => {
    // Written down from aa52855, before the ticket: this test passed there.
    const queries: DataViewQuery[] = [];
    render(<Host queries={queries} fields={[PAGAMENTO]} />);
    fireEvent.click(tab("prep"));
    await waitFor(() => expect(queries).toHaveLength(1));
    fireEvent.click(screen.getByTestId("pedidos-filter-pagamento"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Pago" }));
    await waitFor(() => expect(queries).toHaveLength(2));
    fireEvent.click(tab("all"));
    await waitFor(() => expect(queries).toHaveLength(3));

    expect(sentBytes(queries)).toEqual([
      '{"search":"","pills":{},"ranges":{},"sortBy":[],"scope":"prep","page":1,"pageSize":25}',
      '{"search":"","pills":{"pagamento":["pago"]},"ranges":{},"sortBy":[],"scope":"prep","page":1,"pageSize":25}',
      '{"search":"","pills":{"pagamento":["pago"]},"ranges":{},"sortBy":[],"scope":"all","page":1,"pageSize":25}',
    ]);
    expect(screen.getByTestId("pedidos-filter-pagamento").textContent).toBe("Pagamento (1)");
    const drawn = screen
      .getAllByRole("tab", { hidden: true })
      .map((el) => [el.id, el.getAttribute("aria-selected"), el.tabIndex, el.getAttribute("aria-label"), el.textContent].join("|"));
    expect(drawn).toEqual([
      "pedidos-scope-tab-all|true|0|Todos, 214|Todos214",
      "pedidos-scope-tab-wait|false|-1|Aguardando pgto, 180|Aguardando pgto180",
      "pedidos-scope-tab-prep|false|-1|Em preparo, 32|Em preparo32",
      "pedidos-scope-tab-cancelled|false|-1|Cancelados, 2|Cancelados2",
    ]);
  });
});
