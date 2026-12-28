import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { BaseCard } from "./base-card.native";
import { BaseListCard } from "./base-list-card.native";
import { DataViewsBoard } from "./DataViewsBoard.native";
import type { BoardConfig } from "./data-views-board.core";
import { DataViewsCopyProvider } from "./data-views-copy-context";
import { DataViewsEmpty } from "./data-views-empty.native";
import { GridMain } from "./data-views-grid-bodies.native";
import { GridHeaderRow } from "./data-views-header-row.native";
import { LAYOUT_STORAGE_KEY, type DataViewsLayout } from "./data-views-layout.core";
import { DataViewsLayoutProvider } from "./data-views-layout-context.native";
import { SelectAllStrip } from "./data-views-select-all-strip.native";
import type { DataViewCardSelection } from "./data-views-types.base";
import type { DataViewsController } from "./use-data-views-state.core";
import { PT_BR_DATA_VIEWS_COPY } from "../../../pt-BR.data-display";
import { Button } from "../../form/Button/Button.native";
import { Box } from "../../layout/Box/Box.native";
import { memoryStorage } from "../../utility/Storage/Storage.base";
import { StorageProvider } from "../../utility/Storage/Storage.native";
import { Text } from "../../typography/Text/Text.native";

/**
 * The native grid bodies (FUT-7939): the body `GridMain` picks for each layout
 * (table, list, grouped list, cards, Quadro), the select-all strip, the header
 * row and the empty state.
 */
const meta: Meta<typeof DataViewsBoard> = {
  title: "Data Display/DataViews/Board/Native",
  component: DataViewsBoard,
  parameters: { layout: "padded" },
  tags: ["test", "component:DataViews"],
  decorators: [
    (Story) => (
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <Box bg="default" p={1}>
          <Story />
        </Box>
      </DataViewsCopyProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj;

type Pedido = { id: string; cliente: string; etapa: string; total: number };
const PEDIDOS: Pedido[] = [
  { id: "1", cliente: "Maria", etapa: "novo", total: 42 },
  { id: "2", cliente: "João", etapa: "preparo", total: 18.5 },
  { id: "3", cliente: "Ana", etapa: "novo", total: 27 },
  { id: "4", cliente: "Pedro", etapa: "cancelado", total: 12 },
  { id: "5", cliente: "Lúcia", etapa: "sem-etapa", total: 9 },
];
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const BOARD: BoardConfig<Pedido> = {
  groupBy: "etapa",
  groups: [
    { value: "novo", label: "Novos", tone: "info" },
    { value: "preparo", label: "Em preparo", tone: "warning" },
    { value: "pronto", label: "Prontos", tone: "success" },
    { value: "cancelado", label: "Cancelados", tone: "error" },
  ],
  sumBy: "total",
  formatSum: (n) => BRL.format(n),
};

/** A Quadro a host would draw: the select-all strip over the columns, the selection held here. */
function BoardDemo(): React.JSX.Element {
  const [selected, setSelected] = React.useState<Set<string | number>>(new Set(["2"]));
  const toggle = (id: string | number): void =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <Box>
      <GridHeaderRow
        title="Pedidos"
        headerActions={
          <Button size="sm" onClick={() => {}}>
            Novo pedido
          </Button>
        }
        testIdPrefix="pedidos"
      />
      <SelectAllStrip
        rows={PEDIDOS}
        getRowId={(r) => r.id}
        selectedIds={selected}
        onChange={setSelected}
        testIdPrefix="pedidos"
      />
      <DataViewsBoard
        rows={PEDIDOS}
        board={BOARD}
        getRowId={(r) => r.id}
        selectedIds={selected}
        onToggleId={toggle}
        cardScale={1}
        testID="pedidos"
        renderCard={(row, selection) => (
          <BaseCard
            testId={`card-${row.id}`}
            title={row.cliente}
            subtitle={BRL.format(row.total)}
            selectable
            selected={selection.selected}
            onToggleSelect={selection.onToggleSelect}
          />
        )}
      />
    </Box>
  );
}

export const Board: Story = {
  render: () => <BoardDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // `R$ 69,00` carries a no-break space, which `toHaveTextContent` would fold.
    await expect(canvas.getByTestId("pedidos-board-column-novo-sum").textContent).toBe(BRL.format(69));
    await expect(canvas.getByTestId("pedidos-board-column-pronto-empty")).toBeInTheDocument();
    await expect(canvas.getByTestId("pedidos-board-column-__extra__")).toHaveTextContent("Sem etapa");
    await expect(canvas.getByTestId("pedidos-select-all-box")).toHaveAttribute("aria-checked", "mixed");
    await userEvent.click(canvas.getByTestId("pedidos-select-all-toggle"));
    await expect(canvas.getByTestId("pedidos-select-all-box")).toHaveAttribute("aria-checked", "true");
    await userEvent.click(canvas.getByTestId("card-1-checkbox"));
    await expect(canvas.getByTestId("pedidos-select-all-box")).toHaveAttribute("aria-checked", "mixed");
  },
};

/** The two empty states: a search or filter that matched nothing, and a table with no records yet. */
function EmptyDemo(): React.JSX.Element {
  const [filtered, setFiltered] = React.useState(true);
  return (
    <DataViewsEmpty
      filtered={filtered}
      onClearFilters={() => setFiltered(false)}
      emptyState={<Text>Nenhum pedido ainda.</Text>}
      testIdPrefix="pedidos"
    />
  );
}

export const Empty: Story = {
  render: () => <EmptyDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("pedidos-empty-icon-filtered")).toBeInTheDocument();
    await userEvent.click(canvas.getByTestId("pedidos-empty-clear"));
    await expect(canvas.getByTestId("pedidos-empty")).toHaveTextContent("Nenhum pedido ainda.");
    await expect(canvas.getByTestId("pedidos-empty-icon-inbox")).toBeInTheDocument();
  },
};

/** A search that matched nothing: the table's own copy and the way out, never the host's empty state. */
export const EmptyFiltered: Story = {
  render: () => (
    <DataViewsEmpty filtered onClearFilters={() => {}} emptyState={<Text>Nenhum pedido ainda.</Text>} testIdPrefix="pedidos" />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("pedidos-empty-filtered")).toHaveTextContent(PT_BR_DATA_VIEWS_COPY.grid.emptyFilteredTitle);
    await expect(canvas.queryByText("Nenhum pedido ainda.")).not.toBeInTheDocument();
  },
};

/**
 * The slice of the table's controller `GridMain` reads, held in story state: the
 * selection and the sort move as a person presses, the rest is fixed.
 */
function useStoryController(rows: Pedido[], pinnedRow?: Pedido): DataViewsController<Pedido> {
  const [selectedIds, setSelectedIds] = React.useState<Set<string | number>>(new Set());
  const [state, setState] = React.useState<Record<string, unknown>>({ sortBy: [], search: "" });
  const toggleId = (id: string | number): void =>
    setSelectedIds((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return {
    matched: rows,
    selectedIds,
    setSelectedIds,
    toggleId,
    gridColumns: [
      { id: "cliente", header: "Cliente", accessor: "cliente" },
      { id: "etapa", header: "Etapa", accessor: "etapa" },
      { id: "total", header: "Total", accessor: (r: Pedido) => BRL.format(r.total) },
    ],
    state,
    patch: (next: Record<string, unknown>) => setState((s) => ({ ...s, ...next })),
    serverMode: false,
    pinnedRow,
    activeFilterCount: 0,
    clearFilters: () => {},
  } as unknown as DataViewsController<Pedido>;
}

/** The layout a person picked, as the table's layout menu stores it, so `GridMain` opens on that body. */
function LayoutHost({ layout, children }: { layout: DataViewsLayout; children: React.ReactNode }): React.JSX.Element {
  const [store] = React.useState(() => {
    const s = memoryStorage();
    s.setItem(LAYOUT_STORAGE_KEY, layout);
    return s;
  });
  return (
    <StorageProvider binding={store}>
      <DataViewsLayoutProvider canUseCards canUseList canUseBoard>
        {children}
      </DataViewsLayoutProvider>
    </StorageProvider>
  );
}

const pedidoCard = (row: Pedido, selection: DataViewCardSelection): React.ReactNode => (
  <BaseCard
    testId={`card-${row.id}`}
    title={row.cliente}
    subtitle={BRL.format(row.total)}
    selectable={selection.onToggleSelect !== undefined}
    selected={selection.selected}
    onToggleSelect={selection.onToggleSelect}
  />
);

const pedidoRow = (row: Pedido, selection: DataViewCardSelection): React.ReactNode => (
  <BaseListCard
    testId={`row-${row.id}`}
    title={row.cliente}
    subtitle={row.etapa}
    meta={[{ label: "Etapa", value: row.etapa }]}
    value={BRL.format(row.total)}
    selectable={selection.onToggleSelect !== undefined}
    selected={selection.selected}
    onToggleSelect={selection.onToggleSelect}
  />
);

interface BodyDemoProps {
  layout: DataViewsLayout;
  rows?: Pedido[];
  pinnedRow?: Pedido;
  selectable?: boolean;
  board?: BoardConfig<Pedido>;
  grouped?: boolean;
}

/** `GridMain` as the table draws it, on the layout given, with a controller held in story state. */
function BodyDemo({ layout, rows = PEDIDOS, pinnedRow, selectable = true, board = BOARD, grouped }: BodyDemoProps): React.JSX.Element {
  const c = useStoryController(rows, pinnedRow);
  return (
    <LayoutHost layout={layout}>
      <GridMain
        c={c}
        getRowId={(r) => r.id}
        renderCard={pedidoCard}
        renderListRow={pedidoRow}
        listGroup={grouped ? { metaColumns: 1 } : undefined}
        board={board}
        selectable={selectable}
        testID="pedidos"
        testIdPrefix="pedidos"
        pinnedRowLabel="Pedido recém-criado"
        emptyState={<Text>Nenhum pedido ainda.</Text>}
      />
    </LayoutHost>
  );
}

/** The table: pressing a header sorts the page, and a row's box selects it. */
export const Table: Story = {
  render: () => <BodyDemo layout="table" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-cell-0-cliente")).toHaveTextContent("Maria");
    await userEvent.click(canvas.getByTestId("pedidos-header-cliente-sort"));
    await expect(canvas.getByTestId("pedidos-cell-0-cliente")).toHaveTextContent("Ana");
    await expect(canvas.queryByTestId("pedidos-select-all-strip")).not.toBeInTheDocument();
  },
};

/** The list: one row per record under the select-all strip, the pinned record labelled. */
export const List: Story = {
  render: () => <BodyDemo layout="list" pinnedRow={PEDIDOS[2]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-list")).toBeInTheDocument();
    await expect(canvas.getByTestId("pedidos-list-slot-3-pinned-label")).toHaveTextContent("Pedido recém-criado");
    // On a phone-wide canvas the row mounts again once the list is measured and stacks, so the box is looked up
    // afresh at each try and pressed only while the live one is still unchecked.
    await waitFor(async () => {
      const box = canvas.getByTestId("row-2-checkbox");
      if (box.getAttribute("aria-checked") !== "true") await userEvent.click(box);
      await expect(canvas.getByTestId("row-2-checkbox")).toHaveAttribute("aria-checked", "true");
    });
    await expect(canvas.getByTestId("pedidos-select-all-box")).toHaveAttribute("aria-checked", "mixed");
  },
};

/** The grouped list: the rows share one set of columns, and the strip selects the whole page. */
export const GroupedList: Story = {
  render: () => <BodyDemo layout="list" grouped />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-list")).toBeInTheDocument();
    await userEvent.click(canvas.getByTestId("pedidos-select-all-toggle"));
    await expect(canvas.getByTestId("pedidos-select-all-box")).toHaveAttribute("aria-checked", "true");
    await expect(canvas.getByTestId("row-5-checkbox")).toHaveAttribute("aria-checked", "true");
  },
};

/** The cards: a grid of cards, each with its own box, under the select-all strip. */
export const Cards: Story = {
  render: () => <BodyDemo layout="cards" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-cards")).toBeInTheDocument();
    await expect(canvas.getAllByTestId(/^card-\d+$/)).toHaveLength(PEDIDOS.length);
    await userEvent.click(canvas.getByTestId("card-4-checkbox"));
    await expect(canvas.getByTestId("pedidos-select-all-box")).toHaveAttribute("aria-checked", "mixed");
  },
};

/** The Quadro with a record just created: it is labelled in its own column only. */
export const BoardPinned: Story = {
  render: () => <BodyDemo layout="board" pinnedRow={PEDIDOS[1]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-board-column-preparo-slot-2-pinned-label")).toHaveTextContent(
      "Pedido recém-criado",
    );
    await expect(canvas.queryByTestId("pedidos-board-column-novo-slot-1-pinned-label")).not.toBeInTheDocument();
  },
};

/** The Quadro on a page with only new orders: every other declared column stays, empty, with its zero sum. */
export const BoardEmptyColumn: Story = {
  render: () => <BodyDemo layout="board" rows={PEDIDOS.filter((p) => p.etapa === "novo")} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-board-column-preparo-empty")).toBeInTheDocument();
    await expect(canvas.getByTestId("pedidos-board-column-cancelado-empty")).toBeInTheDocument();
    await expect(canvas.queryByTestId("pedidos-board-column-__extra__")).not.toBeInTheDocument();
  },
};

/** The Quadro of a table that cannot select: no strip, and no box on any card. */
export const BoardNotSelectable: Story = {
  render: () => <BodyDemo layout="board" selectable={false} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-board")).toBeInTheDocument();
    await expect(canvas.queryByTestId("pedidos-select-all-strip")).not.toBeInTheDocument();
    await expect(canvas.queryByTestId("card-1-checkbox")).not.toBeInTheDocument();
  },
};

/** The Quadro of a board with no `sumBy`: each column heads with its count and no total. */
export const BoardNoSum: Story = {
  render: () => <BodyDemo layout="board" board={{ ...BOARD, sumBy: undefined, formatSum: undefined }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByTestId("pedidos-board-column-novo-count")).toBeInTheDocument();
    await expect(canvas.queryByTestId("pedidos-board-column-novo-sum")).not.toBeInTheDocument();
  },
};
