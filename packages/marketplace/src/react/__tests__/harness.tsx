import type { JSX } from 'react';
import { vi } from 'vitest';

import { Box } from '@12-apps/ui/layout/Box';
import { Heading } from '@12-apps/ui/typography/Heading';

import type { MarketplaceWebCopy } from '../copy';
import { createWebMarketplace } from '../create-web-marketplace';
import { PT_BR_MARKETPLACE_WEB_COPY } from '../pt-BR';
import type { MarketplaceConnectionView, MarketplaceFrameProps, MarketplaceOrderTestIds, MarketplaceToast } from '../web-config';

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

/** The ids the block carries on its first host's order screen, and the new rows' own. */
export const ORDER_TEST_IDS: MarketplaceOrderTestIds = {
  notice: 'order-marketplace-notice',
  open: 'order-marketplace-open',
  reason: 'order-cancel-marketplace-reason',
  facts: 'order-marketplace-facts',
  note: 'order-marketplace-note',
  cutlery: 'order-marketplace-cutlery',
  locator: 'order-marketplace-locator',
  handoverCode: 'order-marketplace-handover-code',
  pickupCode: 'order-marketplace-pickup-code',
};

/** One host binding: the four marketplaces, pt-BR unless told otherwise, a recording api and toast. */
export function host(
  archive: (tenantSlug: string, provider: string, operation: 'archive' | 'unarchive') => Promise<unknown> = vi.fn(async () => undefined),
  copy: MarketplaceWebCopy = PT_BR_MARKETPLACE_WEB_COPY,
) {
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
    useCopy: () => copy,
    api,
    useNotify: () => (toast) => toasts.push(toast),
    Frame: TestFrame,
    reportError: (error) => reported.push(error),
    order: { readCopy: () => copy.order, testIds: ORDER_TEST_IDS },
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
