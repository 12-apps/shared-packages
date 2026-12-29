import { ListSearchProvider, useListSearch, useServerDataViews } from '@12-apps/app-shell/react/server-data-views';
import { bindErrorReporter } from '@12-apps/observability-frontend/report';
import { createRouteErrorBoundary } from '@12-apps/observability-frontend/react';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import type { DataViewQuery } from '@12-apps/ui/data-display/DataViews';
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { answer, ComandasTable, PAGE_SIZE } from './DataViewsSection';
import { Section } from './Section';

const RouteErrorBoundary = createRouteErrorBoundary({
  fallback: ({ reload }) => (
    <ErrorState
      title="Algo deu errado"
      message="Não foi possível abrir esta tela."
      onRetry={reload}
      retryLabel="Tentar de novo"
      testID="route-crashed"
    />
  ),
});

/** A screen that counts, so a route mounted again is told from one that only drew again. */
function CountingRoute(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  const [broken, setBroken] = React.useState(false);
  if (broken) throw new Error('the route broke');
  return (
    <>
      <Text testID="route-count">{`Cliques: ${count}`}</Text>
      <Button testID="route-add" onPress={() => setCount((n) => n + 1)}>
        Contar
      </Button>
      <Button testID="route-break" onPress={() => setBroken(true)}>
        Quebrar
      </Button>
    </>
  );
}

/** The crash's `error.source` tag. A detail's values are `unknown`: a caller of `./report` sends any it likes. */
function sourceOf(tags: unknown): string {
  return String(Object.entries(tags ?? {}).find(([key]) => key === 'error.source')?.[1] ?? '-');
}

function CrashSection(): React.JSX.Element {
  const [reported, setReported] = React.useState('none');
  React.useEffect(() => {
    bindErrorReporter((error, detail) =>
      setReported(`${error instanceof Error ? error.message : String(error)} | ${sourceOf(detail?.tags)}`),
    );
    return () => bindErrorReporter(null);
  }, []);
  return (
    <Section title="Route error boundary" testID="section-route-crash">
      <RouteErrorBoundary resetKey="comandas">
        <CountingRoute />
      </RouteErrorBoundary>
      <Text testID="route-reported">{reported}</Text>
    </Section>
  );
}

/** The params the list owns, as a host's list writes them on the web. */
function toParams(query: DataViewQuery): Record<string, string | string[] | undefined> {
  const [sort] = query.sortBy;
  return {
    q: query.search || undefined,
    page: query.page > 1 ? String(query.page) : undefined,
    sort: sort ? `${sort.id}:${sort.dir}` : undefined,
    situacao: query.pills.situacao,
  };
}

/** The same params read back, as the query the backend answers. */
function fromParams(params: URLSearchParams): DataViewQuery {
  const [id, dir] = (params.get('sort') ?? '').split(':');
  return {
    search: params.get('q') ?? '',
    pills: { situacao: params.getAll('situacao') },
    ranges: {},
    sortBy: id ? [{ id, dir: dir === 'desc' ? 'desc' : 'asc' }] : [],
    page: Number(params.get('page') ?? 1),
    pageSize: PAGE_SIZE,
  };
}

function Comandas(): React.JSX.Element {
  const [params] = useListSearch();
  const query = React.useMemo(() => fromParams(params), [params]);
  const { rows, total } = React.useMemo(() => answer(query), [query]);
  const server = useServerDataViews({ totalCount: total, page: query.page, pageSize: PAGE_SIZE, toParams });
  return (
    <>
      <Text testID="list-search">{params.toString() || '-'}</Text>
      <ComandasTable rows={rows} server={server} />
    </>
  );
}

/**
 * What a route has on a device (FUT-7307), from the PUBLISHED tarballs: the
 * error boundary of `@12-apps/observability-frontend/react`, whose "try again"
 * mounts the route again and whose crash reaches the reporter the host bound,
 * and the server list of `@12-apps/app-shell/react/server-data-views`, which
 * keeps its search in memory. Both are the calls a web screen makes.
 */
export function RouteSections(): React.JSX.Element {
  return (
    <>
      <CrashSection />
      <Section title="List search" testID="section-list-search">
        <ListSearchProvider>
          <Comandas />
        </ListSearchProvider>
      </Section>
    </>
  );
}
