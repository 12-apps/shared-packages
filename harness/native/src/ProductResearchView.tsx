import { EN_US_RESEARCH_MESSAGES, type ResearchApiClient } from '@12-apps/product-research-ui';
import { productResearchUiWebManifest } from '@12-apps/product-research-ui/manifest/web';
import * as React from 'react';

/**
 * The research screens of `@12-apps/product-research-ui` as Metro resolves them
 * from the PUBLISHED tarball: both entries through their `react-native`
 * condition. The android export bundling them proves that no MUI, emotion or
 * react-dom comes along. The client answers one finished research with one
 * offer from outside the delivery area, and fails to read any other.
 */
type RequestView = Awaited<ReturnType<ResearchApiClient['getRequest']>>;
type RunView = Awaited<ReturnType<ResearchApiClient['getRun']>>;

const WHEN = '2026-12-03T07:44:00.000Z';
const REQUEST: RequestView = {
  id: 'req-1',
  term: 'Sparkling water 500 ml',
  brand: null,
  ean: null,
  quantity: 24,
  region: null,
  catalogRef: null,
  createdAt: WHEN,
  latestRun: { id: 'run-1', status: 'COMPLETED', startedAt: WHEN, finishedAt: WHEN },
};
const RUN: RunView = {
  id: 'run-1',
  requestId: 'req-1',
  status: 'COMPLETED',
  sourceStats: [
    { sourceId: 'src-1', type: 'MANUAL', name: 'North wholesale', status: 'OK', offerCount: 1, ms: 12 },
    { sourceId: 'src-2', type: 'VTEX', name: 'South market', status: 'FAILED', offerCount: 0, ms: 90, error: 'HTTP 503' },
  ],
  error: null,
  startedAt: WHEN,
  finishedAt: WHEN,
  offers: [
    {
      id: 'offer-1',
      sourceType: 'MANUAL',
      supplierName: 'North wholesale',
      title: 'Sparkling water 500 ml, pack of 12',
      url: 'https://store.example/water',
      imageUrl: null,
      currency: 'BRL',
      priceCents: 4290,
      shippingCents: null,
      packQuantity: 12,
      unitPriceCents: 358,
      totalCents: 8580,
      availability: 'IN_STOCK',
      etaDays: 2,
      relevanceScore: 0.93,
      rank: 1,
      expiresAt: null,
      outsideDeliveryArea: true,
    },
  ],
};

const client: ResearchApiClient = {
  startResearch: () => Promise.resolve({ requestId: REQUEST.id }),
  getRequest: (id) => (id === REQUEST.id ? Promise.resolve(REQUEST) : Promise.reject(new Error('no connection'))),
  getRun: () => Promise.resolve(RUN),
  listRequests: () =>
    Promise.resolve({ data: [REQUEST], pagination: { total: 1, pageCount: 1, hasNextPage: false } }),
  listSources: () => Promise.resolve([]),
};

const { home: Home, run: Run } = productResearchUiWebManifest.surface.create({ client });
const messages = { ...EN_US_RESEARCH_MESSAGES, runRetry: 'Read again' };

/** The home screen, and the run it opens; `failed` is a run that cannot be read. */
export function ProductResearchView({ failed }: { failed: boolean }): React.JSX.Element {
  const [open, setOpen] = React.useState<string | null>(failed ? 'missing' : null);
  return open === null ? <Home messages={messages} onOpenRequest={setOpen} /> : <Run messages={messages} requestId={open} />;
}
