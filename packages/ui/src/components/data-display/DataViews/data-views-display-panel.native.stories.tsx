import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { DataViewsCopyProvider } from './data-views-copy-context';
import { DataViewsDisplayPanel, type DisplayPanelView } from './data-views-display-panel.native';
import { DataViewsLayoutProvider } from './data-views-layout-context.native';
import type { DataViewState, SavedViewSummary } from './data-views-types';
import type { DataViewsController } from './use-data-views-state.core';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { Box } from '../../layout/Box/Box.native';

/** The native "Exibir" panel: the trigger, the three tabs, the saved views and the save footer. */
const meta: Meta<typeof DataViewsDisplayPanel> = {
  title: 'Data Display/DataViews/Display/Native',
  component: DataViewsDisplayPanel,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:DataViews'],
  decorators: [
    (Story) => (
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <DataViewsLayoutProvider canUseCards canUseList>
          <Box bg="paper" p={2} align="end">
            <Story />
          </Box>
        </DataViewsLayoutProvider>
      </DataViewsCopyProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj;

type Row = { id: string };
const COLUMNS = [
  { id: 'cliente', label: 'Cliente' },
  { id: 'total', label: 'Total' },
  { id: 'situacao', label: 'Situação' },
  { id: 'entrega', label: 'Entrega prevista para o cliente' },
];
const SAVED = (id: string, name: string, pinned = false): SavedViewSummary => ({
  id, name, description: null, state: {} as DataViewState, shared: false, pinned, isDefault: false, isOwner: true,
});

/** A list screen's state, held here so every tap shows its effect. */
function PanelDemo(): React.JSX.Element {
  const [order, setOrder] = React.useState(COLUMNS.map((column) => column.id));
  const [visible, setVisible] = React.useState(['cliente', 'total', 'situacao']);
  const [sort, setSort] = React.useState<{ id: string; dir: 'asc' | 'desc' }>({ id: 'cliente', dir: 'asc' });
  const [views, setViews] = React.useState([SAVED('a', 'Atrasados', true), SAVED('b', 'Entregas de hoje')]);
  const [active, setActive] = React.useState<string | null>('a');
  const c = {
    resolvedSortFields: [{ value: 'cliente', label: 'Cliente' }, { value: 'total', label: 'Total' }],
    activeSortField: sort.id,
    activeSortOrder: sort.dir,
    hideableColumns: COLUMNS,
    columnOrder: order,
    state: { visibleColumns: visible },
    toggleColumn: (id: string, on: boolean) => setVisible((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id))),
    patch: (changes: { order?: string[]; visibleColumns?: string[]; sortBy?: Array<{ id: string; dir: 'asc' | 'desc' }> }) => {
      if ('order' in changes) setOrder(changes.order ?? COLUMNS.map((column) => column.id));
      if (changes.visibleColumns) setVisible(changes.visibleColumns);
      if (changes.sortBy?.[0]) setSort(changes.sortBy[0]);
    },
  } as unknown as DataViewsController<Row>;
  const view: DisplayPanelView = {
    activeViewName: views.find((v) => v.id === active)?.name,
    dirty: visible.length !== 3 || sort.dir === 'desc',
    onReset: () => setVisible(['cliente', 'total', 'situacao']),
    onUpdate: () => undefined,
    onSaveAs: () => undefined,
    nav: {
      views,
      activeViewId: active,
      onSelectView: setActive,
      onEditView: () => undefined,
      onPatchView: (target, changes) => setViews((all) => all.map((v) => (v.id === target.id ? { ...v, ...changes } : v))),
      onDeleteView: (target) => setViews((all) => all.filter((v) => v.id !== target.id)),
    },
  };
  return <DataViewsDisplayPanel c={c} view={view} testIdPrefix="pedidos" />;
}

/** Opened on its columns tab; a column shown dirties the view, the sort tab and the views drill-down follow. */
export const Panel: Story = {
  render: () => <PanelDemo />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByTestId('pedidos-display-trigger'));
    await userEvent.click(await body.findByTestId('pedidos-column-toggle-entrega'));
    await expect(body.getByTestId('pedidos-column-toggle-entrega')).toHaveAttribute('aria-checked', 'true');
    await expect(body.getByTestId('pedidos-display-dirty')).toBeInTheDocument();
    await userEvent.click(body.getByTestId('pedidos-display-tab-sort'));
    await userEvent.click(body.getByTestId('pedidos-sort-dir-desc'));
    await expect(body.getByTestId('pedidos-sort-dir-desc')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(body.getByTestId('pedidos-display-view-toggle'));
    await userEvent.click(body.getByTestId('pedidos-view-b-menu'));
    await expect(body.getByTestId('pedidos-view-actions')).toBeInTheDocument();
  },
};

/** The trigger alone, icon only: the toolbar's second degradation step. */
export const Compact: Story = {
  render: () => <DataViewsDisplayPanel c={{ resolvedSortFields: [], hideableColumns: [], columnOrder: [], state: { visibleColumns: [] } } as unknown as DataViewsController<Row>} compact testIdPrefix="pedidos" />,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('pedidos-display-trigger')).toHaveAttribute('aria-label', PT_BR_DATA_VIEWS_COPY.display.trigger);
  },
};
