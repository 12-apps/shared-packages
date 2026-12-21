import { useMemo, useRef, useState, type JSX } from 'react';

import {
  createWebMarketplace,
  type MarketplaceConnectionView,
  type MarketplaceFrameProps,
  type MarketplaceToast,
} from '@12-apps/marketplace/react';
import { PT_BR_MARKETPLACE_WEB_COPY } from '@12-apps/marketplace/react/pt-BR';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';

/**
 * FUT-7736's connections card through the PUBLISHED `@12-apps/marketplace/react`:
 * a host binding (`createWebMarketplace`) with the four marketplaces, the
 * pt-BR pack, an in-page API and the toasts drawn under the card.
 *
 * The connections: iFood live with a recent event, Rappi refused, 99Food
 * linked and waiting for its store, Keeta not configured (Em breve).
 * Desconectar archives at once; Desfazer unarchives. `?fail=1` makes every
 * archive reject, so the failure toast and the reported error are reached the
 * way a host reaches them. `?mode=dark` wraps the page in the dark palette.
 */

const MINUTE = 60_000;

const START: readonly MarketplaceConnectionView[] = [
  {
    provider: 'IFOOD',
    status: 'VERIFIED',
    externalMerchantId: 'cantina01-abcdef',
    connected: true,
    lastEventAt: new Date(Date.now() - 5 * MINUTE).toISOString(),
    archivedAt: null,
    authMode: 'CREDENTIALS',
  },
  {
    provider: 'RAPPI',
    status: 'FAILED',
    externalMerchantId: 'rappi9988',
    connected: true,
    lastEventAt: null,
    archivedAt: null,
    authMode: 'CREDENTIALS',
  },
  {
    provider: 'NINETY_NINE_FOOD',
    status: 'UNVERIFIED',
    externalMerchantId: null,
    connected: true,
    lastEventAt: null,
    archivedAt: null,
    authMode: 'LINKED',
  },
];

const PROVIDERS = [
  { provider: 'IFOOD', configured: true },
  { provider: 'RAPPI', configured: true },
  { provider: 'NINETY_NINE_FOOD', configured: true },
  { provider: 'KEETA', configured: false },
] as const;

function Frame({ titleId, title, lede, dataTestId, children }: MarketplaceFrameProps): JSX.Element {
  return (
    <Box component="section" aria-labelledby={titleId} dataTestId={dataTestId} bordered radius="lg" p={2} bg="paper">
      <Heading id={titleId} level="h2">
        {title}
      </Heading>
      {lede}
      {children}
    </Box>
  );
}

function Connections({ fail }: { fail: boolean }): JSX.Element {
  // What the API stored (written at once), and what the card draws (the host's last read).
  const stored = useRef<readonly MarketplaceConnectionView[]>(START);
  const [shown, setShown] = useState<readonly MarketplaceConnectionView[]>(START);
  const [toasts, setToasts] = useState<readonly MarketplaceToast[]>([]);
  const [reported, setReported] = useState(0);
  const [events, setEvents] = useState<readonly string[]>([]);
  const log = (event: string) => setEvents((all) => [...all, event]);

  const web = useMemo(
    () =>
      createWebMarketplace({
        providers: [
          { id: 'IFOOD', name: 'iFood' },
          { id: 'RAPPI', name: 'Rappi' },
          { id: 'NINETY_NINE_FOOD', name: '99Food' },
          { id: 'KEETA', name: 'Keeta' },
        ],
        useCopy: () => PT_BR_MARKETPLACE_WEB_COPY,
        api: {
          archive: async (_tenantSlug, provider, operation) => {
            if (fail) throw new Error(`${operation} ${provider} refused`);
            stored.current = stored.current.map((row) =>
              row.provider === provider ? { ...row, archivedAt: operation === 'archive' ? new Date().toISOString() : null } : row,
            );
          },
          webhookUrl: (tenantSlug, provider) => `https://loja.test/api/webhooks/marketplace/${tenantSlug}/${provider}`,
        },
        useNotify: () => (toast) => setToasts((all) => [...all, toast]),
        Frame,
        reportError: () => setReported((count) => count + 1),
      }),
    [fail],
  );

  // The host's re-read: what the API stored becomes what the card draws.
  const refresh = async () => setShown(stored.current);
  const disconnect = web.useDisconnect('cantina', refresh);

  return (
    <Box gap={2} p={2} maxWidth={960} dataTestId="marketplace-connections-page">
      <web.ConnectionsCard
        tenantSlug="cantina"
        connections={shown}
        providers={PROVIDERS}
        onConnect={(provider) => log(`connect ${provider}`)}
        onCopied={() => log('copied')}
        onDisconnect={(provider) => void disconnect(provider)}
      />
      <Box gap={1} dataTestId="marketplace-harness-toasts">
        {toasts.map((toast, index) => (
          <Box key={index} direction="row" gap={1} align="center" dataTestId={toast.dataTestId}>
            <Text size="sm">{toast.message}</Text>
            {toast.action ? (
              <Button size="sm" variant="text" onClick={toast.action.onClick} dataTestId={`${toast.dataTestId}-action`}>
                {toast.action.label}
              </Button>
            ) : null}
          </Box>
        ))}
      </Box>
      <Text size="sm" dataTestId="marketplace-harness-reported">{`reported: ${reported}`}</Text>
      <Text size="sm" dataTestId="marketplace-harness-events">{events.join(', ')}</Text>
    </Box>
  );
}

export function MarketplaceConnectionsPage(): JSX.Element {
  const query = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const dark = query.get('mode') === 'dark';
  const page = <Connections fail={query.get('fail') === '1'} />;
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {page}
    </ThemeProvider>
  ) : (
    page
  );
}
