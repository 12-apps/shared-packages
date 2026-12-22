import { useMemo, useState, type JSX } from 'react';

import {
  createMemoryNetworkTeamPort,
  NetworkTeamScreen,
  PT_BR_NETWORK_TEAM_COPY,
  type NetworkInvite,
  type NetworkTeamSnapshot,
} from '@12-apps/rbac/react';
import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';

/**
 * Equipe da rede (FUT-8311), over an in-memory port.
 *
 * No host mounts the screen yet: its endpoints and the admin route come with
 * the later tickets of the series. Until then this page is where the screen is
 * driven end to end, the way a host would drive it: a port, the pt-BR copy, the
 * host's own `notify`, and a roles tab handed in through the `rolesTab` slot.
 * The two buttons above the screen make the NEXT write refused or lost, so the
 * panel's two failure paths can be seen without a server.
 */

const day = (iso: string, plus = 0): string => {
  const at = new Date(`${iso}T12:00:00.000Z`);
  at.setUTCDate(at.getUTCDate() + plus);
  return at.toISOString();
};

const invite = (
  id: string,
  email: string,
  sentOn: string,
  placeId: string,
  roles: string[],
  expired = false,
): NetworkInvite => ({
  id,
  email,
  sentAt: day(sentOn),
  expiresAt: day(sentOn, 7),
  expired,
  accesses: [{ placeId, roles }],
});

/** A network of two cities, five stores, the three role levels and a few invites. */
function demoNetwork(): NetworkTeamSnapshot {
  return {
    places: [
      { id: 'net', name: 'Rede Sabor', parentId: null, kind: 'network' },
      { id: 'bh', name: 'Belo Horizonte', parentId: 'net', kind: 'group' },
      { id: 'savassi', name: 'Savassi', parentId: 'bh', kind: 'store' },
      { id: 'lourdes', name: 'Lourdes', parentId: 'bh', kind: 'store' },
      { id: 'pampulha', name: 'Pampulha', parentId: 'bh', kind: 'store' },
      { id: 'sp', name: 'São Paulo', parentId: 'net', kind: 'group' },
      { id: 'pinheiros', name: 'Pinheiros', parentId: 'sp', kind: 'store' },
      { id: 'moema', name: 'Moema', parentId: 'sp', kind: 'store' },
    ],
    roles: [
      { name: 'owner', label: 'Proprietário', level: 'management' },
      { name: 'admin', label: 'Administrador', level: 'management' },
      { name: 'finance', label: 'Financeiro', level: 'management' },
      { name: 'manager', label: 'Gerente', level: 'stores' },
      { name: 'cashier', label: 'Caixa', level: 'stores' },
      { name: 'waiter', label: 'Garçom', level: 'stores' },
      { name: 'courier', label: 'Entregador', level: 'stores', onlyAtStore: true },
      { name: 'sommelier', label: 'Sommelier', level: 'store', storeId: 'savassi' },
    ],
    people: [
      { userId: 'u-ana', name: 'Ana Lima', email: 'ana@sabor.com', accesses: [{ placeId: 'net', roles: ['owner'] }] },
      { userId: 'u-rui', name: 'Rui Prado', email: 'rui@sabor.com', accesses: [{ placeId: 'net', roles: ['finance'] }] },
      {
        userId: 'u-marina',
        name: 'Marina Duarte',
        email: 'marina@sabor.com',
        accesses: [{ placeId: 'bh', roles: ['manager'] }],
      },
      {
        userId: 'u-tomas',
        name: 'Tomás Reis',
        email: 'tomas@sabor.com',
        accesses: [
          { placeId: 'savassi', roles: ['waiter', 'sommelier', 'cashier'] },
          { placeId: 'pinheiros', roles: ['waiter'] },
        ],
      },
      {
        userId: 'u-bruno',
        name: 'Bruno Costa',
        email: 'bruno@sabor.com',
        accesses: [{ placeId: 'lourdes', roles: ['courier'] }],
      },
      {
        userId: 'u-helena',
        name: 'Helena Moraes',
        email: 'helena@sabor.com',
        accesses: [{ placeId: 'sp', roles: ['manager'] }],
      },
      {
        userId: 'u-joao',
        name: 'João Batista',
        email: 'joao@sabor.com',
        accesses: [
          { placeId: 'moema', roles: ['cashier', 'waiter'] },
          { placeId: 'pinheiros', roles: ['waiter'] },
          { placeId: 'pampulha', roles: ['waiter'] },
          { placeId: 'lourdes', roles: ['cashier'] },
        ],
      },
    ],
    invites: [
      invite('i-1', 'carla@sabor.com', '2026-12-10', 'savassi', ['waiter']),
      invite('i-2', 'davi@sabor.com', '2026-12-01', 'lourdes', ['waiter'], true),
      invite('i-3', 'eva@sabor.com', '2026-12-15', 'pinheiros', ['manager']),
      invite('i-4', 'fabio@sabor.com', '2026-12-18', 'savassi', ['cashier']),
      invite('i-5', 'gil@sabor.com', '2026-12-12', 'bh', ['manager']),
    ],
    viewer: {
      managePlaceIds: ['net'],
      grantableRoles: ['admin', 'finance', 'manager', 'cashier', 'waiter', 'courier', 'sommelier'],
    },
  };
}

function NetworkTeamDemo(): JSX.Element {
  const port = useMemo(() => createMemoryNetworkTeamPort(demoNetwork()), []);
  const [notice, setNotice] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);

  const arm = (kind: 'refuse' | 'fail'): void => {
    if (kind === 'refuse') port.refuseNext('Você não pode dar esse papel nesse lugar.');
    else port.failNext();
    setArmed(kind === 'refuse' ? 'A próxima gravação será recusada.' : 'A próxima gravação perderá a resposta.');
  };

  return (
    <Box dataTestId="page-rbac-network-team">
      <Box gap={1} p={2}>
        <Box direction="row" gap={1} wrap>
          <Button variant="outline" size="sm" onClick={() => arm('refuse')} dataTestId="harness-refuse-next">
            Recusar a próxima gravação
          </Button>
          <Button variant="outline" size="sm" onClick={() => arm('fail')} dataTestId="harness-fail-next">
            Perder a próxima resposta
          </Button>
        </Box>
        {armed ? <Text color="secondary" dataTestId="harness-armed">{armed}</Text> : null}
        {notice ? (
          <Alert variant="success" dataTestId="harness-notice">
            {notice}
          </Alert>
        ) : null}
      </Box>
      <NetworkTeamScreen
        port={port}
        copy={PT_BR_NETWORK_TEAM_COPY}
        notify={(message) => {
          setArmed(null);
          setNotice(message);
        }}
        showPeople
        defaultRole="waiter"
        rolesTab={{
          content: <Text dataTestId="harness-roles-tab">A aba Papéis chega com o próximo ticket da série.</Text>,
          action: { label: 'Novo papel', onClick: () => setNotice('Novo papel: chega com a aba Papéis.') },
        }}
      />
    </Box>
  );
}

/** `?mode=dark` in the hash's query wraps the page in the dark palette, as the other harness pages do. */
export function RbacNetworkTeamPage(): JSX.Element {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <NetworkTeamDemo />
    </ThemeProvider>
  ) : (
    <NetworkTeamDemo />
  );
}
