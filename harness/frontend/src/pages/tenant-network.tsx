import { useMemo, type JSX } from 'react';

import { toast } from '@12-apps/notifications/toast';
import { ToastHost } from '@12-apps/notifications/toast/react';
import { tenantManifest } from '@12-apps/tenant/manifest';
import { tenantWebManifest } from '@12-apps/tenant/manifest/web';
import type {
  TenantNetworkAnswer,
  TenantNetworkClient,
  TenantNetworkCopy,
  TenantNetworkCreateRow,
  TenantNetworkPatchRow,
  TenantNetworkProblem,
  TenantNetworkUnitCopy,
  TenantNetworkTreePlace,
  TenantNetworkWebConfig,
  TenantNetworkBulkResult,
} from '@12-apps/tenant/network/react';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';

import { webLoggerFor, webWiringHost } from '../wiring-web';
import { httpClient } from './tenant-network-client';

/**
 * `@12-apps/tenant` — the network screen (FUT-8348, its units FUT-8349),
 * adopted through the wiring consumer's WEB half.
 *
 * The host supplies the flag, every word (pt-BR here, the prototype
 * contract's), its toast, the address a new group or unit gets, and the
 * client. The client here answers from memory over a demo network, with the
 * server's refusals (a taken address, a code in use, a move into itself, a
 * group still holding a unit), so every state can be driven with no backend.
 * With `?state=api` the client is instead `httpClient()`, the package's own
 * routes mounted in `harness/backend`: what the packaged journeys run on.
 *
 * `?mode=dark` draws the dark palette. `?state=` picks a read:
 * `empty`, `failed`, `forbidden`, `lost`, `readonly`, `truncated`, `slow`, and
 * `group` (a caller granted on one group: the tree starts at it).
 */
const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
const state = params.get('state') ?? '';

const lojas = (count: number): string => (count === 1 ? '1 loja' : `${count} lojas`);

const COPY: TenantNetworkCopy = {
  heading: 'Lojas da rede',
  unitCount: lojas,
  toggle: (name) => `Abrir ou fechar ${name}`,
  edit: 'Editar',
  editLabel: (name) => `Editar ${name}`,
  newGroup: 'Novo grupo',
  loading: 'Carregando a rede…',
  readFailed: 'Não foi possível carregar a rede.',
  readForbidden: 'Você não tem acesso a esta rede.',
  retry: 'Tentar de novo',
  emptyTitle: 'A rede ainda não tem lojas',
  emptyBody: 'As lojas e os grupos da rede aparecem aqui.',
  truncated: 'A rede tem mais lugares do que cabem nesta lista.',
  close: 'Fechar',
  name: 'Nome',
  networkName: 'Nome da rede',
  nameRequired: 'Escreva um nome.',
  parent: 'Fica em',
  atNetwork: () => 'Direto na rede',
  groupHint: 'Um grupo junta lojas ou outros grupos. Quem tem acesso ao grupo tem acesso a tudo dentro dele.',
  create: 'Criar grupo',
  moveHint:
    'Ao mudar de lugar, quem tem acesso ao grupo novo passa a ver este grupo, e quem só tinha pelo grupo antigo deixa de ver.',
  deleteBlocked: 'Para apagar o grupo, mude antes as lojas dele de lugar.',
  deleteGroup: 'Apagar grupo',
  deleteQuestion: (name) => `Apagar o grupo ${name}?`,
  deleteBody: (name, groups) =>
    groups === 0
      ? `O grupo ${name} sai da rede.`
      : `O grupo ${name} sai da rede junto com ${groups === 1 ? 'o grupo vazio' : `os ${groups} grupos vazios`} dentro dele.`,
  deleteIrreversible: 'Não dá para desfazer.',
  deleteConfirm: 'Apagar grupo',
  deleteCancel: 'Cancelar',
  save: 'Salvar',
  refusals: {
    forbidden: 'Você não pode mudar este lugar.',
    gone: 'Este lugar não existe mais. Atualize a página.',
    nameTaken: 'Já existe um lugar com esse nome aqui. Escolha outro.',
    codeTaken: 'Outra loja neste lugar já usa esse código.',
    badParent: 'O grupo não pode ficar dentro dele mesmo.',
    changed: 'A rede mudou enquanto você editava. Atualize a página.',
    hasUnits: 'Para apagar o grupo, mude antes as lojas dele de lugar.',
    invalid: 'Confira o que foi preenchido.',
    failed: 'Não foi possível salvar. Tente de novo.',
    lost: 'Sem resposta do servidor. Confira a conexão e tente de novo.',
  },
  done: { created: 'Grupo criado', moved: 'Lugar mudado', deleted: 'Grupo apagado', saved: 'Salvo' },
};

/** The unit words: C-J3's "Loja nova" and C-J8's "Editar loja". */
const UNIT_COPY: TenantNetworkUnitCopy = {
  addUnit: 'Adicionar loja',
  unitName: 'Nome da loja',
  unitNamePlaceholder: 'Ex.: Lourdes',
  address: 'Endereço da loja',
  addressPrefix: 'paladira.com/',
  addressFree: (address) => `✓ paladira.com/${address} está livre`,
  addressTaken: (address) => `"${address}" já está em uso. Escolha outro.`,
  addressRequired: 'Escreva um endereço.',
  contact: 'Quem cuida da loja (opcional)',
  contactPlaceholder: 'nome@exemplo.com',
  contactInvalid: 'Confira o e-mail.',
  unitHint: 'A loja nasce no plano da rede. Sem ninguém aqui, quem cuida dela é a rede.',
  createUnit: 'Criar loja',
  code: 'Código da loja (opcional)',
  codePlaceholder: 'Ex.: 014',
  codeHint: 'O número que a rede usa para esta loja.',
  unitMoveHint:
    'Ao mudar de lugar, quem tem acesso ao grupo novo passa a ver esta loja, e quem só tinha pelo grupo antigo deixa de ver.',
  moveAddressTaken: 'Onde ela ficaria já existe uma loja com esse endereço.',
  unitCreated: 'Loja criada',
};

const slug = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** What is typed in the address, made an address as it is typed: a hyphen at the end is kept for the next word. */
const typedAddress = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '');

const at = (
  id: string,
  parentId: string | null,
  kind: TenantNetworkTreePlace['kind'],
  name: string,
  code: string | null = null,
): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: parentId === null ? slug(name) : `sabordavila-${slug(name)}`,
  code,
  canManage: state !== 'readonly',
});

const DEMO: TenantNetworkTreePlace[] = [
  at('rede', null, 'network', 'Sabor da Vila'),
  at('bh', 'rede', 'group', 'Belo Horizonte'),
  at('centro', 'bh', 'unit', 'Centro', '014'),
  at('savassi', 'bh', 'unit', 'Savassi', '015'),
  at('zona-sul', 'bh', 'group', 'Zona Sul'),
  at('lourdes', 'zona-sul', 'unit', 'Lourdes'),
  at('interior', 'rede', 'group', 'Interior'),
  at('novos', 'interior', 'group', 'Novos pontos'),
  at('quiosques', 'rede', 'group', 'Quiosques'),
  at('fabrica', 'rede', 'unit', 'Fábrica'),
];

type Fail = Extract<TenantNetworkAnswer<unknown>, { ok: false }>;

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const fail = (status: number, ...problems: TenantNetworkProblem[]): Fail => ({ ok: false, status, problems });

/** A place and everything under it, through an index of each place's children. */
function subtree(places: readonly TenantNetworkTreePlace[], id: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const place of places) {
    if (place.parentId !== null) children.set(place.parentId, [...(children.get(place.parentId) ?? []), place.id]);
  }
  const out = new Set<string>();
  const queue = [id];
  while (queue.length > 0) {
    const each = queue.shift();
    if (each === undefined || out.has(each)) continue;
    out.add(each);
    queue.push(...(children.get(each) ?? []));
  }
  return out;
}

/**
 * The places a read starts with. `group`: a caller whose grant is on
 * "Belo Horizonte" only, so the read answers that group and what is under it
 * (D5's `placesBelow(grantedId)`), its parent not in the list.
 */
function startPlaces(): TenantNetworkTreePlace[] {
  if (state === 'empty') return [];
  if (state !== 'group') return [...DEMO];
  const granted = subtree(DEMO, 'bh');
  return DEMO.filter((place) => granted.has(place.id));
}

/** The demo network's server, in memory: the same answers and refusals D5 gives. */
function memoryClient(): TenantNetworkClient {
  let places = startPlaces();
  let next = 1;
  const nameTaken = (parentId: string, name: string, self?: string): boolean =>
    places.some((p) => p.parentId === parentId && p.id !== self && p.name.toLowerCase() === name.toLowerCase());
  const taken = (): Fail => fail(409, { path: 'rows[0].address', code: 'address-taken', message: 'taken' });
  const addressTaken = (address: string, self?: string): boolean => places.some((p) => p.id !== self && p.address === address);
  const codeTaken = (parentId: string | null, code: string, self: string): boolean =>
    places.some((p) => p.parentId === parentId && p.id !== self && p.code?.toLowerCase() === code.toLowerCase());

  /** Why a patch is refused, from where the place would end up with its name and code. */
  const patchRefusal = (row: TenantNetworkPatchRow, after: TenantNetworkTreePlace): Fail | undefined => {
    if (row.parentId !== undefined && subtree(places, row.id).has(row.parentId)) {
      return fail(422, { path: 'rows[0].parentId', code: 'cycle', message: 'cycle' });
    }
    if (after.parentId !== null && nameTaken(after.parentId, after.name, row.id)) return taken();
    if (after.code !== null && codeTaken(after.parentId, after.code, row.id)) {
      return fail(409, { path: 'rows[0].code', code: 'code-taken', message: 'code taken' });
    }
    return undefined;
  };

  const patch = (row: TenantNetworkPatchRow): TenantNetworkAnswer<TenantNetworkBulkResult> => {
    const current = places.find((p) => p.id === row.id);
    if (!current) return fail(404, { path: 'rows[0].id', code: 'unknown-place', message: 'unknown' });
    const parentId = row.parentId ?? current.parentId;
    const code = row.code === undefined ? current.code : row.code;
    const refused = patchRefusal(row, { ...current, name: row.name ?? current.name, code, parentId });
    if (refused) return refused;
    places = places.map((p) => (p.id === row.id ? { ...p, name: row.name ?? p.name, code, parentId } : p));
    return { ok: true, data: { validateOnly: false, results: [{ index: 0, id: row.id, action: 'updated' }] } };
  };

  const create = (row: TenantNetworkCreateRow): TenantNetworkAnswer<TenantNetworkBulkResult> => {
    if (nameTaken(row.parentId, row.name) || addressTaken(row.address)) return taken();
    const id = `novo-${next++}`;
    places = [
      ...places,
      { id, parentId: row.parentId, kind: row.kind, name: row.name, address: row.address, code: null, canManage: true },
    ];
    return { ok: true, data: { validateOnly: false, results: [{ index: 0, id, action: 'created' }] } };
  };

  return {
    async readTree() {
      await wait(state === 'slow' ? 60_000 : 250);
      if (state === 'failed') return fail(500);
      if (state === 'forbidden') return fail(403, { path: 'id', code: 'forbidden', message: 'forbidden' });
      if (state === 'lost') throw new Error('offline');
      return { ok: true, data: { places: [...places], truncated: state === 'truncated' } };
    },
    async writePlaces({ rows }) {
      await wait(400);
      const row = rows[0];
      if (!row) return fail(422, { path: 'rows', code: 'invalid', message: 'empty' });
      return 'id' in row ? patch(row) : create(row);
    },
    async checkAddress({ address, exceptId }) {
      await wait(150);
      return { ok: true, data: { address, free: !addressTaken(address, exceptId) } };
    },
    async deletePlace(id) {
      await wait(400);
      const gone = subtree(places, id);
      if (places.some((p) => gone.has(p.id) && p.kind === 'unit')) {
        return fail(409, { path: 'id', code: 'has-units', message: 'has units' });
      }
      places = places.filter((p) => !gone.has(p.id));
      return { ok: true, data: { deleted: [...gone] } };
    },
  };
}

const log = webLoggerFor('@12-apps/tenant');

const config: TenantNetworkWebConfig = {
  isEnabled: () => true,
  copy: COPY,
  client: state === 'api' ? httpClient() : memoryClient(),
  notify: (message) => {
    // Bottom lane: the top one lies over the page heading and a side panel's title.
    toast.success(message, { testId: 'host-toast', placement: 'bottom' });
  },
  addressFor: ({ name, parent }) => `${parent.address}-${slug(name)}`,
  units: {
    copy: UNIT_COPY,
    addressFor: ({ name }) => `sabordavila-${slug(name)}`,
    normalizeAddress: typedAddress,
    finalizeAddress: (typed: string) => typedAddress(typed).replace(/-+$/, ''),
  },
  onError: (error: unknown, context: string) => log.error(context, error),
};

const { surface } = webWiringHost.adoptWeb({
  // Bound, not declined: this harness answers for the world in
  // `tests/e2e/steps/tenant-network-world.ts`.
  e2e: { featuresRoot: '.features-gen' },
  manifest: tenantManifest,
  web: tenantWebManifest,
  bindings: { surface: { config } },
});

const NetworkScreen = (surface as { NetworkScreen: () => JSX.Element | null }).NetworkScreen;

export function TenantNetworkPage(): JSX.Element {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  const screen = (
    <ToastHost dismissLabel="Fechar aviso" moreLabel={(count) => `+${count} avisos`}>
      <Box dataTestId="page-tenant-network">
        <NetworkScreen />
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
