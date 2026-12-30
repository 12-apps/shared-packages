import { useLayoutEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTheme, ThemeProvider } from "../../../../mui/styles";
import { useFocusAfterClose } from "../data-views-focus-after-close";
import type { ScopeConfig } from "../data-views-scopes";
import type { DataViewColumn, FilterFieldConfig, RangeFieldConfig } from "../data-views-types";
import { DataViewsTableBase } from "../DataViewsTableBase";
import { act, fireEvent, render, screen, waitFor, within } from "./test-utils";

/**
 * FUT-8412: a bound pill names its picks, so it grows with each one while the
 * bar is frozen under its open menu, and closing can send it into "Mais". It
 * keeps its text until the menu closes, and the bar keeps the keyboard's place.
 * jsdom has no ResizeObserver: the bar's width is installed by a fake.
 */

interface Row extends Record<string, unknown> {
  id: string;
  pedido: string;
  total: number;
}

const COLUMNS: DataViewColumn<Row>[] = [{ id: "pedido", header: "Pedido", accessor: "pedido" }];
const PICKS = [
  { value: "wait", label: "Aguardando pgto" },
  { value: "prep", label: "Em preparo" },
  { value: "done", label: "Entregue" },
];
const SCOPES: ScopeConfig[] = [{ id: "all", label: "Todos" }, ...PICKS.map(({ value, label }) => ({ id: value, label }))];
const SITUACAO: FilterFieldConfig<Row> = { id: "situacao", label: "Situação", bindsScopes: true, options: PICKS };
const PAGAMENTO: FilterFieldConfig<Row> = {
  id: "pagamento",
  label: "Pagamento",
  options: [
    { value: "pago", label: "Pago" },
    { value: "aberto", label: "Em aberto" },
  ],
};
const VALOR: RangeFieldConfig<Row> = { id: "total", label: "Valor", accessor: (row) => row.total, unit: "R$" };

/** A bar with room for the bare pill and not for its names, and one with room for both. */
const NARROW = 780;
const WIDE = 1900;

function stubBarWidth(width: number): void {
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

interface Drawn {
  scopes?: string[];
  pills?: Record<string, string[]>;
  fields?: FilterFieldConfig<Row>[];
  columns?: DataViewColumn<Row>[];
}

function drawTable(
  width: number,
  { scopes = [], pills = {}, fields = [SITUACAO, PAGAMENTO], columns = COLUMNS }: Drawn = {},
): void {
  stubBarWidth(width);
  const done = vi.fn(async () => ({ ok: true as const }));
  render(
    <ThemeProvider theme={createTheme()}>
      <DataViewsTableBase<Row>
        persistence={{ create: done, update: done, remove: done }}
        router={{ syncViewParam: vi.fn(), refresh: vi.fn() }}
        rows={[{ id: "1", pedido: "Pedido 1", total: 1 }]}
        columns={columns}
        fields={fields}
        rangeFields={[VALOR]}
        getRowId={(row) => row.id}
        views={[]}
        initialState={{ search: "", pills, ranges: {}, sortBy: [], visibleColumns: ["pedido"], scopes }}
        testIdPrefix="p"
        inlineFilters
        scopes={SCOPES}
        scopeFieldId="situacao"
        server={{ totalCount: 1, page: 1, pageSize: 25, scopeCounts: {}, onQueryChange: vi.fn() }}
      />
    </ThemeProvider>,
  );
}

const pill = (): HTMLElement => screen.getByTestId("p-filter-situacao");
const more = (): HTMLElement => screen.getByTestId("p-more-filters");

/** A press as a browser makes it: focus, then click. Through the prototype: the flakiness lint flags `.focus()`. */
function press(control: HTMLElement): void {
  act(() => HTMLElement.prototype.focus.call(control));
  fireEvent.click(control);
}
/** Focus on nothing, as a press on the page's ground leaves it. */
const dropFocus = (): void =>
  act(() => HTMLElement.prototype.blur.call(document.activeElement as HTMLElement));

async function openMenu(control = pill()): Promise<HTMLElement> {
  press(control);
  return screen.findByRole("menu");
}
const pick = (menu: HTMLElement, label: string): void => {
  fireEvent.click(within(menu).getByRole("menuitem", { name: label }));
};
const backdrop = (): Element => {
  const found = document.querySelector(".MuiBackdrop-root");
  if (!found) throw new Error("no open menu");
  return found;
};
/** The three ways out of a menu. A press outside leaves the focus on the page before the click lands. */
const WAYS_OUT: [string, (menu: HTMLElement) => void][] = [
  ["Escape", (menu) => fireEvent.keyDown(menu, { key: "Escape" })],
  ["Tab", (menu) => fireEvent.keyDown(menu, { key: "Tab" })],
  [
    "a click outside",
    () => {
      dropFocus();
      fireEvent.click(backdrop());
    },
  ],
];

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("a bound pill while its menu is open", () => {
  it("keeps the text it opened with through three picks, says them at once, and draws them on close", async () => {
    drawTable(WIDE);
    const menu = await openMenu();
    pick(menu, "Aguardando pgto");
    expect(pill().textContent).toBe("Situação");
    expect(pill()).toHaveAttribute("aria-label", "Situação: Aguardando pgto");
    // The cross would widen it too.
    await waitFor(() => expect(within(pill()).queryByTestId("p-filter-situacao-clear")).not.toBeInTheDocument());
    pick(menu, "Em preparo");
    expect(pill().textContent).toBe("Situação");
    pick(menu, "Entregue");
    expect(pill().textContent).toBe("Situação");
    expect(pill()).toHaveAttribute("aria-label", "Situação: Aguardando pgto, Em preparo, Entregue");

    fireEvent.keyDown(menu, { key: "Escape" });
    expect(pill().textContent).toBe("Situação: Aguardando pgto, Em preparo (+1)");
    expect(within(pill()).getByTestId("p-filter-situacao-clear")).toBeInTheDocument();
  });

  it("keeps its names and its cross while the picks it opened with are taken off", async () => {
    drawTable(WIDE, { scopes: ["wait", "prep"] });
    const menu = await openMenu();
    pick(menu, "Aguardando pgto");
    pick(menu, "Em preparo");
    expect(pill().textContent).toBe("Situação: Aguardando pgto, Em preparo");
    expect(pill()).toHaveAttribute("aria-label", "Situação");
    expect(within(pill()).getByTestId("p-filter-situacao-clear")).toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(pill().textContent).toBe("Situação");
    expect(pill()).not.toHaveAttribute("aria-label");
  });
});

describe("the other controls of a bar with a bound pill", () => {
  const paid = (): HTMLElement => screen.getByTestId("p-filter-pagamento");
  const valor = (): HTMLElement => screen.getByTestId("p-range-total");
  const cross = "p-filter-pagamento-clear";
  const type = (value: string): void => {
    fireEvent.change(screen.getByTestId("p-range-total-min"), { target: { value } });
  };

  it("keeps a counting pill bare through its picks, says the count at once, and draws it on close", async () => {
    drawTable(WIDE);
    const menu = await openMenu(paid());
    pick(menu, "Pago");
    pick(menu, "Em aberto");
    expect(paid().textContent).toBe("Pagamento");
    expect(paid()).toHaveAttribute("aria-label", "Pagamento (2)");
    await waitFor(() => expect(within(paid()).queryByTestId(cross)).not.toBeInTheDocument());
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(paid().textContent).toBe("Pagamento (2)");
    expect(paid()).not.toHaveAttribute("aria-label");
    expect(within(paid()).getByTestId(cross)).toBeInTheDocument();
  });

  it("keeps the count and the cross a counting pill opened with", async () => {
    drawTable(WIDE, { pills: { pagamento: ["pago", "aberto"] } });
    const menu = await openMenu(paid());
    pick(menu, "Pago");
    expect(paid().textContent).toBe("Pagamento (2)");
    expect(paid()).toHaveAttribute("aria-label", "Pagamento (1)");
    pick(menu, "Em aberto");
    expect(paid().textContent).toBe("Pagamento (2)");
    expect(paid()).toHaveAttribute("aria-label", "Pagamento");
    expect(within(paid()).getByTestId(cross)).toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(paid().textContent).toBe("Pagamento");
  });

  it("keeps a range pill's text while its panel is open, and draws the window on close", async () => {
    drawTable(WIDE);
    press(valor());
    type("10");
    await waitFor(() => expect(valor()).toHaveAttribute("aria-label", "Valor: ≥ R$ 10"));
    expect(valor().textContent).toBe("Valor");
    fireEvent.keyDown(screen.getByTestId("p-range-total-min"), { key: "Escape" });
    await waitFor(() => expect(valor().textContent).toBe("Valor: ≥ R$ 10"));
    expect(valor()).not.toHaveAttribute("aria-label");
  });

  it("changes nothing on a bar with no bound pill", async () => {
    drawTable(WIDE, { fields: [PAGAMENTO] });
    const menu = await openMenu(paid());
    pick(menu, "Pago");
    expect(paid().textContent).toBe("Pagamento (1)");
    expect(paid()).not.toHaveAttribute("aria-label");
    expect(within(paid()).getByTestId(cross)).toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
    press(valor());
    type("10");
    await waitFor(() => expect(valor().textContent).toBe("Valor: ≥ R$ 10"));
    expect(valor()).not.toHaveAttribute("aria-label");
  });
});

describe("the keyboard's place when a filter's menu closes", () => {
  it.each(WAYS_OUT)("%s puts the focus on Mais when the pill went there", async (_name, leave) => {
    drawTable(NARROW);
    const menu = await openMenu();
    ["Aguardando pgto", "Em preparo", "Entregue"].forEach((label) => pick(menu, label));
    leave(menu);
    await waitFor(() => expect(screen.queryByTestId("p-filter-situacao")).not.toBeInTheDocument());
    await waitFor(() => expect(more()).toHaveFocus());
  });

  // The rows a pick brings back are drawn while the menu is open. Their render's
  // own effects can still be waiting when the menu closes, and run inside the
  // close: here the close comes from a layout effect, which is before them.
  it.each(WAYS_OUT.slice(0, 2))("%s puts it there too when it lands on a render not yet settled", async (_name, leave) => {
    const landing: { run?: () => void } = {};
    function Cell(): React.JSX.Element {
      useLayoutEffect(() => {
        const { run } = landing;
        delete landing.run;
        run?.();
      });
      return <span>Pedido 1</span>;
    }
    drawTable(NARROW, { columns: [{ id: "pedido", header: "Pedido", cell: () => <Cell /> }] });
    const menu = await openMenu();
    ["Aguardando pgto", "Em preparo"].forEach((label) => pick(menu, label));
    landing.run = () => leave(menu);
    pick(menu, "Entregue");
    expect(landing.run).toBeUndefined();
    await waitFor(() => expect(screen.queryByTestId("p-filter-situacao")).not.toBeInTheDocument());
    await waitFor(() => expect(more()).toHaveFocus());
  });

  it.each(WAYS_OUT)("%s leaves the focus on a pill that stayed", async (_name, leave) => {
    drawTable(WIDE);
    const menu = await openMenu();
    pick(menu, "Aguardando pgto");
    leave(menu);
    await waitFor(() => expect(pill()).toHaveFocus());
  });

  it("stays on the control clicked after the close, whatever the bar does next", async () => {
    drawTable(NARROW);
    const menu = await openMenu();
    ["Aguardando pgto", "Em preparo", "Entregue"].forEach((label) => pick(menu, label));
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(more()).toHaveFocus());
    const tab = screen.getByTestId("p-scope-prep");
    press(tab);
    await waitFor(() => expect(tab).toHaveAttribute("aria-selected", "true"));
    await waitFor(() => expect(tab).toHaveFocus());
  });
});

describe("useFocusAfterClose", () => {
  function Bar({ inline, frozen = false }: { inline: string[]; frozen?: boolean }): React.JSX.Element {
    const { moreRef, onClosed } = useFocusAfterClose(inline, frozen);
    return (
      <>
        <button type="button" data-testid="other" onClick={() => onClosed("situacao")} />
        <button type="button" data-testid="more" ref={moreRef} />
      </>
    );
  }

  it("moves a lost focus only, and never one another control holds", async () => {
    const { rerender } = render(<Bar inline={["situacao"]} />);
    const other = screen.getByTestId("other");
    press(other);
    rerender(<Bar inline={[]} />);
    await waitFor(() => expect(other).toHaveFocus());

    fireEvent.click(other);
    dropFocus();
    rerender(<Bar inline={[]} />);
    await waitFor(() => expect(screen.getByTestId("more")).toHaveFocus());

    // One close, one answer: a later redraw takes nothing.
    dropFocus();
    rerender(<Bar inline={[]} />);
    await waitFor(() => expect(document.body).toHaveFocus());
  });
  it("keeps the note through a render of the frozen bar, and answers it once", async () => {
    const { rerender } = render(<Bar inline={["situacao"]} frozen />);
    fireEvent.click(screen.getByTestId("other"));
    dropFocus();
    rerender(<Bar inline={["situacao"]} frozen />);
    rerender(<Bar inline={[]} />);
    await waitFor(() => expect(screen.getByTestId("more")).toHaveFocus());
  });

  it("forgets a close the bar kept its control through, whatever leaves later", async () => {
    const { rerender } = render(<Bar inline={["situacao"]} frozen />);
    fireEvent.click(screen.getByTestId("other"));
    dropFocus();
    rerender(<Bar inline={["situacao"]} />);
    rerender(<Bar inline={[]} />);
    await waitFor(() => expect(document.body).toHaveFocus());
  });
});
