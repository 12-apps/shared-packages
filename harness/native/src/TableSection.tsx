import { Table } from '@12-apps/ui/data-display/Table';
import * as React from 'react';

import { Section } from './Section';

const COLUMNS = [
  { key: 'pedido', label: 'Pedido' },
  { key: 'cliente', label: 'Cliente' },
  { key: 'total', label: 'Total' },
];
const WIDE_COLUMNS = [
  ...COLUMNS,
  { key: 'canal', label: 'Canal' },
  { key: 'pagamento', label: 'Pagamento' },
  { key: 'obs', label: 'Observação' },
];
const ROWS = Array.from({ length: 1000 }, (_, index) => ({
  id: index,
  pedido: `#${index + 1}`,
  cliente: `Cliente ${index + 1}`,
  total: `R$ ${index + 1},00`,
}));
const WIDE_ROWS = ROWS.slice(0, 3).map(row => ({ ...row, canal: 'Balcão', pagamento: 'Pix', obs: 'Sem cebola' }));

const FIXED_ROWS = WIDE_ROWS.map(row => ({ ...row, pedido: `Pedido ${row.pedido} com um nome longo` }));

/** A thousand virtual rows in a table 320 px tall, and a responsive table whose column menu brings back the columns a phone hides, and one whose first column stays. */
export function TableSection(): React.JSX.Element {
  return (
    <Section title='Table' testID='section-table'>
      <Table
        testID='table-virtual'
        emptyText='Nenhum pedido'
        columns={COLUMNS}
        data={ROWS}
        virtualScrolling
        containerHeight={320}
      />
      <Table
        testID='table-responsive'
        emptyText='Nenhum pedido'
        columns={WIDE_COLUMNS}
        data={WIDE_ROWS}
        responsive
        columnPriorities={[1, 2, 3, 4, 5, 6]}
      />
      <Table
        testID='table-fixed'
        emptyText='Nenhum pedido'
        columns={WIDE_COLUMNS.map((column, at) => (at === 0 ? { ...column, minWidth: 400 } : column))}
        data={FIXED_ROWS}
        fixedColumns={{ left: 1 }}
      />
    </Section>
  );
}
