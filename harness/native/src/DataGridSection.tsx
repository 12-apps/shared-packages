import { DataGrid } from '@12-apps/ui/data-display/DataGrid';
import type { GridColumn } from '@12-apps/ui/data-display/DataGrid';
import { PT_BR_DATA_GRID_COPY, PT_BR_DATA_STATE_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

interface Order extends Record<string, unknown> {
  id: number;
  pedido: string;
  cliente: string;
  total: number;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const COLUMNS: GridColumn<Order>[] = [
  { id: 'pedido', header: 'Pedido', accessor: 'pedido', width: 88 },
  { id: 'cliente', header: 'Cliente', accessor: 'cliente', minWidth: 120 },
  { id: 'total', header: 'Total', accessor: 'total', type: 'currency', width: 112, cell: ({ value }) => brl.format(Number(value)) },
];

const ORDERS: Order[] = Array.from({ length: 300 }, (_, index) => ({
  id: 1000 + index,
  pedido: `#${1000 + index}`,
  cliente: index % 3 === 0 ? 'Maria Aparecida dos Santos Oliveira' : `Cliente ${index + 1}`,
  total: 1234.56 + index,
}));

/**
 * FUT-7813: the native `DataGrid` through the PUBLISHED build. Four orders
 * with sorting, selection, a row detail and a pinned row; then three hundred,
 * past the virtualization threshold, drawn by a `FlatList`.
 */
export function DataGridSection(): React.JSX.Element {
  return (
    <Section title='DataGrid' testID='section-datagrid'>
      <DataGrid<Order>
        data-testid='datagrid-orders'
        ariaLabel='Pedidos'
        rows={ORDERS.slice(0, 4)}
        columns={COLUMNS}
        sorting={{ mode: 'client' }}
        selection={{ mode: 'multi' }}
        expansion={{ render: row => <Text>{`Detalhes do pedido ${row.pedido}`}</Text> }}
        pinnedRowId={1002}
        pinnedRowLabel='Salvo agora'
        emptyText={PT_BR_DATA_STATE_COPY.empty}
        copy={PT_BR_DATA_GRID_COPY}
      />
      <DataGrid<Order>
        data-testid='datagrid-long'
        ariaLabel='Todos os pedidos'
        rows={ORDERS}
        columns={COLUMNS}
        emptyText={PT_BR_DATA_STATE_COPY.empty}
        copy={PT_BR_DATA_GRID_COPY}
      />
    </Section>
  );
}
