import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, within } from 'storybook/test';

import { Table } from './Table.native';
import type { SortConfig, TableProps } from './Table.types.native';
import { Box } from '../../layout/Box/Box.native';

/**
 * The native table, part A (FUT-7903): sorting, selection, the loading and
 * empty states, a long pt-BR order list at 320, and a table wider than the
 * screen that scrolls sideways. Each sits on the theme's page ground, so the
 * night shots read as a screen does.
 */
const meta: Meta<typeof Table> = {
  title: 'Data Display/Table/Native',
  component: Table,
  parameters: { layout: 'fullscreen' },
  tags: ['test', 'component:Table'],
};

export default meta;
type Story = StoryObj;

const COLUMNS: NonNullable<TableProps['columns']> = [
  { key: 'pedido', label: 'Pedido', sortable: true, width: 96 },
  { key: 'cliente', label: 'Cliente', sortable: true },
  { key: 'total', label: 'Total', sortable: true, width: 96, align: 'right' },
];

const ROWS = [
  { id: 1041, pedido: '#1041', cliente: 'Maria Aparecida dos Santos Oliveira', total: 'R$ 42,90' },
  { id: 1042, pedido: '#1042', cliente: 'João', total: 'R$ 18,00' },
  { id: 1043, pedido: '#1043', cliente: 'Ana Beatriz', total: 'R$ 127,50' },
  { id: 1044, pedido: '#1044', cliente: 'Carlos Eduardo', total: 'R$ 9,90' },
];

const byKey = (rows: typeof ROWS, sort: SortConfig | undefined) => {
  if (!sort) return rows;
  const sign = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) =>
    String(a[sort.key as keyof (typeof ROWS)[number]]).localeCompare(String(b[sort.key as keyof (typeof ROWS)[number]])) * sign,
  );
};

const Orders: React.FC<Partial<TableProps>> = props => {
  const [sortConfig, setSortConfig] = React.useState<SortConfig | undefined>();
  const [selectedRows, setSelectedRows] = React.useState<(string | number)[]>([]);
  return (
    <Box p={2} bg="default" flex={1}>
      <Table
        emptyText="Nenhum pedido ainda"
        columns={COLUMNS}
        data={byKey(ROWS, sortConfig)}
        sortable
        sortConfig={sortConfig}
        onSortChange={(key, direction) => setSortConfig({ key, direction })}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        {...props}
      />
    </Box>
  );
};

export const SortAndSelect: Story = {
  render: () => <Orders />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Sort by Cliente' }));
    await expect(canvas.getByTestId('table-header-cliente-sort-asc')).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('checkbox', { name: 'select row 1' }));
    await expect(canvas.getByTestId('table-row-0')).toHaveAttribute('aria-selected', 'true');
  },
};

export const Loading: Story = { render: () => <Orders loading /> };

export const Empty: Story = { render: () => <Orders data={[]} /> };

export const Compact: Story = { render: () => <Orders density="compact" /> };

export const StickyHeaderScrolls: Story = {
  render: () => <Orders stickyHeader containerHeight={160} />,
};

export const WiderThanTheScreen: Story = {
  render: () => (
    <Orders
      columns={[...COLUMNS, { key: 'obs', label: 'Observação', width: 480 }]}
      data={ROWS.map(row => ({ ...row, obs: 'Sem cebola, entregar na portaria' }))}
    />
  ),
};
