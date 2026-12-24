import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { layOut, type LaidOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { createUiTheme } from "../../../../tokens/theme";
import { CHECKBOX_PADDING, glyphSize } from "../../../form/Checkbox/Checkbox.metrics";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import {
  DataViewsBoard,
  DataViewsEmpty,
  GridHeaderRow,
  GridMain,
  SelectAllStrip,
  ShellEmpty,
  boardTone,
  type BoardConfig,
} from "../data-views-core.native";
import { LAYOUT_STORAGE_KEY } from "../data-views-layout.core";
import { DataViewsLayoutProvider } from "../data-views-layout-context.native";
import type { DataViewCardSelection } from "../data-views-types.base";
import type { DataViewsController } from "../use-data-views-state.core";

/** FUT-7939 part 6a: the native board, select-all strip, header row, empty state and body selector. */

/** Records what the body hands the list group, then draws the real one. */
const recordGroup = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());
vi.mock("../list-card-group.native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../list-card-group.native")>();
  const { createElement } = await import("react");
  function RecordingGroup(props: React.ComponentProps<typeof actual.ListCardGroup>): React.JSX.Element {
    recordGroup(props as unknown as Record<string, unknown>);
    return createElement(actual.ListCardGroup, props);
  }
  return { ...actual, ListCardGroup: RecordingGroup };
});

/** Records the props the select-all strip hands its box, then draws the real one. */
const recordBox = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());
vi.mock("../../../form/Checkbox/index.native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../form/Checkbox/index.native")>();
  const { createElement } = await import("react");
  function RecordingCheckbox(props: React.ComponentProps<typeof actual.Checkbox>): React.JSX.Element {
    recordBox(props as unknown as Record<string, unknown>);
    return createElement(actual.Checkbox, props);
  }
  return { ...actual, Checkbox: RecordingCheckbox };
});


type Row = { id: string; name: string; stage: string; amount: number };
const copy = PT_BR_DATA_VIEWS_COPY;
const theme = createUiTheme();

const ROWS: Row[] = [
  { id: "1", name: "Pão", stage: "open", amount: 10 },
  { id: "2", name: "Bolo", stage: "paid", amount: 25 },
  { id: "3", name: "Café", stage: "open", amount: 5 },
  { id: "4", name: "Suco", stage: "refunded", amount: 7 },
];

/** Every row in a declared group: no catch-all column. */
const PLACED: Row[] = ROWS.slice(0, 3);

const BOARD: BoardConfig<Row> = {
  groupBy: "stage",
  groups: [
    { value: "paid", label: "Pagas", tone: "success" },
    { value: "open", label: "Abertas", tone: "error" },
    { value: "void", label: "Canceladas", tone: "nope" },
  ],
  sumBy: "amount",
  formatSum: (total) => `R$ ${total}`,
};

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 1280, height: 800 }, { width: 900, height: 600 });
});
afterEach(() => {
  layout.undo();
  recordGroup.mockClear();
  recordBox.mockClear();
});

function Host({ children, layoutValue }: { children: React.ReactNode; layoutValue?: string }): React.JSX.Element {
  const store = memoryStorage();
  if (layoutValue) store.setItem(LAYOUT_STORAGE_KEY, layoutValue);
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={copy}>
        <StorageProvider binding={store}>
          <DataViewsLayoutProvider canUseCards canUseList canUseBoard>
            {children}
          </DataViewsLayoutProvider>
        </StorageProvider>
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

/** A colour as the DOM writes it back (`rgb(…)`), to compare a drawn border with a theme value. */
function domColor(value: string): string {
  const probe = document.createElement("div");
  probe.style.color = value;
  return probe.style.color;
}

const card = (row: Row, selection: DataViewCardSelection): React.ReactNode => (
  <button
    type="button"
    data-testid={`card-${row.id}`}
    data-selected={String(selection.selected)}
    data-scale={String(selection.scale)}
    onClick={selection.onToggleSelect}
  >
    {row.name}
  </button>
);

function controller(overrides: Partial<DataViewsController<Row>> = {}): DataViewsController<Row> {
  return {
    matched: ROWS,
    selectedIds: new Set<string>(),
    setSelectedIds: vi.fn(),
    toggleId: vi.fn(),
    gridColumns: [{ id: "name", header: "Nome", accessor: "name" }],
    state: { sortBy: [], search: "" },
    patch: vi.fn(),
    serverMode: false,
    pinnedRow: undefined,
    activeFilterCount: 0,
    clearFilters: vi.fn(),
    ...overrides,
  } as unknown as DataViewsController<Row>;
}

describe("DataViewsBoard (native)", () => {
  it("lays the page out in the declared order, keeps an empty column, and adds the catch-all only when used", async () => {
    render(
      <Host>
        <DataViewsBoard rows={ROWS} board={BOARD} getRowId={(r) => r.id} renderCard={card} selectedIds={new Set()} cardScale={1} />
      </Host>,
    );
    const columns = screen.getAllByTestId(/^data-views-board-column-[^-]+$/).map((el) => el.getAttribute("data-testid"));
    expect(columns).toEqual([
      "data-views-board-column-paid",
      "data-views-board-column-open",
      "data-views-board-column-void",
      "data-views-board-column-__extra__",
    ]);
    const open = screen.getByTestId("data-views-board-column-open");
    expect(within(open).getAllByTestId(/^card-/).map((el) => el.textContent)).toEqual(["Pão", "Café"]);
    expect(screen.getByTestId("data-views-board-column-void-empty")).toHaveTextContent(copy.board.emptyColumn);
    const extra = screen.getByTestId("data-views-board-column-__extra__");
    expect(extra).toHaveTextContent("Sem etapa");
    expect(within(extra).getByTestId("card-4")).toBeTruthy();
    expect(screen.getByTestId("data-views-board-scale-note")).toHaveTextContent(copy.board.pageScopeNote);
  });

  it("drops the catch-all when every row is placed, and names it with extraLabel", async () => {
    const { rerender } = render(
      <Host>
        <DataViewsBoard
          rows={PLACED}
          board={BOARD}
          getRowId={(r) => r.id}
          renderCard={card}
          selectedIds={new Set()}
          cardScale={1}
          testID="vendas"
        />
      </Host>,
    );
    await waitFor(() => expect(screen.queryByTestId("vendas-board-column-__extra__")).toBeNull());
    rerender(
      <Host>
        <DataViewsBoard
          rows={ROWS}
          board={{ ...BOARD, extraLabel: "Outras" }}
          getRowId={(r) => r.id}
          renderCard={card}
          selectedIds={new Set()}
          cardScale={1}
          testID="vendas"
        />
      </Host>,
    );
    expect(screen.getByTestId("vendas-board-column-__extra__")).toHaveTextContent("Outras");
  });

  it("heads each column with its page count, named 'nesta página', and its formatted sum", async () => {
    render(
      <Host>
        <DataViewsBoard rows={ROWS} board={BOARD} getRowId={(r) => r.id} renderCard={card} selectedIds={new Set()} cardScale={1} />
      </Host>,
    );
    const count = screen.getByTestId("data-views-board-column-open-count");
    expect(count).toHaveTextContent(copy.board.onThisPage(2));
    expect(count).toHaveAttribute("aria-label", copy.board.countOnPage("Abertas", 2));
    const sum = screen.getByTestId("data-views-board-column-open-sum");
    expect(sum).toHaveTextContent("R$ 15");
    expect(sum).toHaveAttribute("aria-label", copy.board.pageSum("R$ 15"));
    expect(screen.getByTestId("data-views-board-column-void-sum")).toHaveTextContent("R$ 0");
  });

  it("lets a long column label take the shrink: the count never shrinks", async () => {
    const long = "Aguardando confirmação do estabelecimento parceiro";
    render(
      <Host>
        <DataViewsBoard
          rows={ROWS}
          board={{ ...BOARD, groups: [{ value: "open", label: long, tone: "info" }] }}
          getRowId={(r) => r.id}
          renderCard={card}
          selectedIds={new Set()}
          cardScale={1}
        />
      </Host>,
    );
    const label = screen.getByTestId("data-views-board-column-open-label");
    expect(label).toHaveTextContent(long);
    expect(label.style.minWidth).toBe("0px");
    expect(Number(label.style.flexGrow)).toBe(1);
    expect(screen.getByTestId("data-views-board-column-open-count-slot").style.flexShrink).toBe("0");
  });

  it("prints the raw sum without formatSum, and no sum without sumBy", async () => {
    const { rerender } = render(
      <Host>
        <DataViewsBoard
          rows={ROWS}
          board={{ ...BOARD, formatSum: undefined }}
          getRowId={(r) => r.id}
          renderCard={card}
          selectedIds={new Set()}
          cardScale={1}
        />
      </Host>,
    );
    expect(screen.getByTestId("data-views-board-column-paid-sum")).toHaveTextContent("25");
    rerender(
      <Host>
        <DataViewsBoard
          rows={ROWS}
          board={{ ...BOARD, sumBy: undefined }}
          getRowId={(r) => r.id}
          renderCard={card}
          selectedIds={new Set()}
          cardScale={1}
        />
      </Host>,
    );
    await waitFor(() => expect(screen.queryByTestId("data-views-board-column-paid-sum")).toBeNull());
  });

  it("hands each card its selection, scale and a toggle with its id; no toggle when not selectable", async () => {
    const onToggleId = vi.fn();
    const { rerender } = render(
      <Host>
        <DataViewsBoard
          rows={ROWS}
          board={BOARD}
          getRowId={(r) => r.id}
          renderCard={card}
          selectedIds={new Set(["2"])}
          onToggleId={onToggleId}
          cardScale={0.75}
        />
      </Host>,
    );
    expect(screen.getByTestId("card-2")).toHaveAttribute("data-selected", "true");
    expect(screen.getByTestId("card-1")).toHaveAttribute("data-selected", "false");
    expect(screen.getByTestId("card-1")).toHaveAttribute("data-scale", "0.75");
    fireEvent.click(screen.getByTestId("card-3"));
    expect(onToggleId).toHaveBeenCalledWith("3");
    rerender(
      <Host>
        <DataViewsBoard rows={ROWS} board={BOARD} getRowId={(r) => r.id} renderCard={card} selectedIds={new Set()} cardScale={1} />
      </Host>,
    );
    fireEvent.click(screen.getByTestId("card-3"));
    expect(onToggleId).toHaveBeenCalledTimes(1);
  });

  it("draws each column in its tone (error as danger, unknown as the divider), 240 px wide at scale 1, never under 220", async () => {
    expect(boardTone("error")).toBe("danger");
    expect(boardTone("nope")).toBe("divider");
    expect(boardTone(undefined)).toBe("divider");
    const { rerender } = render(
      <Host>
        <DataViewsBoard rows={ROWS} board={BOARD} getRowId={(r) => r.id} renderCard={card} selectedIds={new Set()} cardScale={1} />
      </Host>,
    );
    const open = getComputedStyle(screen.getByTestId("data-views-board-column-open"));
    expect(open.borderTopColor).toBe(domColor(theme.palette.danger.main));
    expect(open.borderTopWidth).toBe("3px");
    expect(open.width).toBe("240px");
    expect(getComputedStyle(screen.getByTestId("data-views-board-column-paid")).borderTopColor).toBe(
      domColor(theme.palette.success.main),
    );
    expect(getComputedStyle(screen.getByTestId("data-views-board-column-void")).borderTopColor).toBe(
      domColor(theme.palette.divider),
    );
    rerender(
      <Host>
        <DataViewsBoard rows={ROWS} board={BOARD} getRowId={(r) => r.id} renderCard={card} selectedIds={new Set()} cardScale={0.5} />
      </Host>,
    );
    expect(getComputedStyle(screen.getByTestId("data-views-board-column-open")).width).toBe("220px");
  });

  it("marks and labels the pinned row in its column", async () => {
    render(
      <Host>
        <DataViewsBoard
          rows={ROWS}
          board={BOARD}
          getRowId={(r) => r.id}
          renderCard={card}
          selectedIds={new Set()}
          cardScale={1}
          pinned={{ row: ROWS[1] as Row, label: "Venda recém-criada" }}
        />
      </Host>,
    );
    expect(screen.getByTestId("data-views-board-column-paid-slot-2-pinned-label")).toHaveTextContent("Venda recém-criada");
    await waitFor(() => expect(screen.queryByTestId("data-views-board-column-open-slot-1-pinned-label")).toBeNull());
  });
});

describe("SelectAllStrip (native)", () => {
  const strip = (selectedIds: Set<string>, onChange = vi.fn(), rows: Row[] = ROWS.slice(0, 2)): typeof onChange => {
    render(
      <Host>
        <SelectAllStrip rows={rows} getRowId={(r) => r.id} selectedIds={selectedIds} onChange={onChange} testIdPrefix="t" />
      </Host>,
    );
    return onChange;
  };

  it("renders nothing for an empty page", async () => {
    strip(new Set(), vi.fn(), []);
    await waitFor(() => expect(screen.queryByTestId("t-select-all-strip")).toBeNull());
  });

  it("with nothing selected, selects the page and keeps another page's selection", async () => {
    const onChange = strip(new Set(["9"]));
    expect(screen.getByTestId("t-select-all-box")).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("t-select-all-box")).toHaveAttribute("aria-label", copy.selection.selectAllOnPage);
    expect(screen.getByTestId("t-select-all-toggle")).toHaveTextContent(copy.selection.selectAll);
    expect(screen.getByTestId("t-select-all-count")).toHaveTextContent(copy.selection.onThisPage(2));
    // At 320 the count wraps below instead of running past the screen's edge.
    expect(getComputedStyle(screen.getByTestId("t-select-all-strip")).flexWrap).toBe("wrap");
    fireEvent.click(screen.getByTestId("t-select-all-toggle"));
    expect([...(onChange.mock.calls[0]?.[0] as Set<string>)].sort()).toEqual(["1", "2", "9"]);
  });

  it("reaches 40 px for a finger around the small box, without growing the box", async () => {
    strip(new Set());
    const props = recordBox.mock.calls.map(([p]) => p).find((p) => p.testID === "t-select-all-box");
    expect(props?.size).toBe("small");
    const reach = glyphSize("small") + 2 * CHECKBOX_PADDING + 2 * Number(props?.hitSlop ?? 0);
    expect(reach).toBeGreaterThanOrEqual(40);
  });

  it("with part of the page selected, shows the mixed state and completes the page from the box", async () => {
    const onChange = strip(new Set(["1"]));
    expect(screen.getByTestId("t-select-all-box")).toHaveAttribute("aria-checked", "mixed");
    fireEvent.click(screen.getByTestId("t-select-all-box"));
    expect([...(onChange.mock.calls[0]?.[0] as Set<string>)].sort()).toEqual(["1", "2"]);
  });

  it("with the whole page selected, clears only this page's ids", async () => {
    const onChange = strip(new Set(["1", "2", "9"]));
    expect(screen.getByTestId("t-select-all-box")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("t-select-all-toggle")).toHaveTextContent(copy.selection.clearSelection);
    fireEvent.click(screen.getByTestId("t-select-all-toggle"));
    expect([...(onChange.mock.calls[0]?.[0] as Set<string>)]).toEqual(["9"]);
  });
});

describe("GridHeaderRow (native)", () => {
  it("renders nothing without a title or actions", async () => {
    render(
      <Host>
        <GridHeaderRow testIdPrefix="t" />
      </Host>,
    );
    await waitFor(() => expect(screen.queryByTestId("t-header")).toBeNull());
  });

  it("draws the title as a heading and the host's actions beside it", async () => {
    render(
      <Host>
        <GridHeaderRow title="Vendas" headerActions={<button type="button">Nova venda</button>} testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByRole("heading")).toHaveTextContent("Vendas");
    expect(within(screen.getByTestId("t-header")).getByText("Nova venda")).toBeTruthy();
  });

  it("keeps the actions with no title", async () => {
    render(
      <Host>
        <GridHeaderRow headerActions={<button type="button">Nova venda</button>} testIdPrefix="t" />
      </Host>,
    );
    await waitFor(() => expect(screen.queryByRole("heading")).toBeNull());
    expect(within(screen.getByTestId("t-header")).getByText("Nova venda")).toBeTruthy();
  });
});

describe("DataViewsEmpty (native)", () => {
  it("filtered: the table's own copy and a clear-filters action, never the host's empty state", async () => {
    const onClearFilters = vi.fn();
    render(
      <Host>
        <DataViewsEmpty filtered onClearFilters={onClearFilters} emptyState={<p>Nada aqui</p>} testIdPrefix="t" />
      </Host>,
    );
    const empty = screen.getByTestId("t-empty-filtered");
    expect(empty).toHaveTextContent(copy.grid.emptyFilteredTitle);
    expect(empty).toHaveTextContent(copy.grid.emptyFilteredHint);
    expect(empty).not.toHaveTextContent("Nada aqui");
    expect(screen.getByTestId("t-empty-icon-filtered")).toBeTruthy();
    fireEvent.click(screen.getByTestId("t-empty-clear"));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it("truly empty: the host's empty state under the inbox glyph, with no clear action", async () => {
    render(
      <Host>
        <DataViewsEmpty filtered={false} onClearFilters={vi.fn()} emptyState={<p>Nada aqui</p>} testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByTestId("t-empty")).toHaveTextContent("Nada aqui");
    expect(screen.getByTestId("t-empty-icon-inbox")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("t-empty-clear")).toBeNull());
  });

  it("ShellEmpty reads 'filtered' off the controller: a filter or a search", async () => {
    const clearFilters = vi.fn();
    const { rerender } = render(
      <Host>
        <ShellEmpty c={controller({ activeFilterCount: 1, clearFilters })} testIdPrefix="t" />
      </Host>,
    );
    fireEvent.click(screen.getByTestId("t-empty-clear"));
    expect(clearFilters).toHaveBeenCalledTimes(1);
    rerender(
      <Host>
        <ShellEmpty c={controller({ state: { sortBy: [], search: "pão" } } as never)} testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByTestId("t-empty-filtered")).toBeTruthy();
    rerender(
      <Host>
        <ShellEmpty c={controller()} testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByTestId("t-empty")).toBeTruthy();
  });
});

describe("GridMain (native)", () => {
  it("draws the table for the table layout, with the page's rows, selection and sort wired to the controller", async () => {
    const c = controller({ selectedIds: new Set(["1"]) });
    render(
      <Host>
        <GridMain c={c} getRowId={(r) => r.id} renderCard={card} selectable testID="vendas" testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByTestId("vendas")).toBeTruthy();
    expect(screen.getByText("Suco")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("t-select-all-strip")).toBeNull());
    const boxes = screen.getAllByRole("checkbox");
    fireEvent.click(boxes[boxes.length - 1] as Element);
    expect(c.setSelectedIds).toHaveBeenCalledWith(new Set(["1", "4"]));
  });

  it("draws the board under the select-all strip, at the density's board scale", async () => {
    const c = controller();
    render(
      <Host layoutValue="board">
        <GridMain c={c} getRowId={(r) => r.id} renderCard={card} board={BOARD} selectable testID="vendas" testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByTestId("vendas-board")).toBeTruthy();
    expect(screen.getByTestId("t-select-all-strip")).toBeTruthy();
    fireEvent.click(screen.getByTestId("card-1"));
    expect(c.toggleId).toHaveBeenCalledWith("1");
    fireEvent.click(screen.getByTestId("t-select-all-toggle"));
    expect(c.setSelectedIds).toHaveBeenCalledWith(new Set(["1", "2", "3", "4"]));
  });

  it("leaves the strip and the toggles out when the table is not selectable", async () => {
    const c = controller();
    render(
      <Host layoutValue="board">
        <GridMain c={c} getRowId={(r) => r.id} renderCard={card} board={BOARD} selectable={false} testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByTestId("data-views-board")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("t-select-all-strip")).toBeNull());
    fireEvent.click(screen.getByTestId("card-1"));
    expect(c.toggleId).not.toHaveBeenCalled();
  });

  it("draws the cards for the cards layout", async () => {
    render(
      <Host layoutValue="cards">
        <GridMain c={controller()} getRowId={(r) => r.id} renderCard={card} selectable testID="vendas" testIdPrefix="t" />
      </Host>,
    );
    expect(screen.getByTestId("vendas-cards")).toBeTruthy();
    expect(screen.getAllByTestId(/^card-/)).toHaveLength(4);
  });

  it("draws the list, labelling the pinned row, and the host's empty state for an empty page", async () => {
    const listRow = (row: Row, selection: DataViewCardSelection): React.ReactNode => (
      <button type="button" data-testid={`row-${row.id}`} onClick={selection.onToggleSelect}>
        {row.name}
      </button>
    );
    const c = controller({ pinnedRow: ROWS[2] });
    const { rerender } = render(
      <Host layoutValue="list">
        <GridMain
          c={c}
          getRowId={(r) => r.id}
          renderListRow={listRow}
          selectable
          testID="vendas"
          testIdPrefix="t"
          pinnedRowLabel="Fixada"
        />
      </Host>,
    );
    expect(screen.getByTestId("vendas-list")).toBeTruthy();
    expect(screen.getByTestId("vendas-list-slot-3-pinned-label")).toHaveTextContent("Fixada");
    fireEvent.click(screen.getByTestId("row-2"));
    expect(c.toggleId).toHaveBeenCalledWith("2");
    rerender(
      <Host layoutValue="list">
        <GridMain
          c={controller({ matched: [] })}
          getRowId={(r) => r.id}
          renderListRow={listRow}
          selectable
          testID="vendas"
          testIdPrefix="t"
          emptyState={<p>Sem vendas</p>}
        />
      </Host>,
    );
    await waitFor(() => expect(screen.queryByTestId("vendas-list")).toBeNull());
    expect(screen.getByText("Sem vendas")).toBeTruthy();
  });

  it("puts a grouped list in a ListCardGroup with the pinned label before its row", async () => {
    const listRow = (row: Row): React.ReactNode => <span data-testid={`row-${row.id}`}>{row.name}</span>;
    render(
      <Host layoutValue="list">
        <GridMain
          c={controller({ pinnedRow: ROWS[0] })}
          getRowId={(r) => r.id}
          renderListRow={listRow}
          listGroup={{ metaColumns: 1 }}
          selectable={false}
          testID="vendas"
          testIdPrefix="t"
          pinnedRowLabel="Fixada"
        />
      </Host>,
    );
    expect(screen.getByTestId("vendas-list")).toBeTruthy();
    expect(screen.getByTestId("vendas-list-pinned-label")).toHaveTextContent("Fixada");
  });

  it("reserves the grouped list's head gutters only when the list can select", async () => {
    const listRow = (row: Row): React.ReactNode => <span data-testid={`row-${row.id}`}>{row.name}</span>;
    const draw = (selectable: boolean): void => {
      render(
        <Host layoutValue="list">
          <GridMain
            c={controller()}
            getRowId={(r) => r.id}
            renderListRow={listRow}
            listGroup={{ metaColumns: 1, reserveGutters: true }}
            selectable={selectable}
            testID="vendas"
            testIdPrefix="t"
          />
        </Host>,
      );
    };
    draw(false);
    await waitFor(() => expect(recordGroup.mock.lastCall?.[0].reserveGutters).toBe(false));
    const before = recordGroup.mock.calls.length;
    draw(true);
    await waitFor(() => expect(recordGroup.mock.calls.length).toBeGreaterThan(before));
    expect(recordGroup.mock.calls.slice(before).map(([p]) => p.reserveGutters)).toContain(true);
  });

  it("sorts the page itself in client mode, and leaves the server's order in server mode", async () => {
    const sortBy = [{ id: "name", dir: "asc" as const }];
    const first = (): string | null => screen.getByTestId("vendas-cell-0-name").textContent;
    const { unmount } = render(
      <Host>
        <GridMain c={controller({ state: { sortBy, search: "" } as never })} getRowId={(r) => r.id} selectable={false} testID="vendas" testIdPrefix="t" />
      </Host>,
    );
    await waitFor(() => expect(first()).toBe("Bolo"));
    unmount();
    render(
      <Host>
        <GridMain
          c={controller({ state: { sortBy, search: "" } as never, serverMode: true })}
          getRowId={(r) => r.id}
          selectable={false}
          testID="vendas"
          testIdPrefix="t"
        />
      </Host>,
    );
    await waitFor(() => expect(first()).toBe("Pão"));
  });

  it("hands a pressed sortable header's new order to the controller", async () => {
    const c = controller();
    render(
      <Host>
        <GridMain c={c} getRowId={(r) => r.id} selectable={false} testID="vendas" testIdPrefix="t" />
      </Host>,
    );
    fireEvent.click(screen.getByTestId("vendas-header-name-sort"));
    await waitFor(() => expect(c.patch).toHaveBeenCalledWith({ sortBy: [expect.objectContaining({ id: "name" })] }));
  });

  it("falls back to the table when the layout's renderer is missing", async () => {
    render(
      <Host layoutValue="board">
        <GridMain c={controller()} getRowId={(r) => r.id} selectable testID="vendas" testIdPrefix="t" />
      </Host>,
    );
    await waitFor(() => expect(screen.queryByTestId("vendas-board")).toBeNull());
    expect(screen.getByTestId("vendas")).toBeTruthy();
  });
});
