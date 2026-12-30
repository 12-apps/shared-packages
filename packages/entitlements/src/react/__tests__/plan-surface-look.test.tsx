// @vitest-environment jsdom
/**
 * What the plan page tells at a glance in a browser: how many cards share a
 * row, which card is the tenant's own, that an ask is on its way or refused,
 * and the words of a card's line and of the status toggle.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { ComparisonTier, OpenPlanRequest, TenantPlanPayload } from '../../plan-wire';
import { createWebEntitlements } from '../create-web-entitlements';
import { EN_US_ENTITLEMENTS_WEB_COPY } from '../en-US';

const card = (key: string, current = false): ComparisonTier => ({
  key,
  name: key,
  priceCents: 100,
  price: '1.00 cr',
  priceNote: null,
  pitch: key,
  headline: '1',
  headlineUnit: 'station',
  current,
  upgrade: !current,
  recommended: false,
  sections: [{ title: 'Telemetry', lines: [{ label: 'Stations', included: true, detail: `up to ${key.length}` }] }],
});

const PLAN: TenantPlanPayload = {
  planKey: 'hobby',
  name: 'hobby',
  priceCents: 100,
  price: '1.00 cr',
  comparison: [card('hobby', true), card('network'), card('orbit'), card('galaxy')],
  features: [
    {
      feature: 'exports',
      description: 'Exports',
      enabled: true,
      note: '',
      reason: 'enabled',
      limit: null,
      used: null,
      requiredPlan: null,
      requiredPlanLabel: null,
    },
  ],
};

const OPEN: OpenPlanRequest = { id: 'ask-1', requestedPlanKey: 'network', createdAt: '2026-01-15T09:00:00.000Z' };

const refuse = async (): Promise<Response> => Response.json({ error: 'The server is busy.' }, { status: 503 });

/** The plan page over a server holding `request`, which answers a new ask with `answer`. */
async function mountPlan(request: OpenPlanRequest | null = null, answer = refuse): Promise<void> {
  const { page: Page } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async (input, init) => {
      if (init?.method === 'POST') return answer();
      return Response.json({ data: String(input).endsWith('/plan') ? { plan: PLAN } : { request } });
    },
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
  });
  render(<Page />);
  await screen.findByTestId('tier-cards');
}

/** A window `width` px wide, answering a `max-width` query as a browser does. */
function windowOf(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width <= Number(/max-width:\s*([\d.]+)px/.exec(query)?.[1] ?? 0),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each([
  { width: 899, columns: 1 },
  { width: 900, columns: 2 },
  { width: 1199, columns: 2 },
  { width: 1200, columns: 4 },
])('puts $columns of four cards in a row at $width px', async ({ width, columns }) => {
  windowOf(width);
  await mountPlan();
  const row = getComputedStyle(screen.getByTestId('tier-cards'));
  expect(row.display).toBe('grid');
  expect(row.gridTemplateColumns.match(/minmax\(/g)).toHaveLength(columns);
});

it("outlines the tenant's own card, and only that one", async () => {
  await mountPlan();
  const own = getComputedStyle(screen.getByTestId('tier-card-hobby'));
  const other = getComputedStyle(screen.getByTestId('tier-card-network'));
  expect([own.borderTopWidth, other.borderTopWidth]).toEqual(['2px', '1px']);
  expect(own.borderTopColor).not.toBe(other.borderTopColor);
});

it('draws a refused ask in other colours than an open one', async () => {
  await mountPlan(OPEN);
  const open = getComputedStyle(await screen.findByTestId('plan-request-open')).backgroundColor;
  cleanup();
  await mountPlan();
  fireEvent.click(await screen.findByTestId('tier-cta-network'));
  const refused = getComputedStyle(await screen.findByTestId('plan-request-error')).backgroundColor;
  expect(open).not.toBe('');
  expect(refused).not.toBe(open);
});

it('holds the buttons of every card while an ask is on its way', async () => {
  await mountPlan(null, () => new Promise<Response>(() => undefined));
  fireEvent.click(await screen.findByTestId('tier-cta-network'));
  await waitFor(() => expect(screen.getByTestId('tier-cta-network').hasAttribute('disabled')).toBe(true));
  expect(screen.getByTestId('tier-cta-orbit').hasAttribute('disabled')).toBe(true);
});

it('parts the detail of a line from its label', async () => {
  await mountPlan();
  expect(screen.getByTestId('tier-card-network').textContent).toContain('Stations · up to 7');
});

it('says on the toggle what a press shows', async () => {
  await mountPlan();
  const toggle = screen.getByTestId('plan-status-toggle');
  expect(toggle.textContent).toBe(EN_US_ENTITLEMENTS_WEB_COPY.planPage.statusShowAll({ count: 1 }));
  fireEvent.click(toggle);
  expect(toggle.textContent).toBe(EN_US_ENTITLEMENTS_WEB_COPY.planPage.statusShowBlocked);
});
