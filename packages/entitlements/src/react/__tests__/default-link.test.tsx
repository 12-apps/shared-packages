// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import { createWebEntitlements } from '../create-web-entitlements';
import { EN_US_ENTITLEMENTS_WEB_COPY } from '../en-US';

it('draws a plain anchor in a browser, with no router mounted', async () => {
  const { planSummary: Summary } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async () =>
      Response.json({ data: { plan: { planKey: 'hobby', name: 'Hobby', priceCents: 0, price: null, features: [], comparison: [] } } }),
    canRequestPlanChange: false,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/plans',
  });
  render(<Summary />);
  const link = within(await screen.findByTestId('plan-summary-plans')).getByRole('link');
  expect(link.tagName).toBe('A');
  expect(link.getAttribute('href')).toBe('/acme/plans');
});
