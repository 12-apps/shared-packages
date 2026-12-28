import { DescriptionItem } from '@12-apps/ui/data-display/DescriptionItem';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Pagination } from '@12-apps/ui/navigation/Pagination';
import * as React from 'react';

import { Section } from './Section';

/** A record's fields and the pages of its list; the first field reads the page and size back. */
export function RecordSections(): React.JSX.Element {
  const [page, setPage] = React.useState(1);
  const [size, setSize] = React.useState(10);
  return (
    <Section title="DescriptionItem and Pagination" testID="section-records">
      <Stack gap={1}>
        <DescriptionItem label="Exibindo" value={`Página ${page}, ${size} por página`} testID="record-shown" />
        <DescriptionItem orientation="horizontal" label="Pedidos" value={200} testID="record-horizontal" />
      </Stack>
      <Pagination
        page={page}
        count={20}
        onChange={(_event, next) => setPage(next)}
        showItemsPerPage
        pageSizeLabel="Itens por página"
        itemsPerPage={size}
        onItemsPerPageChange={setSize}
        testID="record-pages"
      />
      <Pagination page={1} count={3} disabled onChange={(_event, next) => setPage(next)} pageSizeLabel="Itens por página" testID="record-pages-disabled" />
    </Section>
  );
}
