import { useEffect, useMemo, useState, type JSX } from 'react';

import { marketplaceManifest } from '@12-apps/marketplace/manifest';
import { marketplaceWebManifest } from '@12-apps/marketplace/manifest/web';
import type {
  MarketplaceConnectionView,
  MarketplaceFrameProps,
  MarketplaceToast,
  MarketplaceWebConfig,
  WebMarketplace,
} from '@12-apps/marketplace/react';
import { PT_BR_MARKETPLACE_WEB_COPY } from '@12-apps/marketplace/react/pt-BR';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Heading } from '@12-apps/ui/typography/Heading';
import { Text } from '@12-apps/ui/typography/Text';

import { webWiringHost } from '../wiring-web';

/**
 * FUT-7736's connections card through the PUBLISHED `@12-apps/marketplace`,
 * adopted the way a host adopts it: `adoptWeb` binds the web manifest's
 * `surface` (`createWebMarketplace`) with the four marketplaces, the pt-BR
 * pack, an in-page API and the toasts drawn under the card.
 *
 * The connections: iFood live with a recent event, Rappi refused, 99Food
 * linked and waiting for its store, Keeta not configured (Em breve).
 * Desconectar archives at once; Desfazer unarchives. `?fail=1` makes every
 * archive reject, so the failure toast and the reported error are reached the
 * way a host reaches them. `?mode=dark` wraps the page in the dark palette.
 * Both are read when the page loads: the package is adopted once.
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

/** `?fail=1`, read when the page loads: every archive rejects. */
const FAIL = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('fail') === '1';

/** What the in-page API stored (written at once); the card draws the host's last read of it. */
let stored: readonly MarketplaceConnectionView[] = START;

/** The errors the package reported, counted on the page. */
const reports = new EventTarget();

/** The toasts the package raised, drawn under the card. */
const toastsRaised = new EventTarget();
const notify = (toast: MarketplaceToast): void => {
  toastsRaised.dispatchEvent(new CustomEvent<MarketplaceToast>('toast', { detail: toast }));
};

const { surface } = webWiringHost.adoptWeb({
  manifest: marketplaceManifest,
  web: marketplaceWebManifest,
  bindings: {
    surface: {
      config: {
        providers: [
          { id: 'IFOOD', name: 'iFood' },
          { id: 'RAPPI', name: 'Rappi' },
          { id: 'NINETY_NINE_FOOD', name: '99Food' },
          { id: 'KEETA', name: 'Keeta' },
        ],
        useCopy: () => PT_BR_MARKETPLACE_WEB_COPY,
        api: {
          archive: async (_tenantSlug, provider, operation) => {
            if (FAIL) throw new Error(`${operation} ${provider} refused`);
            stored = stored.map((row) =>
              row.provider === provider ? { ...row, archivedAt: operation === 'archive' ? new Date().toISOString() : null } : row,
            );
          },
          webhookUrl: (tenantSlug, provider) => `https://loja.test/api/webhooks/marketplace/${tenantSlug}/${provider}`,
        },
        useNotify: () => notify,
        Frame,
        reportError: () => reports.dispatchEvent(new Event('report')),
        order: {
          readCopy: () => PT_BR_MARKETPLACE_WEB_COPY.order,
          testIds: {
            notice: 'order-marketplace-notice',
            open: 'order-marketplace-open',
            reason: 'order-cancel-marketplace-reason',
            facts: 'order-marketplace-facts',
            note: 'order-marketplace-note',
            cutlery: 'order-marketplace-cutlery',
            locator: 'order-marketplace-locator',
            handoverCode: 'order-marketplace-handover-code',
            pickupCode: 'order-marketplace-pickup-code',
          },
        },
      } satisfies MarketplaceWebConfig,
    },
  },
});

/** The one adoption, read by the order page (`./marketplace-order`) too. */
export const web = surface as WebMarketplace;

function Connections(): JSX.Element {
  const [shown, setShown] = useState<readonly MarketplaceConnectionView[]>(START);
  const [toasts, setToasts] = useState<readonly MarketplaceToast[]>([]);
  const [reported, setReported] = useState(0);
  const [events, setEvents] = useState<readonly string[]>([]);
  const log = (event: string) => setEvents((all) => [...all, event]);

  useEffect(() => {
    const count = (): void => setReported((n) => n + 1);
    const show = (event: Event): void => {
      const toast = (event as CustomEvent<MarketplaceToast>).detail;
      setToasts((all) => [...all, toast]);
    };
    reports.addEventListener('report', count);
    toastsRaised.addEventListener('toast', show);
    return () => {
      reports.removeEventListener('report', count);
      toastsRaised.removeEventListener('toast', show);
    };
  }, []);

  // The host's re-read: what the API stored becomes what the card draws.
  const refresh = async () => setShown(stored);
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
  const page = <Connections />;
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
