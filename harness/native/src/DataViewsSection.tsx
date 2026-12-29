import {
  DataViewsCopyProvider,
  DataViewsTableBase,
  type DataViewColumn,
  type DataViewPersistence,
  type DataViewQuery,
  type DataViewRouter,
  type DataViewServer,
  type FilterFieldConfig,
  type QuickFilterConfig,
  type SavedViewSummary,
} from '@12-apps/ui/data-display/DataViews';
import { PT_BR_DATA_VIEWS_COPY } from '@12-apps/ui/pt-BR';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { View } from 'react-native';

import { Section } from './Section';

interface Comanda extends Record<string, unknown> {
  id: string;
  pedido: string;
  total: number;
  situacao: string;
}

/** 45 comandas, so a page of 20 leaves a pager of three pages. */
const ALL: Comanda[] = Array.from({ length: 45 }, (_, index) => ({
  id: String(index + 1),
  pedido: `Comanda ${index + 1}`,
  total: ((index * 37) % 90) + 10,
  situacao: index % 3 === 0 ? 'fechada' : 'aberta',
}));

export const PAGE_SIZE = 20;

const COLUMNS: DataViewColumn<Comanda>[] = [
  { id: 'pedido', header: 'Comanda', accessor: 'pedido', searchable: true },
  { id: 'total', header: 'Total', accessor: 'total' },
  { id: 'situacao', header: 'Situação', accessor: 'situacao' },
];

const SITUACAO: FilterFieldConfig<Comanda> = {
  id: 'situacao',
  label: 'Situação',
  options: [
    { value: 'aberta', label: 'Aberta' },
    { value: 'fechada', label: 'Fechada' },
  ],
};

const QUICK: QuickFilterConfig[] = [{ id: 'fechadas', label: 'Fechadas', fieldId: 'situacao', value: 'fechada' }];

const STATE = { search: '', pills: {}, ranges: {}, sortBy: [], visibleColumns: ['pedido', 'total', 'situacao'] };

const VIEWS: SavedViewSummary[] = [
  { id: 'todas', name: 'Todas', description: null, state: STATE, shared: false, pinned: false, isDefault: true, isOwner: true },
];

const PERSISTENCE: DataViewPersistence = {
  create: async () => ({ ok: true }),
  update: async () => ({ ok: true }),
  remove: async () => ({ ok: true }),
};

const ROUTER: DataViewRouter = { syncViewParam: () => undefined, refresh: () => undefined };

const FIRST: DataViewQuery = { search: '', pills: {}, ranges: {}, sortBy: [], page: 1, pageSize: PAGE_SIZE };

/** What the host's backend would answer: the query's matches, sorted, one page of them. */
export function answer(query: DataViewQuery): { rows: Comanda[]; total: number } {
  const word = query.search.trim().toLowerCase();
  const situacoes = query.pills.situacao ?? [];
  const matched = ALL.filter(
    (row) =>
      (word === '' || row.pedido.toLowerCase().includes(word)) &&
      (situacoes.length === 0 || situacoes.includes(row.situacao)),
  );
  const sort = query.sortBy[0];
  const sorted = sort
    ? [...matched].sort((one, other) => {
        const key = sort.id as keyof Comanda;
        const order = String(one[key]).localeCompare(String(other[key]), 'pt-BR', { numeric: true });
        return sort.dir === 'desc' ? -order : order;
      })
    : matched;
  const start = (query.page - 1) * query.pageSize;
  return { rows: sorted.slice(start, start + query.pageSize), total: matched.length };
}

/** The table itself, for whoever keeps its query: this section, or the list search of `RouteSections`. */
export function ComandasTable({ rows, server }: { rows: Comanda[]; server: DataViewServer }): React.JSX.Element {
  return (
    <View style={{ height: 640 }}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <DataViewsTableBase<Comanda>
          persistence={PERSISTENCE}
          router={ROUTER}
          rows={rows}
          columns={COLUMNS}
          fields={[SITUACAO]}
          quickFilters={QUICK}
          inlineFilters
          server={server}
          getRowId={(row) => row.id}
          views={VIEWS}
          initialViewId="todas"
          dataTestId="comandas"
          testIdPrefix="comandas"
          sortFields={[
            { value: 'pedido', label: 'Comanda' },
            { value: 'total', label: 'Total' },
          ]}
          selectable
          bulkActions={(selected) => (
            <Text testID="comandas-bulk">{selected.map((row) => row.pedido).join(', ')}</Text>
          )}
        />
      </DataViewsCopyProvider>
    </View>
  );
}

/**
 * The whole native DataViews table from the PUBLISHED tarball (FUT-7943): the
 * filter bar with its quick chip, the toolbar, the grid and the pager, in
 * server mode, where this section plays the backend.
 */
export function DataViewsSection(): React.JSX.Element {
  const [query, setQuery] = React.useState<DataViewQuery>(FIRST);
  const page = React.useMemo(() => answer(query), [query]);
  const server = React.useMemo(
    () => ({ totalCount: page.total, page: query.page, pageSize: PAGE_SIZE, onQueryChange: setQuery }),
    [page.total, query.page],
  );
  return (
    <Section title="DataViews" testID="section-data-views">
      <Text testID="data-views-query">{`${query.search || '-'} | ${(query.pills.situacao ?? []).join(',') || '-'} | ${query.page}`}</Text>
      <ComandasTable rows={page.rows} server={server} />
    </Section>
  );
}
