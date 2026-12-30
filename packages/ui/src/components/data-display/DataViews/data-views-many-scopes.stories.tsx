import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { DataViewsCopyProvider } from "./data-views-copy-context";
import {
  answerOrders,
  BUSY_FIELDS,
  COLUMNS,
  EMPTY_QUERY,
  FIELDS,
  PERSISTENCE,
  SCOPES,
  type OrderRow,
} from "./data-views-many-scopes.stories.data";
import { DataViewsTableBase } from "./DataViewsTableBase";
import { PT_BR_DATA_VIEWS_COPY } from "../../../pt-BR";
import { Box } from "../../layout/Box";
import { settled } from "../../layout/ContentToolbar/MultiSelectDropdown.stories.data";

/**
 * A filter pill BOUND to the scopes (`bindsScopes`, FUT-8568): one selection, two
 * controls. None picked lights "Todos", one lights its tab, and two or more light
 * no tab while the pill names them.
 */
const meta: Meta<typeof BoundPill> = {
  title: "Data Display/DataViews/Many Scopes",
  component: BoundPill,
  parameters: { layout: "padded" },
  tags: ["test", "component:DataViews"],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The orders list over a "backend" that answers each query; `picked` is what its URL would say. */
function BoundPill({ picked, busy = false }: { picked: string[]; busy?: boolean }): React.JSX.Element {
  const [initialState] = useState(() => ({
    ...EMPTY_QUERY,
    visibleColumns: COLUMNS.map((column) => column.id),
    scopes: picked,
  }));
  const [answer, setAnswer] = useState(() => answerOrders({ ...EMPTY_QUERY, scopes: picked }));
  return (
    <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
      <Box bg="paper" p={2}>
        <DataViewsTableBase<OrderRow>
          persistence={PERSISTENCE}
          router={{ syncViewParam: () => undefined, refresh: () => undefined }}
          rows={answer.rows}
          columns={COLUMNS}
          fields={busy ? BUSY_FIELDS : FIELDS}
          getRowId={(row) => row.id}
          views={[]}
          initialState={initialState}
          scopes={SCOPES}
          scopeFieldId="situacao"
          inlineFilters
          dataTestId="pedidos"
          testIdPrefix="pedidos"
          server={{
            totalCount: answer.rows.length,
            page: 1,
            pageSize: 25,
            scopeCounts: answer.scopeCounts,
            onQueryChange: (query) => setAnswer(answerOrders(query)),
          }}
        />
      </Box>
    </DataViewsCopyProvider>
  );
}

/** The tabs a screen reader hears as selected. */
const litTabs = (canvas: ReturnType<typeof within>): string[] =>
  canvas
    .getAllByRole("tab")
    .filter((tab: HTMLElement) => tab.getAttribute("aria-selected") === "true")
    .map((tab: HTMLElement) => tab.id);

/** Nothing picked: "Todos" is lit and the pill is bare. */
export const NoScope: Story = { args: { picked: [] } };

/** One picked: its tab is lit and the pill says it, in the pill's own word. */
export const OneScope: Story = { args: { picked: ["cancelled"] } };

/** Two picked: no tab is lit, the pill names both, and a tab puts the list back to one. */
export const TwoScopes: Story = { args: { picked: ["wait", "prep"] } };

/** The whole round: none lit, then one tab, then "Todos". The counts never move. */
export const TabReplacesThePicks: Story = {
  args: { picked: ["wait", "prep"] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(litTabs(canvas)).toEqual([]);
    await expect(canvas.getByTestId("pedidos-scope-count-prep")).toHaveTextContent("3");
    await userEvent.click(canvas.getByTestId("pedidos-scope-done"));
    await waitFor(() => expect(litTabs(canvas)).toEqual(["pedidos-scope-tab-done"]));
    await expect(canvas.getByTestId("pedidos-scope-count-prep")).toHaveTextContent("3");
    await userEvent.click(canvas.getByTestId("pedidos-scope-all"));
    await waitFor(() => expect(litTabs(canvas)).toEqual(["pedidos-scope-tab-all"]));
  },
};

/** Four picked: the pill sheds into "Mais", and its long name stays inside that panel. */
export const FourScopesInTheMorePanel: Story = {
  args: { picked: ["wait", "prep", "done", "cancelled"] },
  parameters: { realWindow: { width: 768, height: 1024 } },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await page.findByTestId("pedidos-more-filters"));
    const pill = await page.findByTestId("pedidos-more-situacao");
    await expect(pill).toHaveTextContent("Situação: Aguardando pgto, Em preparo (+2)");
    const right = (element: Element | null): number => element?.getBoundingClientRect().right ?? 0;
    await settled(pill);
    await expect(right(pill)).toBeLessThanOrEqual(right(pill.parentElement) + 0.5);
  },
};

/** Five filters: the bound pill has no spare room to grow into. */
export const BusyBar: Story = { args: { picked: [], busy: true } };

/** Opens the bound pill and makes three picks: it keeps its word and its width, so no neighbour is pushed out. */
async function pickThree(canvasElement: HTMLElement): Promise<void> {
  const page = within(canvasElement.ownerDocument.body);
  const pill = await page.findByTestId("pedidos-filter-situacao");
  const width = pill.getBoundingClientRect().width;
  await userEvent.click(pill);
  // An option is a menu item on the web and a checkbox on native.
  const option = (name: string): HTMLElement =>
    page.queryByRole("menuitem", { name }) ?? page.getByRole("checkbox", { name });
  for (const name of ["Aguardando pgto", "Em preparo", "Entregue"]) {
    await userEvent.click(await waitFor(() => option(name)));
    await waitFor(() => expect(pill).toHaveAccessibleName(expect.stringContaining(name)));
    await expect(pill).toHaveTextContent(/^Situação$/);
    await expect(pill.getBoundingClientRect().width).toBeCloseTo(width, 0);
  }
}

const OPEN_AT_1000: Story = { args: { picked: [], busy: true }, parameters: { realWindow: { width: 1000, height: 800 } } };

/** Three picks made with the menu open leave the bar as it was. */
export const PicksHoldTheBar: Story = { ...OPEN_AT_1000, play: ({ canvasElement }) => pickThree(canvasElement) };

/** At the close "Mais" takes the pill, and the focus with it. Web only: native has no DOM focus. */
export const TheFocusFollowsThePill: Story = {
  ...OPEN_AT_1000,
  tags: ["native-skip"],
  play: async ({ canvasElement }) => {
    await pickThree(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(page.getByTestId("pedidos-more-filters")).toHaveFocus());
    await expect(page.queryByTestId("pedidos-filter-situacao")).toBeNull();
  },
};
