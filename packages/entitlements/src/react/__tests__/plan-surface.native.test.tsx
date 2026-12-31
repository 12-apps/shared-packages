import { NavigationProvider } from '@12-apps/ui/navigation/Link';
import { UiProvider } from '@12-apps/ui/provider';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { entitlementsWebManifest } from '../../manifest/web';
import type { ComparisonTier, OpenPlanRequest, TenantFeatureView, TenantPlanPayload } from '../../plan-wire';
import { EN_US_ENTITLEMENTS_WEB_COPY, EntitlementsProvider, raiseUpsell } from '../index';
import { linkTarget } from '../link-target.native';

/**
 * The plan surface through `@12-apps/ui`'s NATIVE pieces (the `react-native`
 * export condition), drawn by react-native-web and built the way a native host
 * builds it: from the web manifest, with no `LinkComponent`.
 */

const tier = (key: string, name: string, over: Partial<ComparisonTier> = {}): ComparisonTier => ({
  key,
  name,
  priceCents: 9900,
  price: '99.00 cr',
  priceNote: '/cycle',
  pitch: `The ${name} pitch`,
  headline: 'unlimited',
  headlineUnit: 'stations',
  current: false,
  upgrade: true,
  recommended: false,
  sections: [
    {
      title: 'Telemetry',
      lines: [
        { key: 'stations', label: 'Stations', included: true, detail: 'up to 9' },
        { key: 'alerts', label: 'Alerts by suit', included: name === 'Network', detail: null },
      ],
    },
  ],
  ...over,
});

const feature = (key: string, over: Partial<TenantFeatureView> = {}): TenantFeatureView => ({
  feature: key,
  description: key,
  enabled: true,
  note: '',
  reason: 'enabled',
  limit: null,
  used: null,
  requiredPlan: null,
  requiredPlanLabel: null,
  ...over,
});

const PLAN: TenantPlanPayload = {
  planKey: 'hobby',
  name: 'Hobby',
  priceCents: 0,
  price: '0.00 cr',
  comparison: [
    tier('hobby', 'Hobby', { current: true, upgrade: false }),
    tier('network', 'Network', { recommended: true }),
  ],
  features: [
    feature('exports'),
    feature('siren', { enabled: false, reason: 'disabled-by-tenant', note: 'You switched this off.' }),
    feature('alerts', { enabled: false, reason: 'not-entitled', requiredPlan: 'network', requiredPlanLabel: 'Network' }),
  ],
};

const LOCKED: ComponentProps<typeof EntitlementsProvider>['snapshot'] = {
  tenantId: 'acme',
  planKey: 'hobby',
  status: 'active',
  features: {
    alerts: { feature: 'alerts', enabled: false, reason: 'not-entitled', limit: null, policy: 'disable', requiredPlan: 'network' },
    exports: { feature: 'exports', enabled: true, reason: 'enabled', limit: null, policy: 'disable', requiredPlan: null },
  },
};

type Create = typeof entitlementsWebManifest.surface.create;

/** A server that keeps the ask it takes, or answers 503 to it. */
function serverOf(refuses: boolean): typeof fetch {
  const filed: OpenPlanRequest[] = [];
  return async (input, init) => {
    if (init?.method === 'POST') {
      if (refuses) return Response.json({ error: 'The server is busy.' }, { status: 503 });
      filed.push({ id: 'ask-1', requestedPlanKey: 'network', createdAt: '2026-01-15T09:00:00.000Z' });
      return Response.json({ data: { request: { id: 'ask-1', status: 'open' }, created: true } });
    }
    return Response.json({ data: String(input).endsWith('/plan') ? { plan: PLAN } : { request: filed[0] ?? null } });
  };
}

function surfaceOf(refuses = false, over: Partial<Parameters<Create>[0]> = {}): ReturnType<Create> {
  return entitlementsWebManifest.surface.create({
    apiBase: '/api/admin/acme',
    fetchImpl: serverOf(refuses),
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/plans',
    featuresPath: '/acme/features',
    switchLocation: () => ({ path: '/acme/switches', label: 'Settings' }),
    ...over,
  });
}

function mount(children: ReactNode) {
  const navigate = vi.fn();
  const binding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/', search: '', hash: '', state: null, key: 'test' }),
    useParams: () => ({}),
  };
  render(<NavigationProvider binding={binding}>{children}</NavigationProvider>);
  return navigate;
}

const pressLinkIn = (testId: string): boolean =>
  fireEvent.click(within(screen.getByTestId(testId)).getByRole('link'));

/** A device cuts a label held to one line; one that wraps is held to none. */
function expectLabelToWrap(testId: string): void {
  const button = screen.getByTestId(testId);
  const held = [button, ...button.querySelectorAll('*')].filter((node) => getComputedStyle(node).whiteSpace === 'nowrap');
  expect(button.textContent).not.toBe('');
  expect(held).toEqual([]);
}

/** react-native-web reads the window from the root element's width, and again on `resize`. */
function setWindow(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => void window.dispatchEvent(new Event('resize')));
}

afterEach(() => {
  // No class of the web renderer anywhere, the overlays included.
  expect(document.body.innerHTML).not.toContain('Mui');
  cleanup();
});

describe('the plan page on native', () => {
  it('draws a card for each plan and files an ask from one', async () => {
    const { page: Page } = surfaceOf();
    mount(<Page />);
    const card = within(await screen.findByTestId('tier-card-network'));
    expect(card.getByText('99.00 cr')).toBeDefined();
    expect(card.getByText('The Network pitch')).toBeDefined();
    fireEvent.click(await screen.findByTestId('tier-cta-network'));
    expect((await screen.findByTestId('plan-request-open')).textContent).toContain('network');
    await waitFor(() => expect(screen.queryAllByTestId('tier-cta-network')).toHaveLength(0));
  });

  it('announces why an ask was refused, and keeps the button', async () => {
    const { page: Page } = surfaceOf(true);
    mount(<Page />);
    fireEvent.click(await screen.findByTestId('tier-cta-network'));
    expect((await screen.findByTestId('plan-request-error')).textContent).toContain('The server is busy.');
    expect(screen.getByRole('alert')).toBeDefined();
    expect(screen.getByTestId('tier-cta-network')).toBeDefined();
  });

  it('opens the switch of a feature the tenant turned off through the bound router', async () => {
    const { page: Page } = surfaceOf();
    const navigate = mount(<Page />);
    await screen.findByTestId('plan-switch-siren');
    pressLinkIn('plan-switch-siren');
    expect(navigate).toHaveBeenCalledWith('/acme/switches', expect.anything());
  });

  it('shows the quiet features on demand', async () => {
    const { page: Page } = surfaceOf();
    mount(<Page />);
    const toggle = await screen.findByTestId('plan-status-toggle');
    expect(screen.queryAllByTestId('plan-feature-exports')).toHaveLength(0);
    fireEvent.click(toggle);
    expect(screen.getByTestId('plan-feature-exports')).toBeDefined();
  });
});

describe('the card grid on native', () => {
  // react-native-web hands a grid its measured width through one ResizeObserver; jsdom has none.
  const layout: { notify?: ResizeObserverCallback } = {};
  class LayoutObserver {
    constructor(notify: ResizeObserverCallback) {
      layout.notify = notify;
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => setWindow(0));

  it.each([
    { width: 950, share: 100 },
    { width: 1024, share: 49 },
  ])("turns at the host theme's own breakpoints: a card takes about $share% at $width", async ({ width, share }) => {
    setWindow(width);
    const { page: Page } = surfaceOf();
    mount(
      <UiProvider theme={{ breakpoints: { md: 1024, lg: 1280 } }}>
        <Page />
      </UiProvider>,
    );
    const grid = await screen.findByTestId('tier-cards');
    Object.defineProperty(grid, 'offsetWidth', { value: width });
    Object.defineProperty(grid, 'offsetHeight', { value: 400 });
    act(() => layout.notify?.([{ target: grid } as unknown as ResizeObserverEntry], {} as ResizeObserver));
    await waitFor(() => expect(getComputedStyle(grid).flexDirection).toBe('row'));
    const cell = screen.getByTestId('tier-card-network').parentElement as HTMLElement;
    expect(Math.round(Number.parseFloat(getComputedStyle(cell).maxWidth))).toBe(share);
  });
});

describe('large device text on native', () => {
  it('wraps the label of every button of the plan page', async () => {
    const { page: Page } = surfaceOf();
    mount(<Page />);
    await screen.findByTestId('tier-cta-network');
    ['tier-cta-hobby', 'tier-cta-network', 'plan-compare-toggle', 'plan-status-toggle'].forEach(expectLabelToWrap);
  });

  it('wraps the label of the upgrade button, the page lock and the upsell', async () => {
    const { UpgradeButton, withEntitlement, UpsellHost } = surfaceOf();
    const Alerts = withEntitlement('alerts', () => <>the alerts page</>);
    mount(
      <EntitlementsProvider snapshot={LOCKED}>
        <UpgradeButton status={402} body={{ code: 'quota_exceeded', feature: 'stations', used: 3, limit: 1, requiredPlan: 'network' }} />
        <Alerts />
        <UpsellHost />
      </EntitlementsProvider>,
    );
    ['upgrade-button', 'page-locked-upsell'].forEach(expectLabelToWrap);
    fireEvent.click(screen.getByTestId('page-locked-upsell'));
    await screen.findByTestId('upsell-cta');
    expectLabelToWrap('upsell-cta');
  });
});

describe('the default link on native', () => {
  it('is underlined, so it reads as a link', async () => {
    const { planSummary: Summary } = surfaceOf();
    mount(<Summary />);
    const words = within(await screen.findByTestId('plan-summary-plans')).getByText(EN_US_ENTITLEMENTS_WEB_COPY.planPage.summaryPlansLink);
    expect(getComputedStyle(words).textDecoration).toContain('underline');
  });

  it('has room to press that moves nothing around it, and words as large as the text around', async () => {
    const { planSummary: Summary } = surfaceOf();
    mount(<Summary />);
    const link = within(await screen.findByTestId('plan-summary-plans')).getByRole('link');
    const { position, top, bottom } = getComputedStyle(link.lastElementChild ?? link);
    expect([position, top, bottom]).toEqual(['absolute', '-16px', '-8px']);
    const words = within(link).getByText(EN_US_ENTITLEMENTS_WEB_COPY.planPage.summaryPlansLink);
    expect(getComputedStyle(words).fontSize).toBe('14px');
  });

  it('names a route, never an address', () => {
    expect(linkTarget('/acme/plans')).toEqual({ to: '/acme/plans' });
  });
});

describe('the plan summary on native', () => {
  it.each([
    ['plan-summary-plans', '/acme/plans'],
    ['plan-summary-features', '/acme/features'],
  ])('%s goes to %s through the bound router', async (testId, path) => {
    const { planSummary: Summary } = surfaceOf();
    const navigate = mount(<Summary />);
    await screen.findByTestId(testId);
    pressLinkIn(testId);
    expect(navigate).toHaveBeenCalledWith(path, expect.anything());
  });

  it('draws the link the host passes instead of its own', async () => {
    const { planSummary: Summary } = surfaceOf(false, { LinkComponent: ({ to }) => <>{`host link to ${to}`}</> });
    mount(<Summary />);
    expect((await screen.findByTestId('plan-summary-plans')).textContent).toBe('host link to /acme/plans');
  });
});

describe('the upsell and the page lock on native', () => {
  it('sells the plan a locked page needs, then leads to every plan', async () => {
    const { withEntitlement, UpsellHost } = surfaceOf();
    const Alerts = withEntitlement('alerts', () => <>the alerts page</>);
    const navigate = mount(
      <EntitlementsProvider snapshot={LOCKED}>
        <Alerts />
        <UpsellHost />
      </EntitlementsProvider>,
    );
    expect(document.body.textContent).not.toContain('the alerts page');
    fireEvent.click(screen.getByTestId('page-locked-upsell'));
    expect((await screen.findByTestId('upsell-plan-name')).textContent).toContain('Network');
    fireEvent.click(screen.getByTestId('upsell-cta'));
    expect((await screen.findByTestId('upsell-request-sent')).textContent).toContain('Network');
    fireEvent.click(screen.getByTestId('upsell-planos-link'));
    expect(navigate).toHaveBeenCalledWith('/acme/plans', expect.anything());
  });

  it('says why the ask of the upsell was refused', async () => {
    const { UpsellHost } = surfaceOf(true);
    mount(<UpsellHost />);
    act(() => raiseUpsell({ feature: 'alerts', requiredPlan: 'network', reason: 'not-entitled' }));
    fireEvent.click(await screen.findByTestId('upsell-cta'));
    expect((await screen.findByTestId('upsell-request-error')).textContent).toContain('The server is busy.');
  });

  it('opens a page the plan includes', () => {
    const { withEntitlement } = surfaceOf();
    const Exports = withEntitlement('exports', () => <>the exports page</>);
    mount(
      <EntitlementsProvider snapshot={LOCKED}>
        <Exports />
      </EntitlementsProvider>,
    );
    expect(document.body.textContent).toContain('the exports page');
    expect(screen.queryAllByTestId('page-locked')).toHaveLength(0);
  });
});
