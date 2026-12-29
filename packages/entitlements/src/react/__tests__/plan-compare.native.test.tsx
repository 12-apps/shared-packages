import { NavigationProvider } from '@12-apps/ui/navigation/Link';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComparisonTier } from '../../plan-wire';
import { buildMatrix } from '../comparison-rows';
import { ComparisonTable } from '../comparison-table';
import { EN_US_ENTITLEMENTS_WEB_COPY } from '../en-US';
import { PlanCompareDialog, type PlanCompareProps } from '../plan-compare-dialog';
import { CompareMatrixView } from '../plan-compare-layout';
import type { ResolvedWebConfig } from '../web-config';

/**
 * The plan comparison through `@12-apps/ui`'s NATIVE pieces (the
 * `react-native` export condition), drawn by react-native-web.
 */

const COPY = EN_US_ENTITLEMENTS_WEB_COPY;
const KEYS = ['reports.export', 'reports.schedule'];

/** `free` is the tenant's own and has no row; the last tier has both; the ones between have one. */
function tiersOf(count: number): ComparisonTier[] {
  const names = ['Free', 'Basic', 'Plus', 'Pro', 'Max'].slice(0, count - 1).concat('Network');
  return names.map((name, index) => ({
    key: name.toLowerCase(),
    name,
    priceCents: null,
    price: null,
    priceNote: null,
    pitch: '',
    headline: '',
    headlineUnit: '',
    current: index === 0,
    upgrade: index > 0,
    recommended: false,
    sections: [
      {
        title: 'Reports',
        lines: [
          { key: 'reports.export', label: 'Export reports', included: index > 0, detail: null },
          {
            key: 'reports.schedule',
            label: 'Scheduled reports',
            included: index === names.length - 1,
            detail: index === names.length - 1 ? 'up to 9' : null,
          },
        ],
      },
    ],
  }));
}

const payload = (comparison: ComparisonTier[]): Response =>
  Response.json({
    data: {
      plan: { planKey: 'free', name: 'Free', priceCents: 0, price: null, features: [], comparison },
    },
  });

function mount(
  fetchImpl: typeof fetch,
  props: Partial<PlanCompareProps> = {},
  over: Partial<ResolvedWebConfig> = {},
) {
  const navigate = vi.fn();
  const onClose = vi.fn();
  const config: ResolvedWebConfig = {
    apiBase: '/api/admin/acme',
    fetchImpl,
    canRequestPlanChange: true,
    copy: COPY,
    switchLocation: () => null,
    plansPath: '/acme/plans',
    featuresPath: null,
    LinkComponent: () => null,
    ...over,
  };
  const binding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/', search: '', hash: '', state: null, key: 'test' }),
    useParams: () => ({}),
  };
  render(
    <NavigationProvider binding={binding}>
      <PlanCompareDialog open onClose={onClose} keys={KEYS} config={config} {...props} />
    </NavigationProvider>,
  );
  return { navigate, onClose };
}

const loads =
  (count: number): typeof fetch =>
  async () =>
    payload(tiersOf(count));

/** No class of the web renderer anywhere, the overlay included: the native pieces drew this. */
const expectNoWebRenderer = (): void => expect(document.body.innerHTML).not.toContain('Mui');

afterEach(cleanup);

describe('the open dialog on native', () => {
  it.each([2, 3, 6])('compares %i plans, one column each', async (count) => {
    mount(loads(count));
    const table = await screen.findByRole('table');
    const heads = within(table).getAllByRole('columnheader');
    expect(heads).toHaveLength(count + 1);
    const rows = screen.getAllByTestId('plan-matrix-row');
    expect(rows).toHaveLength(2);
    // The marks are worded: every tier says whether it has the feature.
    expect(within(rows[0] as HTMLElement).getAllByLabelText('Included')).toHaveLength(count - 1);
    expect(within(rows[0] as HTMLElement).getAllByLabelText('Not included')).toHaveLength(1);
    expect(within(rows[1] as HTMLElement).getByText('up to 9')).toBeTruthy();
    expectNoWebRenderer();
  });

  it('marks the plan of today and the one offered in words', async () => {
    mount(loads(3));
    const current = await screen.findByTestId('plan-matrix-tier-free');
    expect(within(current).getByTestId('plan-matrix-current').textContent).toBe(
      COPY.planCompare.currentBadge,
    );
    expect(
      within(screen.getByTestId('plan-matrix-tier-network')).getByTestId('plan-matrix-offered')
        .textContent,
    ).toBe(COPY.planCompare.offeredBadge);
  });

  it('says a refused request as an error, not as news', async () => {
    mount(async (_url, init) =>
      init?.method === 'POST' ? Response.json({}, { status: 500 }) : payload(tiersOf(3)),
    );
    fireEvent.click(await screen.findByTestId('upsell-cta'));
    const said = await screen.findByTestId('upsell-request-error');
    expect(said.getAttribute('aria-live')).toBe('assertive');
  });

  it('asks for the offered plan once, and says it was received', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (_url, init) =>
      init?.method === 'POST' ? Response.json({ data: {} }) : payload(tiersOf(3)),
    );
    mount(fetchImpl, { feature: 'reports.schedule' });
    const ask = await screen.findByTestId('upsell-cta');
    expect(screen.getByTestId('upsell-plan-name').textContent).toContain('Network');
    fireEvent.click(ask);
    fireEvent.click(ask);
    expect((await screen.findByTestId('upsell-request-sent')).textContent).toContain('Network');
    const posts = fetchImpl.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String(posts[0]?.[1]?.body))).toEqual({
      requestedPlan: 'network',
      feature: 'reports.schedule',
    });
  });

  it('says who can ask when this person cannot', async () => {
    mount(loads(3));
    expect(await screen.findByTestId('upsell-cta')).toBeTruthy();
    cleanup();
    mount(loads(3), {}, { canRequestPlanChange: false });
    expect((await screen.findByTestId('upsell-ask-admin')).textContent).toBe(COPY.upsell.askAdmin);
    await waitFor(() => expect(screen.queryByTestId('upsell-cta')).toBeNull());
  });

  it('opens the plans page through the navigator, and closes', async () => {
    const { navigate, onClose } = mount(loads(3));
    fireEvent.click(await screen.findByTestId('plan-compare-all-plans'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[0]).toBe('/acme/plans');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gives the link to every plan a 40 px target', async () => {
    mount(loads(3));
    // The inline style: jsdom computes no line height.
    const { style } = await screen.findByTestId('plan-compare-all-plans');
    const parts = [style.paddingTop, style.lineHeight, style.paddingBottom];
    expect(parts.reduce((sum, px) => sum + Number.parseFloat(px), 0)).toBeCloseTo(40);
  });

  it.each([2, 3, 6])('of %i plans, offers each one on sale, at its own address', async (count) => {
    const { navigate, onClose } = mount(loads(count), { offer: 'each' });
    const last = await screen.findByTestId('plan-compare-learn-network');
    const links = within(screen.getByTestId('plan-compare-each')).getAllByRole('link');
    expect(links).toHaveLength(count - 1);
    expect(links[links.length - 1]).toBe(last);
    fireEvent.click(last);
    expect(navigate.mock.calls[0]?.[0]).toBe('/acme/plans?plan=network');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('waits, then says a failed read and tries again', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('{}', { status: 500 }))
      .mockResolvedValueOnce(payload(tiersOf(2)));
    mount(fetchImpl);
    expect(screen.getByTestId('plan-compare-loading')).toBeTruthy();
    fireEvent.click(await screen.findByTestId('plan-compare-error-retry-button'));
    expect(await screen.findByRole('table')).toBeTruthy();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('the rows where a table cannot fit, on native', () => {
  it('puts the label on its own line and every plan under it', async () => {
    const tiers = tiersOf(3);
    const at = (width: number) => (
      <CompareMatrixView
        tiers={tiers}
        sections={buildMatrix(tiers)}
        copy={COPY.comparisonTable}
        badges={{
          currentLabel: COPY.planCompare.currentBadge,
          offeredKey: 'network',
          offeredLabel: COPY.planCompare.offeredBadge,
        }}
        width={width}
      />
    );
    const { rerender } = render(at(900));
    expect(screen.getByRole('table')).toBeTruthy();
    rerender(at(262));
    expect(screen.getByTestId('plan-compare-stacked')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    const [row] = screen.getAllByTestId('plan-matrix-row');
    expect(within(row as HTMLElement).getByTestId('plan-matrix-label').textContent).toBe(
      'Export reports',
    );
    expect(within(row as HTMLElement).getAllByText(/^(Free|Basic|Network)$/)).toHaveLength(3);
    expect(screen.getByTestId('plan-matrix-current').parentElement?.textContent).toBe(
      `${COPY.planCompare.currentBadge}: Free`,
    );
    expectNoWebRenderer();
  });
});

describe('the plan page comparison on native', () => {
  it('opens and closes under its own button', async () => {
    render(<ComparisonTable tiers={tiersOf(3)} copy={COPY.comparisonTable} />);
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    fireEvent.click(screen.getByText(COPY.comparisonTable.open));
    expect(await screen.findByRole('table')).toBeTruthy();
    fireEvent.click(screen.getByText(COPY.comparisonTable.close));
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
    expectNoWebRenderer();
  });
});
