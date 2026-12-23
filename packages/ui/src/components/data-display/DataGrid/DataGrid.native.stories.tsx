import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { PT_BR_DATA_GRID_COPY, PT_BR_DATA_STATE_COPY } from '../../../pt-BR';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import { DataGrid } from './DataGrid.native';
import type { DataGridProps, GridColumn } from './DataGrid.types.native';

/**
 * The native grid (FUT-7813): a pt-BR order list with sorting, selection and
 * a pinned row, a row detail, a list long enough to virtualize, a grid wider
 * than the screen that scrolls sideways, and the three placeholders. Each sits
 * on the theme's page ground, so the night shots read as a screen does.
 */
const meta: Meta<typeof DataGrid> = {
  title: 'Dashboards/DataGrid/Native',
  component: DataGrid,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:DataGrid'],
};

export default meta;
type Story = StoryObj;

interface Order extends Record<string, unknown> {
  id: number;
  pedido: string;
  cliente: string;
  status: string;
  total: number;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const COLUMNS: GridColumn<Order>[] = [
  { id: 'pedido', header: 'Pedido', accessor: 'pedido', width: 88 },
  { id: 'cliente', header: 'Cliente', accessor: 'cliente', minWidth: 120 },
  { id: 'total', header: 'Total', accessor: 'total', type: 'currency', width: 112, cell: ({ value }) => brl.format(Number(value)) },
];

const ORDERS: Order[] = [
  { id: 1041, pedido: '#1041', cliente: 'Maria Aparecida dos Santos Oliveira', status: 'Pago', total: 42.9 },
  { id: 1042, pedido: '#1042', cliente: 'João', status: 'Pendente', total: 18 },
  { id: 1043, pedido: '#1043', cliente: 'Ana Beatriz', status: 'Pago', total: 127.5 },
  { id: 1044, pedido: '#1044', cliente: 'Carlos Eduardo', status: 'Cancelado', total: 9.9 },
];

const Orders: React.FC<Partial<DataGridProps<Order>>> = props => (
  <Box p={2} bg="default" flex={1}>
    <DataGrid<Order>
      rows={ORDERS}
      columns={COLUMNS}
      emptyText={PT_BR_DATA_STATE_COPY.empty}
      copy={PT_BR_DATA_GRID_COPY}
      ariaLabel="Pedidos"
      {...props}
    />
  </Box>
);

export const SortSelectAndPin: Story = {
  render: () => (
    <Orders
      sorting={{ mode: 'client' }}
      selection={{ mode: 'multi' }}
      pinnedRowId={1043}
      pinnedRowLabel="Salvo agora"
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('datagrid-row-0')).toHaveAttribute('data-pinned', 'true');
    await userEvent.click(canvas.getByRole('button', { name: 'Ordenar por Cliente, sem ordenação' }));
    await waitFor(() => expect(canvas.getByTestId('datagrid-header-cliente')).toHaveAttribute('aria-sort', 'ascending'));
    await userEvent.click(canvas.getByRole('checkbox', { name: PT_BR_DATA_GRID_COPY.selectRow(2) }));
    await waitFor(() => expect(canvas.getByTestId('datagrid-row-1')).toHaveAttribute('aria-selected', 'true'));
  },
};

export const RowDetail: Story = {
  render: () => (
    <Orders
      expansion={{
        render: (row: Order) => <Text>{`Status: ${row.status}`}</Text>,
        isRowExpandable: (row: Order) => row.status !== 'Cancelado',
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole('button', { name: PT_BR_DATA_GRID_COPY.expandRow })[0]!);
    await expect(await canvas.findByText('Status: Pago')).toBeInTheDocument();
    await expect(canvas.queryByTestId('datagrid-row-3-expand')).toBeNull();
  },
};

const MANY: Order[] = Array.from({ length: 500 }, (_, index) => ({
  id: 2000 + index,
  pedido: `#${2000 + index}`,
  cliente: index % 3 === 0 ? 'Maria Aparecida dos Santos Oliveira' : `Cliente ${index + 1}`,
  status: index % 2 === 0 ? 'Pago' : 'Pendente',
  total: 1234.56 + index,
}));

export const LongListVirtualized: Story = {
  render: () => <Orders rows={MANY} sorting={{ mode: 'client' }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const rows = canvas.getAllByRole('row').filter(row => !row.closest('[data-slot="header"]'));
    await expect(rows.length).toBeLessThan(100);
    await expect(canvas.getByTestId('datagrid-cell-0-total')).toHaveTextContent(/1\.234,56/);
  },
};

const WIDE: GridColumn<Order>[] = [
  ...COLUMNS,
  { id: 'status', header: 'Status', accessor: 'status', width: 160 },
  { id: 'nota', header: 'Observação', accessor: 'cliente', width: 240 },
];

export const WiderThanTheScreen: Story = {
  render: () => <Orders columns={WIDE} />,
};

export const Loading: Story = { render: () => <Orders loading /> };

export const Failed: Story = { render: () => <Orders error="Não foi possível carregar os pedidos" /> };

export const Empty: Story = { render: () => <Orders rows={[]} /> };
