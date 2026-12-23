import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Table } from './Table.native';
import type { SortConfig, TableProps } from './Table.types.native';
import { Box } from '../../layout/Box/Box.native';

/**
 * The native table. Part A (FUT-7903): sorting, selection, the loading and
 * empty states, a long pt-BR order list at 320, and a table wider than the
 * screen that scrolls sideways. Part B (FUT-7904): a thousand virtual rows,
 * responsive columns with their menu, the variants, and glow and pulse. Each
 * sits on the theme's page ground, so the night shots read as a screen does.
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
    // Each sort button says its direction (FUT-8559), inside its column header (FUT-8553).
    await expect(canvas.getAllByRole('columnheader')).toHaveLength(4);
    await userEvent.click(canvas.getByRole('button', { name: 'Sort by Cliente, not sorted' }));
    await expect(canvas.getByTestId('table-header-cliente-sort-asc')).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Sort by Cliente, sorted ascending' })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('checkbox', { name: 'select row 1' }));
    await expect(canvas.getByTestId('table-row-0')).toHaveAttribute('aria-selected', 'true');
  },
};

export const Loading: Story = { render: () => <Orders loading /> };

export const Empty: Story = { render: () => <Orders data={[]} /> };

/** Where each header label sits in its header, and the header row's height. */
const headerGeometry = (canvasElement: HTMLElement) => {
  const headers = within(canvasElement).getAllByRole('columnheader');
  const offsets = headers.flatMap(header => {
    const label = within(header).queryAllByText(/./)[0];
    if (!label) return [];
    const box = header.getBoundingClientRect();
    const text = label.getBoundingClientRect();
    return [text.top + text.height / 2 - (box.top + box.height / 2)];
  });
  const row = within(canvasElement).getAllByRole('row')[0] as HTMLElement;
  return { offsets, height: row.getBoundingClientRect().height };
};

/** A sort button's label is centred in its header like a plain one, before and after a sort. */
export const Compact: Story = {
  render: () => <Orders density="compact" />,
  play: async ({ canvasElement }) => {
    const before = headerGeometry(canvasElement);
    for (const offset of before.offsets) await expect(Math.abs(offset)).toBeLessThan(1);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Sort by Cliente, not sorted' }));
    const after = headerGeometry(canvasElement);
    for (const offset of after.offsets) await expect(Math.abs(offset)).toBeLessThan(1);
    await expect(after.height).toBe(before.height);
  },
};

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

const MANY = Array.from({ length: 1000 }, (_, index) => ({
  id: 2000 + index,
  pedido: `#${2000 + index}`,
  cliente: index % 3 === 0 ? 'Maria Aparecida dos Santos Oliveira' : `Cliente ${index + 1}`,
  total: `R$ ${(9.9 + index).toFixed(2).replace('.', ',')}`,
}));

export const VirtualThousandRows: Story = {
  render: () => <Orders data={MANY} virtualScrolling containerHeight={320} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('#2000')).toBeInTheDocument();
    await expect(canvas.queryByText('#2999')).toBeNull();
  },
};

/** A 19-character amount in the 96 px Total column (FUT-8543): the column grows to it, nothing paints over Cliente. */
export const LongAmount: Story = {
  render: () => (
    <Orders
      aria-label="Pedidos"
      data={ROWS.map((row, index) => (index === 0 ? { ...row, total: 'R$ 1.234.567.890,12' } : row))}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('table', { name: 'Pedidos' })).toBeInTheDocument();
    const text = canvas.getByText('R$ 1.234.567.890,12').getBoundingClientRect();
    const cell = (canvas.getByText('R$ 1.234.567.890,12').parentElement as HTMLElement).getBoundingClientRect();
    await expect(text.left).toBeGreaterThanOrEqual(cell.left);
    await expect(text.right).toBeLessThanOrEqual(cell.right);
  },
};

const WIDE_COLUMNS: NonNullable<TableProps['columns']> = [
  ...COLUMNS,
  { key: 'canal', label: 'Canal' },
  { key: 'pagamento', label: 'Pagamento' },
  { key: 'obs', label: 'Observação' },
];
const WIDE_ROWS = ROWS.map(row => ({ ...row, canal: 'Balcão', pagamento: 'Pix', obs: 'Sem cebola' }));

export const ResponsiveColumnMenu: Story = {
  render: () => <Orders columns={WIDE_COLUMNS} data={WIDE_ROWS} responsive columnPriorities={[1, 2, 3, 4, 5, 6]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    if (window.innerWidth >= 1200) return;
    await userEvent.click(canvas.getByRole('button', { name: 'Show or hide columns' }));
    await userEvent.click(await within(document.body).findByRole('menuitemcheckbox', { name: 'Observação' }));
    await expect(canvas.getByTestId('table-header-obs')).toBeInTheDocument();
  },
};

/** Every hidden column shown again: the menu stays, so one can be hidden again (FUT-8634). */
export const AllColumnsShown: Story = {
  render: () => <Orders columns={WIDE_COLUMNS} data={WIDE_ROWS} responsive columnPriorities={[1, 2, 3, 4, 5, 6]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    if (window.innerWidth >= 900) return;
    await userEvent.click(canvas.getByRole('button', { name: 'Show or hide columns' }));
    for (const name of ['Canal', 'Pagamento', 'Observação']) {
      await userEvent.click(await within(document.body).findByRole('menuitemcheckbox', { name }));
    }
    await expect(canvas.getByTestId('table-header-obs')).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Show or hide columns' })).toBeInTheDocument();
  },
};

/** `containerHeight` 320 with the column bar on a phone: the table stays 320 tall, the rows take the rest (FUT-8556). */
export const ContainerHeightWithColumnBar: Story = {
  render: () => (
    <Orders
      columns={WIDE_COLUMNS}
      data={[...WIDE_ROWS, ...WIDE_ROWS.map(row => ({ ...row, id: row.id + 100, pedido: `#${row.id + 100}` }))]}
      responsive
      columnPriorities={[1, 2, 3, 4, 5, 6]}
      stickyHeader
      containerHeight={320}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The bar is measured after the first layout, so the height settles a frame later.
    await waitFor(() => expect(canvas.getByTestId('table').getBoundingClientRect().height).toBeCloseTo(320, 0));
  },
};

export const Variants: Story = {
  render: () => (
    <Box p={2} bg="default" flex={1} gap={2}>
      {(['striped', 'glass', 'minimal', 'gradient'] as const).map(variant => (
        <Table
          key={variant}
          testID={`table-${variant}`}
          variant={variant}
          stripeColor={variant === 'striped' ? 'primary' : undefined}
          emptyText="Nenhum pedido ainda"
          columns={COLUMNS}
          data={ROWS}
        />
      ))}
    </Box>
  ),
};

export const GlowAndPulse: Story = {
  render: () => (
    <Box p={2} bg="default" flex={1} gap={2}>
      <Table testID="table-glow" glow emptyText="Nenhum pedido ainda" columns={COLUMNS} data={ROWS} />
      <Table testID="table-pulse" pulse emptyText="Nenhum pedido ainda" columns={COLUMNS} data={ROWS} />
    </Box>
  ),
};
