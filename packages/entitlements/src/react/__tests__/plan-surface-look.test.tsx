// @vitest-environment jsdom
/**
 * What the plan page tells at a glance in a browser: how many cards share a
 * row, which card is the tenant's own, that an ask is on its way or refused,
 * and the words of a card's line and of the status toggle.
 */
import { UiProvider } from '@12-apps/ui/provider';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import type { ComparisonTier, OpenPlanRequest, TenantPlanPayload } from '../../plan-wire';
import { createWebEntitlements } from '../create-web-entitlements';
import { EN_US_ENTITLEMENTS_WEB_COPY } from '../en-US';
import { raiseUpsell } from '../upsell-channel';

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
async function mountPlan(
  request: OpenPlanRequest | null = null,
  answer = refuse,
  theme: ComponentProps<typeof UiProvider>['theme'] = {},
): Promise<void> {
  const { page: Page } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async (input, init) => {
      if (init?.method === 'POST') return answer();
      return Response.json({ data: String(input).endsWith('/plan') ? { plan: PLAN } : { request } });
    },
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
  });
  render(
    <UiProvider theme={theme}>
      <Page />
    </UiProvider>,
  );
  await screen.findByTestId('tier-cards');
}

/** A window `width` px wide, answering a `min-width` or `max-width` query as a browser does. */
function windowOf(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches:
      width >= Number(/min-width:\s*([\d.]+)px/.exec(query)?.[1] ?? 0) &&
      width <= Number(/max-width:\s*([\d.]+)px/.exec(query)?.[1] ?? Infinity),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  }));
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  vi.unstubAllGlobals();
});

/** How many cards share a row. */
function columnsDrawn(): number {
  const row = getComputedStyle(screen.getByTestId('tier-cards'));
  expect(row.display).toBe('grid');
  return row.gridTemplateColumns.match(/minmax\(/g)?.length ?? 0;
}

it.each([
  { width: 899, columns: 1 },
  { width: 900, columns: 2 },
  { width: 1199, columns: 2 },
  { width: 1200, columns: 4 },
])('puts $columns of four cards in a row at $width px', async ({ width, columns }) => {
  windowOf(width);
  await mountPlan();
  expect(columnsDrawn()).toBe(columns);
});

it.each([
  { width: 950, columns: 1 },
  { width: 1024, columns: 2 },
  { width: 1250, columns: 2 },
  { width: 1280, columns: 4 },
])("turns at the host theme's own breakpoints: $columns at $width px", async ({ width, columns }) => {
  windowOf(width);
  await mountPlan(null, refuse, { breakpoints: { md: 1024, lg: 1280 } });
  expect(columnsDrawn()).toBe(columns);
});

it("outlines the tenant's own card, and only that one", async () => {
  await mountPlan();
  const own = getComputedStyle(screen.getByTestId('tier-card-hobby'));
  const other = getComputedStyle(screen.getByTestId('tier-card-network'));
  expect([own.borderTopWidth, other.borderTopWidth]).toEqual(['2px', '1px']);
  // The colour of the badge that says which plan is theirs.
  const badge = getComputedStyle(screen.getByTestId('tier-badge-hobby')).backgroundColor;
  expect(own.borderTopColor).toBe(badge);
  expect(other.borderTopColor).not.toBe(badge);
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
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(toggle);
  expect(toggle.textContent).toBe(EN_US_ENTITLEMENTS_WEB_COPY.planPage.statusShowBlocked);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});

/** The default link into the plans, on the account page under `mode`. */
async function plansLink(mode: 'light' | 'dark'): Promise<HTMLElement> {
  const { planSummary: Summary } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async () => Response.json({ data: { plan: PLAN } }),
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/plans',
  });
  render(
    <UiProvider theme={{ mode }}>
      <Summary />
    </UiProvider>,
  );
  return within(await screen.findByTestId('plan-summary-plans')).getByRole('link');
}

/** The luminance WCAG weighs, of an opaque colour. */
function luminance(color: string): number {
  const hex = /^#(..)(..)(..)$/.exec(color)?.slice(1).map((pair) => Number.parseInt(pair, 16));
  const [red = NaN, green = NaN, blue = NaN] = (hex ?? color.match(/[\d.]+/g)?.map(Number) ?? []).map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

it.each([
  { mode: 'light', page: '#ffffff' },
  { mode: 'dark', page: '#121212' },
] as const)('underlines the default link in an ink that reads on a $mode page', async ({ mode, page }) => {
  const words = getComputedStyle(within(await plansLink(mode)).getByText(EN_US_ENTITLEMENTS_WEB_COPY.planPage.summaryPlansLink));
  expect(words.textDecoration).toContain('underline');
  // Its own ink: jsdom draws a bare anchor in the colour around, where a browser takes its own blue.
  expect(words.color).not.toBe(getComputedStyle(screen.getByTestId('plan-summary-plans')).color);
  const [ink, ground] = [luminance(words.color), luminance(page)];
  expect((Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05)).toBeGreaterThanOrEqual(4.5);
});

it('gives the default link room to press that moves nothing around it', async () => {
  const link = await plansLink('light');
  const room = getComputedStyle(link.lastElementChild ?? link);
  expect(getComputedStyle(link).position).toBe('relative');
  expect([room.position, room.top, room.bottom, room.left, room.right]).toEqual(['absolute', '-16px', '-8px', '0rem', '0rem']);
});

it('draws the keyboard ring of the default link round its words, not round its room to press', async () => {
  const link = await plansLink('light');
  // A browser's own ring (`auto`) goes round everything the link holds.
  const drawn = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText);
  const own = drawn.filter((rule) => rule.includes(':focus-visible') && [...link.classList].some((name) => rule.includes(`.${name}`)));
  expect(own).toHaveLength(1);
  expect(own[0]).toMatch(/outline-width: 2px; outline-style: solid; outline-color: [^;]+; outline-offset: 0px;/u);
  const { paddingTop, paddingBottom } = getComputedStyle(link);
  expect([paddingTop, paddingBottom].map((side) => Number.parseFloat(side) || 0)).toEqual([0, 0]);
});

it.each([
  { link: 'upsell-config-link', reason: 'disabled-by-tenant', to: '/acme/alerts' },
  { link: 'upsell-planos-link', reason: 'not-entitled', to: '/acme/plans' },
] as const)('leads from the upsell to $to, in the size of its text, and closes it', async ({ link, reason, to }) => {
  const { UpsellHost } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async () => Response.json({ data: { plan: PLAN } }),
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/plans',
    switchLocation: () => ({ path: '/acme/alerts', label: 'Alerts' }),
  });
  render(<UpsellHost />);
  act(() => raiseUpsell({ feature: 'alerts', requiredPlan: 'network', reason }));
  const drawn = await screen.findByTestId(link);
  expect(drawn.getAttribute('href')).toBe(to);
  expect(getComputedStyle(drawn.firstElementChild ?? drawn).fontSize).toBe('1rem');
  // Half the 16 px the dialog keeps between two of its lines, at any size of text.
  const room = getComputedStyle(drawn.lastElementChild ?? drawn);
  expect([room.top, room.bottom]).toEqual(['-8px', '-8px']);
  fireEvent.click(drawn);
  await waitFor(() => expect(screen.queryByTestId(link)).toBeNull());
});

it("gives a host's own link what it always was, and draws nothing in it", async () => {
  const given: unknown[] = [];
  const { planSummary: Summary } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async () => Response.json({ data: { plan: PLAN } }),
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/plans',
    LinkComponent: (props) => {
      given.push(props);
      return <i>{props.children}</i>;
    },
  });
  render(<Summary />);
  const words = EN_US_ENTITLEMENTS_WEB_COPY.planPage.summaryPlansLink;
  expect((await screen.findByText(words)).tagName).toBe('I');
  expect(given[0]).toEqual({ to: '/acme/plans', children: words });
});

it('draws every link inside small text in that size', async () => {
  const [first] = PLAN.features;
  const off = { ...first, feature: 'alerts', enabled: false, reason: 'disabled-by-tenant' } as TenantPlanPayload['features'][number];
  const { planSummary: Summary, featuresPage: Features } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async () => Response.json({ data: { plan: { ...PLAN, features: [off] } } }),
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/plans',
    featuresPath: '/acme/features',
    switchLocation: () => ({ path: '/acme/alerts', label: 'Alerts' }),
  });
  render(
    <>
      <Summary />
      <Features />
    </>,
  );
  for (const around of ['plan-summary-plans', 'plan-summary-features', 'plan-switch-alerts']) {
    const link = within(await screen.findByTestId(around)).getByRole('link');
    expect([around, getComputedStyle(link.firstElementChild ?? link).fontSize]).toEqual([around, '0.875rem']);
  }
});

/** What was brought into view, by what it says. jsdom has no such method. */
function watchReveals(): string[] {
  const revealed: string[] = [];
  Element.prototype.scrollIntoView = function reveal(this: Element) {
    revealed.push(this.textContent ?? '');
  };
  return revealed;
}

const ask = async (): Promise<void> => void fireEvent.click(await screen.findByTestId('tier-cta-network'));

it('brings the answer to an ask into view, a second refusal too', async () => {
  const revealed = watchReveals();
  await mountPlan();
  await ask();
  await waitFor(() => expect(revealed).toEqual(['The server is busy.']));
  await waitFor(() => expect(screen.getByTestId('tier-cta-network').hasAttribute('disabled')).toBe(false));
  await ask();
  await waitFor(() => expect(revealed).toEqual(['The server is busy.', 'The server is busy.']));
});

it('stays where it was opened when a request was already open', async () => {
  const revealed = watchReveals();
  await mountPlan(OPEN);
  await screen.findByTestId('plan-request-open');
  expect(revealed).toEqual([]);
});

it('brings the word of an accepted ask into view, on the page of the plans too', async () => {
  const revealed = watchReveals();
  const filed: OpenPlanRequest[] = [];
  const { plansPage: Plans } = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async (input, init) => {
      if (init?.method === 'POST') {
        filed.push(OPEN);
        return Response.json({ data: { request: { id: OPEN.id, status: 'open' }, created: true } });
      }
      return Response.json({ data: String(input).endsWith('/plan') ? { plan: PLAN } : { request: filed[0] ?? null } });
    },
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
  });
  render(<Plans />);
  await ask();
  const banner = await screen.findByTestId('plan-request-open');
  await waitFor(() => expect(revealed).toEqual([banner.textContent]));
});
