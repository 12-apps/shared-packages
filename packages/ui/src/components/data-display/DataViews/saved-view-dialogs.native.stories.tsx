import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, screen, userEvent } from 'storybook/test';

import { DataViewsCopyProvider } from './data-views-copy-context';
import type { DataViewColumn, DataViewState, FilterFieldConfig, SavedViewSummary } from './data-views-types';
import { DeleteViewDialog } from './DeleteViewDialog.native';
import { ManageViewsDialog } from './ManageViewsDialog.native';
import { SaveViewModal } from './SaveViewModal.native';
import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { PT_BR_CONFIRM_ACTION_COPY } from '../../../pt-BR.shared';

/** The native saved-view dialogs (save or edit, manage, delete), each open on a phone. */
const meta: Meta = {
  title: 'Data Display/DataViews/SavedViewDialogs/Native',
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:DataViews'],
  decorators: [
    (Story) => (
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <Story />
      </DataViewsCopyProvider>
    ),
  ],
};

export default meta;
type Story = StoryObj;

interface Row extends Record<string, unknown> {
  id: string;
  name: string;
  status: string;
}

const columns: DataViewColumn<Row>[] = [
  { id: 'name', header: 'Nome' },
  { id: 'status', header: 'Status' },
  { id: 'total', header: 'Total' },
];

const fields: FilterFieldConfig<Row>[] = [
  {
    id: 'status',
    label: 'Status',
    options: [
      { value: 'PAID', label: 'Pago' },
      { value: 'OPEN', label: 'Em aberto' },
    ],
  },
];

const changed: DataViewState = {
  search: 'comanda 12',
  pills: { status: ['PAID', 'OPEN'] },
  sortBy: [],
  visibleColumns: ['name', 'status'],
};
const plain: DataViewState = { search: '', pills: {}, sortBy: [], visibleColumns: ['name', 'status', 'total'] };

const views: SavedViewSummary[] = [
  {
    id: 'v1',
    name: 'Pagos hoje',
    description: 'Só as comandas que já fecharam',
    state: changed,
    shared: true,
    pinned: true,
    isDefault: true,
    isOwner: true,
  },
  { id: 'v2', name: 'Em aberto', description: null, state: plain, shared: false, pinned: false, isDefault: false, isOwner: true },
  {
    id: 'v3',
    name: 'Da equipe da cozinha, com um nome bem comprido',
    description: 'Criada por outra pessoa',
    state: plain,
    shared: true,
    pinned: false,
    isDefault: false,
    isOwner: false,
  },
];

const noop = () => undefined;

/** Saving a new view: the preview lists the filters and columns being kept. */
export const SaveCreate: Story = {
  render: () => (
    <SaveViewModal<Row> open onClose={noop} currentState={changed} fields={fields} columns={columns} onSave={noop} testIdPrefix="views" />
  ),
  play: async () => {
    await expect(await screen.findByTestId('views-save-submit')).toHaveAttribute('aria-disabled', 'true');
  },
};

/** Saving with nothing changed: the preview warns that the view keeps nothing. */
export const SaveEmpty: Story = {
  render: () => (
    <SaveViewModal<Row> open onClose={noop} currentState={plain} fields={fields} columns={columns} onSave={noop} testIdPrefix="views" />
  ),
};

/** Editing a view: the form is seeded and every flag is on. */
export const SaveEdit: Story = {
  render: () => (
    <SaveViewModal<Row>
      open
      onClose={noop}
      currentState={changed}
      fields={fields}
      columns={columns}
      editing={views[0]}
      onSave={noop}
      testIdPrefix="views"
    />
  ),
};

/** The host refuses: the dialog stays open and says why. */
export const SaveFailed: Story = {
  render: () => (
    <SaveViewModal<Row>
      open
      onClose={noop}
      currentState={changed}
      fields={fields}
      columns={columns}
      editing={views[1]}
      onSave={() => Promise.reject(new Error('Já existe uma visão com esse nome.'))}
      testIdPrefix="views"
    />
  ),
  play: async () => {
    await userEvent.click(await screen.findByTestId('views-save-submit'));
    await expect(await screen.findByText('Já existe uma visão com esse nome.')).toBeInTheDocument();
  },
};

/** Managing views: tags, a read-only row for someone else's view, edit and delete. */
export const Manage: Story = {
  render: () => (
    <ManageViewsDialog
      confirmCopy={PT_BR_CONFIRM_ACTION_COPY}
      open
      onClose={noop}
      views={views}
      onEdit={noop}
      onDelete={noop}
      testIdPrefix="views"
    />
  ),
};

/** No saved views yet. */
export const ManageEmpty: Story = {
  render: () => (
    <ManageViewsDialog
      confirmCopy={PT_BR_CONFIRM_ACTION_COPY}
      open
      onClose={noop}
      views={[]}
      onEdit={noop}
      onDelete={noop}
      testIdPrefix="views"
    />
  ),
};

/** Deleting a shared default view: the shared warning shows. */
export const Delete: Story = {
  render: () => (
    <DeleteViewDialog view={views[0] ?? null} onClose={noop} onConfirm={noop} entityLabel="Os pedidos" testIdPrefix="views" />
  ),
};
