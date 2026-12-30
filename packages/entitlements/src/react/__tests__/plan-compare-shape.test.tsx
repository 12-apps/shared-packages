// @vitest-environment jsdom
/**
 * The dialog's shape: a sheet at the foot of a phone, a centred dialog on a
 * wider screen, and its plan links on one line wherever they all fit (FUT-7300).
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComparisonTier, TenantPlanPayload } from '../../plan-wire';
import { createWebEntitlements } from '../create-web-entitlements';
import { PT_BR_ENTITLEMENTS_WEB_COPY } from '../pt-BR';

const tier = (key: string): ComparisonTier => ({
  key,
  name: key,
  priceCents: null,
  price: null,
  priceNote: null,
  pitch: '',
  headline: '',
  headlineUnit: '',
  current: key === 'free',
  upgrade: key !== 'free',
  recommended: false,
  sections: [
    {
      title: 'Reports',
      lines: [{ key: 'export', label: 'Export', included: key !== 'free', detail: null }],
    },
  ],
});

function mount(keys: string[]): void {
  const plan: TenantPlanPayload = {
    planKey: 'free',
    name: 'free',
    priceCents: 0,
    price: null,
    features: [],
    comparison: keys.map(tier),
  };
  const web = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async () => Response.json({ data: { plan } }),
    canRequestPlanChange: true,
    copy: PT_BR_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/planos',
  });
  render(
    <web.PlanCompare
      open
      onClose={() => undefined}
      rows={[{ key: 'export', label: 'Export' }]}
      offer="each"
    />,
  );
}

/** Lays the row of links out: each link 100 px wide, in a row `room` px wide. */
function layOutLinks(room: number): void {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = real(element, pseudo);
    if (element.getAttribute('data-testid') !== 'plan-compare-each') return style;
    return new Proxy(style, {
      get(target, name) {
        const { gridTemplateColumns } = (element as HTMLElement).style;
        if (name === 'width') return `${room}px`;
        if (name === 'columnGap') return '8px';
        if (name === 'gridTemplateColumns' && gridTemplateColumns.includes('max-content')) {
          return Array.from(element.children, () => '100px').join(' ');
        }
        const value: unknown = Reflect.get(target, name, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('three plans to look at', () => {
  it.each([
    { room: 1000, columns: 'repeat(3, minmax(0, 1fr))' },
    { room: 300, columns: 'minmax(0, 1fr)' },
  ])('in $room px are laid out as $columns', async ({ room, columns }) => {
    layOutLinks(room);
    mount(['free', 'basic', 'plus', 'pro']);
    const row = await screen.findByTestId('plan-compare-each');
    expect(getComputedStyle(row).gridTemplateColumns).toBe(columns);
  });
});

describe('where the dialog stands', () => {
  it.each([
    { screenIs: 'a phone', phone: true, margin: 'auto' },
    { screenIs: 'wider', phone: false, margin: '' },
  ])('$screenIs: top margin "$margin"', async ({ phone, margin }) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: phone && query.includes('max-width'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }));
    mount(['free', 'pro']);
    await screen.findByTestId('plan-compare-each');
    const top = getComputedStyle(screen.getByRole('dialog')).marginTop;
    expect(top === 'auto').toBe(margin === 'auto');
  });
});
