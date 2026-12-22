import type { JSX } from 'react';
import { vi } from 'vitest';

import { Box } from '@12-apps/ui/layout/Box';
import { Heading } from '@12-apps/ui/typography/Heading';

import { createWebMarketplace } from '../create-web-marketplace';
import { PT_BR_MARKETPLACE_WEB_COPY } from '../pt-BR';
import type { MarketplaceConnectionView, MarketplaceFrameProps, MarketplaceToast } from '../web-config';

/** A host's panel: a section named by its title, the lede under it. */
function TestFrame({ titleId, title, lede, dataTestId, children }: MarketplaceFrameProps): JSX.Element {
  return (
    <Box component="section" aria-labelledby={titleId} dataTestId={dataTestId}>
      <Heading id={titleId} level="h2">
        {title}
      </Heading>
      {lede}
      {children}
    </Box>
  );
}

/** One host binding: the four marketplaces, pt-BR, a recording api and toast. */
export function host(archive: (tenantSlug: string, provider: string, operation: 'archive' | 'unarchive') => Promise<unknown> = vi.fn(async () => undefined)) {
  const toasts: MarketplaceToast[] = [];
  const reported: unknown[] = [];
  const api = { archive: vi.fn(archive), webhookUrl: vi.fn((slug: string, provider: string) => `https://loja.test/api/webhooks/marketplace/${slug}/${provider}`) };
  const web = createWebMarketplace({
    providers: [
      { id: 'IFOOD', name: 'iFood' },
      { id: 'RAPPI', name: 'Rappi' },
      { id: 'NINETY_NINE_FOOD', name: '99Food' },
      { id: 'KEETA', name: 'Keeta' },
    ],
    useCopy: () => PT_BR_MARKETPLACE_WEB_COPY,
    api,
    useNotify: () => (toast) => toasts.push(toast),
    Frame: TestFrame,
    reportError: (error) => reported.push(error),
  });
  return { web, api, toasts, reported };
}

export const CONNECTION: MarketplaceConnectionView = {
  provider: 'IFOOD',
  status: 'VERIFIED',
  externalMerchantId: 'cantina01',
  connected: true,
  lastEventAt: '2026-09-01T12:00:00Z',
  archivedAt: null,
};
