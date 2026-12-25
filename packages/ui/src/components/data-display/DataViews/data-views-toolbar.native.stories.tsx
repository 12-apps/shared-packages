import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { expect, userEvent, within } from "storybook/test";

import { DataViewsCopyProvider } from "./data-views-copy-context";
import { DataViewsExportMenu, type DataViewExportRequest } from "./data-views-export.native";
import { DataViewsLayoutProvider } from "./data-views-layout-context.native";
import { ScopeTabsSlot } from "./data-views-scope-tabs.native";
import { ShellToolbar } from "./data-views-shell-toolbar.native";
import type { DataViewQuery } from "./data-views-types";
import type { DataViewsController } from "./use-data-views-state.core";
import { PT_BR_DATA_VIEWS_COPY } from "../../../pt-BR.data-display";
import { Box } from "../../layout/Box/Box.native";

/** The native toolbar band: the counter, Exibir, Exportar and the funnel, with the scope tabs below it. */
const meta: Meta<typeof ShellToolbar> = {
  title: "Data Display/DataViews/Export/Native",
  component: ShellToolbar,
  parameters: { layout: "padded" },
  tags: ["test", "component:DataViews"],
  decorators: [
    (Story) => (
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <DataViewsLayoutProvider canUseCards canUseList>
          <Box bg="paper" p={2} gap={2}>
            <Story />
          </Box>
        </DataViewsLayoutProvider>
      </DataViewsCopyProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj;

type Row = { id: string; cliente: string };
const QUERY = { page: 1, pageSize: 25, search: "" } as unknown as DataViewQuery;
const ROWS: Row[] = [
  { id: "1", cliente: "Maria" },
  { id: "2", cliente: "João" },
];
const SCOPES = [
  { id: "todos", label: "Todos" },
  { id: "atrasados", label: "Atrasados" },
  { id: "hoje", label: "Entregas de hoje" },
];

/** Waits a moment, as a host's file download would. */
const pretendExport = (_request: DataViewExportRequest): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 800));

/** A list screen's toolbar, its funnel and scope held here so every tap shows its effect. */
function ToolbarDemo({ compact = false, initiallySelected = [] }: { compact?: boolean; initiallySelected?: Row[] }): React.JSX.Element {
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [scope, setScope] = React.useState("todos");
  const [selectedRows, setSelectedRows] = React.useState<Row[]>(initiallySelected);
  const c = {
    resolvedSortFields: [{ value: "cliente", label: "Cliente" }],
    activeSortField: "cliente",
    activeSortOrder: "asc",
    hideableColumns: [{ id: "cliente", label: "Cliente" }],
    columnOrder: ["cliente"],
    gridColumns: [{ id: "cliente", header: "Cliente" }],
    state: { visibleColumns: ["cliente"] },
    patch: () => undefined,
    toggleColumn: () => undefined,
    selectedIds: new Set(selectedRows.map((row) => row.id)),
    selectedRows,
    selectAll: () => setSelectedRows(ROWS),
    clearSelection: () => setSelectedRows([]),
    filterOpen,
    setFilterOpen,
    activeFilterCount: filterOpen || initiallySelected.length > 0 ? 1 : 0,
    matched: ROWS,
    serverMode: true,
    serverTotalCount: 128,
    currentQuery: QUERY,
  } as unknown as DataViewsController<Row>;
  return (
    <>
      <ShellToolbar
        c={c}
        rows={ROWS}
        testIdPrefix="lista"
        showInline={false}
        compactControls={compact}
        exportConfig={{ onExport: pretendExport, formats: ["csv", "xlsx"] }}
      />
      <ScopeTabsSlot scopes={SCOPES} scopeFieldId="situacao" value={scope} onChange={setScope} testIdPrefix="lista" />
    </>
  );
}

/** The whole band: tap Exportar and its menu states the scope, then lists the host's two formats. */
export const Toolbar: Story = {
  render: () => <ToolbarDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId("lista-counter")).toHaveTextContent("2 de 128");
    await userEvent.click(canvas.getByTestId("lista-export-trigger"));
    const body = within(canvasElement.ownerDocument.body);
    await expect(await body.findByTestId("lista-export-scope")).toBeVisible();
    await expect(body.getAllByTestId(/^lista-export-(csv|xlsx|json)$/)).toHaveLength(2);
  },
};

/** The compact band a narrow screen draws: the triggers keep their icons and drop their words. */
export const Compact: Story = {
  render: () => <ToolbarDemo compact />,
};

/**
 * Two rows ticked under an applied filter: the band is the selection row, and its
 * clear button names what it clears, the selection (`copy.selection.clearSelection`),
 * never the filters' "Limpar filtros" (FUT-9037).
 */
export const Selection: Story = {
  render: () => <ToolbarDemo initiallySelected={ROWS} />,
  play: async ({ canvasElement }) => {
    const clear = await within(canvasElement).findByTestId("lista-clear-all");
    await expect(clear).toHaveTextContent(PT_BR_DATA_VIEWS_COPY.selection.clearSelection);
    await expect(clear).not.toHaveTextContent(PT_BR_DATA_VIEWS_COPY.filters.clearAll);
  },
};

/** Pressing "Limpar seleção" gives the band back to the browsing controls, the filter still counted on the funnel. */
export const ClearSelection: Story = {
  render: () => <ToolbarDemo initiallySelected={ROWS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const clear = await canvas.findByTestId("lista-clear-all");
    await expect(clear).toHaveTextContent(PT_BR_DATA_VIEWS_COPY.selection.clearSelection);
    await userEvent.click(clear);
    await expect(await canvas.findByTestId("lista-counter")).toHaveTextContent("2 de 128");
    await expect(canvas.queryByTestId("lista-clear-all")).not.toBeInTheDocument();
  },
};

/** Exportar alone, for a host that places it in its own header. */
export const ExportMenu: Story = {
  render: () => (
    <Box align="end">
      <DataViewsExportMenu
        config={{ onExport: pretendExport }}
        query={QUERY}
        totalCount={128}
        selectedIds={[]}
        columns={[{ id: "cliente", label: "Cliente" }]}
        testIdPrefix="lista"
      />
    </Box>
  ),
};

/**
 * The host's export fails: pick a format and the menu reopens on its error
 * line. Left out of the story tests, because the menu passes the host's
 * rejection on to the page's unhandled-rejection handler on purpose.
 */
export const ExportFailed: Story = {
  tags: ["!test"],
  render: () => (
    <Box align="end">
      <DataViewsExportMenu
        config={{ onExport: () => Promise.reject(new Error("A planilha não pôde ser gerada")) }}
        query={QUERY}
        totalCount={128}
        selectedIds={[]}
        columns={[{ id: "cliente", label: "Cliente" }]}
        testIdPrefix="lista"
      />
    </Box>
  ),
};
