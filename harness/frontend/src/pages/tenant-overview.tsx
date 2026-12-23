import { useMemo, useState, type JSX } from 'react';

import { toast } from '@12-apps/notifications/toast';
import { ToastHost } from '@12-apps/notifications/toast/react';
import {
  createWebTenantOverview,
  type TenantNetworkTreePlace,
  type TenantOverviewCopy,
  type TenantOverviewFigure,
  type TenantOverviewNotice,
  type TenantOverviewRead,
  type TenantOverviewValues,
} from '@12-apps/tenant/network/overview';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';

/**
 * `@12-apps/tenant` — the network overview frame (FUT-8361): the figures row,
 * the table of the open place and the notices that need attention.
 *
 * The frame reads nothing: this host passes the places, each store's numbers
 * and the notices, every word (pt-BR, the prototype contract's), what each
 * figure means and how it reads, and the urgency order of the notices. A
 * group's name and a path step open that group here; a store's name and a
 * notice's "Ver" raise the host's toast, where the app navigates.
 *
 * `?mode=dark` draws the dark palette. `?state=` picks a read: `loading`,
 * `failed`, `failed-final` (no retry), `empty` (no store yet), `quiet` (no
 * notice), `few` (six stores with notices: no "Mais"), `group` (opened at a
 * group), `deep` (a group two levels down), `long` (a long store name),
 * `two-groups` (a grant at two groups, no network above them) and `stores`
 * (a grant at three stores only).
 */
const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
const state = params.get('state') ?? '';

const lojas = (count: number): string => (count === 1 ? '1 loja' : `${count} lojas`);
const reais = (value: number): string => `R$ ${value.toLocaleString('pt-BR')}`;

const COPY: TenantOverviewCopy = {
  title: 'Painel da rede',
  pathLabel: 'Caminho',
  placesColumn: 'Lojas',
  unitCount: lojas,
  toggle: (name) => `Abrir ou fechar ${name}`,
  noFigure: '—',
  attentionHeading: 'Precisa de atenção',
  nothingPending: 'Nada pendente agora.',
  see: 'Ver',
  seeLabel: (title, unit) => `Ver ${title.toLowerCase()} em ${unit}`,
  more: (count) => `Mais ${lojas(count)}`,
  loading: 'Carregando o painel…',
  failed: 'Não foi possível carregar o painel.',
  retry: 'Tentar de novo',
  emptyTitle: 'A rede ainda não tem lojas',
  emptyBody: 'As vendas e os avisos das lojas aparecem aqui.',
};

const FIGURES: readonly TenantOverviewFigure[] = [
  { key: 'sales', label: 'Vendas hoje', column: 'Vendas hoje', format: (total) => reais(total) },
  { key: 'waiting', label: 'Pedidos em aberto', column: 'Em aberto', format: (total) => total.toLocaleString('pt-BR') },
  { key: 'open', label: 'Lojas abertas', format: (total, units) => `${total} de ${units}` },
];

const URGENCY = ['late', 'closed', 'till', 'sold-out'] as const;

type Kind = TenantNetworkTreePlace['kind'];
const at = (id: string, parentId: string | null, kind: Kind, name: string): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: id,
  code: null,
  canManage: true,
});

const LONG = 'Centro Gastronômico do Mercado Novo de Belo Horizonte';

const PLACES: readonly TenantNetworkTreePlace[] = [
  at('rede', null, 'network', 'Rede Sabor da Vila'),
  at('bh', 'rede', 'group', 'Belo Horizonte'),
  at('centro', 'bh', 'unit', state === 'long' ? LONG : 'Centro'),
  at('savassi', 'bh', 'unit', 'Savassi'),
  at('pampulha', 'bh', 'unit', 'Pampulha'),
  at('buritis', 'bh', 'unit', 'Buritis'),
  at('int', 'rede', 'group', 'Interior de Minas'),
  at('betim', 'int', 'unit', 'Betim'),
  at('contagem', 'int', 'unit', 'Contagem'),
  at('jf', 'int', 'group', 'Juiz de Fora'),
  at('jfc', 'jf', 'unit', 'Centro de Juiz de Fora'),
  at('smat', 'jf', 'unit', 'São Mateus'),
  at('sp', 'rede', 'group', 'São Paulo'),
  at('pinh', 'sp', 'unit', 'Pinheiros'),
  at('moema', 'sp', 'unit', 'Moema'),
  at('tatu', 'sp', 'unit', 'Tatuapé'),
  at('vmar', 'sp', 'unit', 'Vila Mariana'),
];

/** Today's sales, the orders still open, and whether the store is open (1) or closed (0). */
const VALUES: TenantOverviewValues = Object.fromEntries(
  (
    [
      ['centro', 4812, 7, 1],
      ['savassi', 3140, 4, 1],
      ['pampulha', 1906, 2, 1],
      ['buritis', 2044, 3, 1],
      ['betim', 1390, 2, 1],
      ['contagem', 1702, 5, 1],
      ['jfc', 1210, 1, 1],
      ['smat', 1015, 2, 1],
      ['pinh', 4260, 9, 1],
      ['moema', 3385, 6, 1],
      ['tatu', 0, 0, 0],
      ['vmar', 2295, 4, 1],
    ] as const
  ).map(([id, sales, waiting, open]) => [id, { sales, waiting, open }]),
);

const pedidos = (count: number): string => (count === 1 ? '1 pedido' : `${count} pedidos`);
const produtos = (count: number): string => (count === 1 ? '1 produto' : `${count} produtos`);

let noticeId = 0;
const late = (placeId: string, count: number): TenantOverviewNotice => ({
  id: `n${++noticeId}`,
  placeId,
  kind: 'late',
  title: 'Pedido esperando há mais de 20 min',
  detail: pedidos(count),
});
const closed = (placeId: string): TenantOverviewNotice => ({
  id: `n${++noticeId}`,
  placeId,
  kind: 'closed',
  title: 'Loja fechada no horário de abrir',
  detail: 'desde 11:00',
});
const till = (placeId: string): TenantOverviewNotice => ({
  id: `n${++noticeId}`,
  placeId,
  kind: 'till',
  title: 'Caixa aberto desde ontem',
  detail: 'Caixa 1',
});
const soldOut = (placeId: string, count: number): TenantOverviewNotice => ({
  id: `n${++noticeId}`,
  placeId,
  kind: 'sold-out',
  title: 'Produtos esgotados',
  detail: produtos(count),
});

/** The prototype's notices: nine stores, so the first five show and "Mais 4 lojas". */
const NOTICES: readonly TenantOverviewNotice[] = [
  late('centro', 2),
  late('moema', 1),
  closed('tatu'),
  till('pampulha'),
  till('smat'),
  soldOut('savassi', 3),
  soldOut('pinh', 2),
  soldOut('buritis', 1),
  soldOut('jfc', 1),
  soldOut('centro', 2),
];
const FEW = new Set(['centro', 'moema', 'tatu', 'pampulha', 'smat', 'savassi']);

/** What a person granted below the network sees: two groups, or three stores. */
const GRANTS: Readonly<Record<string, ReadonlySet<string>>> = {
  'two-groups': new Set(['bh', 'centro', 'savassi', 'pampulha', 'buritis', 'sp', 'pinh', 'moema', 'tatu', 'vmar']),
  stores: new Set(['centro', 'betim', 'moema']),
};

function readFor(retry: () => void): TenantOverviewRead {
  if (state === 'loading') return { state: 'loading' };
  if (state === 'failed') return { state: 'failed', onRetry: retry };
  if (state === 'failed-final') return { state: 'failed' };
  if (state === 'empty') return { state: 'ready', places: [PLACES[0]!], values: {}, notices: [] };
  const granted = GRANTS[state];
  if (granted) return { state: 'ready', places: PLACES.filter((p) => granted.has(p.id)), values: VALUES, notices: NOTICES };
  const notices = state === 'quiet' ? [] : state === 'few' ? NOTICES.filter((n) => FEW.has(n.placeId)) : NOTICES;
  return { state: 'ready', places: PLACES, values: VALUES, notices };
}

const START: Readonly<Record<string, string>> = { group: 'bh', deep: 'jf' };

const { NetworkOverview } = createWebTenantOverview({
  isEnabled: () => true,
  copy: COPY,
  figures: FIGURES,
  urgency: URGENCY,
});

const nameOf = (id: string): string => PLACES.find((p) => p.id === id)?.name ?? id;

export function TenantOverviewPage(): JSX.Element {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  const [placeId, setPlaceId] = useState<string | undefined>(START[state]);
  const read = useMemo(() => readFor(() => toast.info('Tentando de novo…', { testId: 'host-toast' })), []);
  const screen = (
    <ToastHost dismissLabel="Fechar aviso" moreLabel={(count) => `+${count} avisos`}>
      <Box dataTestId="page-tenant-overview">
        <NetworkOverview
          read={read}
          placeId={placeId}
          onOpenPlace={(id) => setPlaceId(id ?? undefined)}
          onOpenUnit={(id) => toast.info(`Abrir ${nameOf(id)}`, { testId: 'host-toast' })}
          onSeeNotice={(notice) => toast.info(`${notice.title} · ${nameOf(notice.placeId)}`, { testId: 'host-toast' })}
        />
      </Box>
    </ToastHost>
  );
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {screen}
    </ThemeProvider>
  ) : (
    screen
  );
}
