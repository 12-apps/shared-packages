import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { expect, userEvent, within } from "storybook/test";

import { BaseCard } from "./base-card.native";
import { DataViewsBoard } from "./DataViewsBoard.native";
import type { BoardConfig } from "./data-views-board.core";
import { DataViewsCopyProvider } from "./data-views-copy-context";
import { DataViewsEmpty } from "./data-views-empty.native";
import { GridHeaderRow } from "./data-views-header-row.native";
import { SelectAllStrip } from "./data-views-select-all-strip.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../pt-BR.data-display";
import { Button } from "../../form/Button/Button.native";
import { Box } from "../../layout/Box/Box.native";
import { Text } from "../../typography/Text/Text.native";

/** The native grid bodies (FUT-7939): the Quadro, the select-all strip, the header row and the empty state. */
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
