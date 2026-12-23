import { useMemo, useState, type JSX } from 'react';

import {
  createWebTenantNetwork,
  rememberPlace,
  type TenantNetworkAnswer,
  type TenantNetworkClient,
  type TenantNetworkSwitcherCopy,
  type TenantNetworkTreePlace,
  type TenantSwitcherPlace,
  type TenantSwitcherTriggerShape,
} from '@12-apps/tenant/network/react';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';

import { webLoggerFor } from '../wiring-web';
import { COPY } from './tenant-network';

/**
 * `@12-apps/tenant` — the store switcher (FUT-8360), the `switcher` opt-in of
 * the network surface, in a top bar of its own.
 *
 * The host gives the words (pt-BR, the prototype contract's), the place it is
 * on, the places opened last (kept here with `rememberPlace`), the places
 * outside any network, a figure per place and the add action. The client
 * answers from memory over a demo network of 12 stores.
 *
 * `?mode=dark` draws the dark palette. `?state=` picks the person:
 * `few` (a network of 3 stores), `group` (a grant on one group only),
 * `empty-one` (no network and one store: nothing to switch), `outside`
 * (no network and three stores of their own), `failed`, `lost`, `slow`.
 * `?trigger=named|icon` picks the button's shape (default `auto`: the icon
 * below 640 px); `?name=long` starts on a 50-character name with no space.
 * `?suffix=1` gives the trigger a suffix that stays whole while the name is
 * cut, and a label (the whole place) for its tooltip and accessible name.
 */
const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
const state = params.get('state') ?? '';
const shape = params.get('trigger');
const TRIGGER: TenantSwitcherTriggerShape = shape === 'named' || shape === 'icon' ? shape : 'auto';
const SUFFIXED = params.get('suffix') === '1';
const LONG_NAME: TenantSwitcherPlace = { id: 'centro', name: 'LojaDoCentroComUmNomeMuitoGrandeQueNaoCabeNaBarraX' };

const WORDS: TenantNetworkSwitcherCopy = {
  title: 'Trocar de loja',
  open: (name) => `${name}, trocar de loja`,
  search: 'Buscar loja',
  nothingFound: 'Nenhuma loja com esse nome.',
  recent: 'Usadas há pouco',
  network: 'Rede',
  outside: 'Outras lojas',
  add: 'Adicionar',
  choose: (name) => `Ir para ${name}`,
};

const at = (id: string, parentId: string | null, kind: TenantNetworkTreePlace['kind'], name: string): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: id,
  code: null,
  canManage: true,
});

/** Sabor da Vila: 12 stores in three groups (one inside another) and one straight in the network. */
const DEMO: readonly TenantNetworkTreePlace[] = [
  at('rede', null, 'network', 'Sabor da Vila'),
  at('bh', 'rede', 'group', 'Belo Horizonte'),
  at('centro', 'bh', 'unit', 'Centro'),
  at('savassi', 'bh', 'unit', 'Savassi'),
  at('pampulha', 'bh', 'unit', 'Pampulha'),
  at('zona-sul', 'bh', 'group', 'Zona Sul'),
  at('lourdes', 'zona-sul', 'unit', 'Lourdes'),
  at('sion', 'zona-sul', 'unit', 'Sion'),
  at('interior', 'rede', 'group', 'Interior'),
  at('contagem', 'interior', 'unit', 'Contagem'),
  at('betim', 'interior', 'unit', 'Betim'),
  at('nova-lima', 'interior', 'unit', 'Nova Lima'),
  at('quiosques', 'rede', 'group', 'Quiosques'),
  at('shopping', 'quiosques', 'unit', 'Shopping Del Rey'),
  at('aeroporto', 'quiosques', 'unit', 'Aeroporto Confins'),
  at('fabrica', 'rede', 'unit', 'Fábrica'),
];

const FEW: readonly TenantNetworkTreePlace[] = [
  at('rede', null, 'network', 'Sabor da Vila'),
  at('centro', 'rede', 'unit', 'Centro'),
  at('savassi', 'rede', 'unit', 'Savassi'),
  at('fabrica', 'rede', 'unit', 'Fábrica'),
];

/** A grant on "Belo Horizonte" only: the read answers that group and what is under it. */
const GROUP = DEMO.filter((place) => ['bh', 'centro', 'savassi', 'pampulha', 'zona-sul', 'lourdes', 'sion'].includes(place.id));

const TWO_OUTSIDE: readonly TenantSwitcherPlace[] = [
  { id: 'cafe', name: 'Café da Praça' },
  { id: 'doceria', name: 'Doceria Aurora' },
];

const OUTSIDE: Record<string, readonly TenantSwitcherPlace[]> = {
  '': [{ id: 'cafe', name: 'Café da Praça' }],
  outside: [
    { id: 'cafe', name: 'Café da Praça' },
    { id: 'doceria', name: 'Doceria Aurora' },
    { id: 'pizzaria', name: 'Pizzaria do Bairro' },
  ],
  'empty-one': [{ id: 'cafe', name: 'Café da Praça' }],
  /** Two places outside, so the trigger still shows when the read fails (with one or none it hides). */
  failed: TWO_OUTSIDE,
  lost: TWO_OUTSIDE,
  /** More than one place outside, so the trigger shows while the slow read is on its way. */
  slow: TWO_OUTSIDE,
};

const START: Record<string, TenantSwitcherPlace> = {
  '': { id: 'savassi', name: 'Savassi' },
  few: { id: 'centro', name: 'Centro' },
  group: { id: 'savassi', name: 'Savassi' },
  outside: { id: 'cafe', name: 'Café da Praça' },
  'empty-one': { id: 'cafe', name: 'Café da Praça' },
};

const FIGURES: Readonly<Record<string, string>> = { centro: 'R$ 4.210', savassi: 'R$ 3.980', fabrica: 'R$ 1.150' };

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const refuse = (status: number): TenantNetworkAnswer<never> => ({ ok: false, status, problems: [] });

/** The read only: the switcher never writes. */
const client: TenantNetworkClient = {
  async readTree() {
    await wait(state === 'slow' ? 60_000 : 250);
    if (state === 'failed') return refuse(500);
    if (state === 'lost') throw new Error('offline');
    if (state === 'outside' || state === 'empty-one') return refuse(403);
    const places = state === 'few' ? FEW : state === 'group' ? GROUP : DEMO;
    return { ok: true, data: { places: [...places], truncated: false } };
  },
  writePlaces: () => Promise.resolve(refuse(403)),
  deletePlace: () => Promise.resolve(refuse(403)),
};

const log = webLoggerFor('@12-apps/tenant');

const { Switcher } = createWebTenantNetwork({
  isEnabled: () => true,
  copy: COPY,
  client,
  notify: () => undefined,
  addressFor: ({ name }) => name,
  onError: (error: unknown, context: string) => log.error(context, error),
  switcher: { copy: WORDS },
});

function Host(): JSX.Element {
  const [current, setCurrent] = useState<TenantSwitcherPlace>(
    params.get('name') === 'long' ? LONG_NAME : (START[state] ?? START['']!),
  );
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>(['lourdes', 'bh', 'cafe']);
  const [added, setAdded] = useState(0);
  if (!Switcher) return <Text>no switcher</Text>;
  return (
    <Stack gap={0}>
      <Box direction="row" align="center" gap={1} px={2} py={1} bordered="bottom" bg="paper" minHeight={56}>
        <Text weight="semibold">Paladira</Text>
        <Switcher
          current={current}
          recent={recent}
          outside={OUTSIDE[state] ?? []}
          figures={FIGURES}
          onChoose={(choice) => {
            setCurrent({ id: choice.id, name: choice.name });
            setRecent((was) => rememberPlace(was, choice.id));
          }}
          onAdd={() => setAdded((count) => count + 1)}
          onOpenChange={setOpen}
          trigger={TRIGGER}
          icon="Home"
          {...(SUFFIXED ? { nameSuffix: ' · cópia', label: `Loja ${current.name} · cópia` } : {})}
        />
      </Box>
      <Box p={2}>
        <Stack gap={1}>
          <Text dataTestId="host-current">Pedidos · {current.name}</Text>
          <Text color="secondary" size="sm" dataTestId="host-recent">
            {recent.join(', ')}
          </Text>
          {added > 0 ? <Text dataTestId="host-added">Adicionar: {added}</Text> : null}
          <Text color="secondary" size="sm" dataTestId="host-open">
            {open ? 'aberto' : 'fechado'}
          </Text>
        </Stack>
      </Box>
    </Stack>
  );
}

export function TenantSwitcherPage(): JSX.Element {
  const dark = params.get('mode') === 'dark';
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  const page = (
    <Box dataTestId="page-tenant-switcher">
      <Host />
    </Box>
  );
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {page}
    </ThemeProvider>
  ) : (
    page
  );
}
