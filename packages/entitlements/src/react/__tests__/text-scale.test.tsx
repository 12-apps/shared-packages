// @vitest-environment jsdom
/**
 * Large text on a narrow screen stacks the comparison (FUT-7300): a table's
 * floors are px, so at twice the text size its feature names broke inside
 * words. At normal text every layout stays the one the frame's width chose.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ComparisonTier, TenantPlanPayload } from '../../plan-wire';
import { buildMatrix } from '../comparison-rows';
import { ComparisonTable } from '../comparison-table';
import { createWebEntitlements } from '../create-web-entitlements';
import { CompareMatrixView, fullMatrixLayoutFor, matrixLayoutFor } from '../plan-compare-layout';
import { PT_BR_ENTITLEMENTS_WEB_COPY } from '../pt-BR';
import { textScaleFor } from '../text-scale';

const COPY = PT_BR_ENTITLEMENTS_WEB_COPY.comparisonTable;

/** What a 320 px phone leaves the comparison's frame. */
const PHONE_FRAME = 296;
const WIDE_FRAME = 1200;

const TIER: ComparisonTier = {
  key: 'free',
  name: 'Gratuito',
  priceCents: null,
  price: null,
  priceNote: null,
  pitch: '',
  headline: '',
  headlineUnit: '',
  current: true,
  upgrade: false,
  recommended: false,
  sections: [
    {
      title: 'Atendimento',
      lines: [
        {
          key: 'chat',
          label: 'Atendente de chat com IA',
          included: false,
          detail: null,
        },
      ],
    },
  ],
};

/**
 * Lays the page out: the ruler as wide as the text makes it, the stacked rows as
 * wide as their `content` needs, any other box as wide as the frame.
 */
function layOut(frame: number, textScale: number, content = frame): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function read(
    this: Element,
  ) {
    const ruler = this.getAttribute('data-testid') === 'plan-matrix-text-ruler';
    const rows = getComputedStyle(this).minWidth === 'min-content';
    return new DOMRect(0, 0, ruler ? 16 * textScale : rows ? content : frame, 0);
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('textScaleFor', () => {
  it('is how much wider than normal the ruler is, and 1 with no measure', () => {
    expect(textScaleFor(null)).toBe(1);
    expect(textScaleFor(0)).toBe(1);
    expect(textScaleFor(16)).toBe(1);
    expect(textScaleFor(20)).toBe(1.25);
    expect(textScaleFor(32)).toBe(2);
  });

  it("does not take a theme's density, or smaller text, for large text", () => {
    expect(textScaleFor(16 * 1.1)).toBe(1);
    expect(textScaleFor(12)).toBe(1);
  });
});

describe('the layouts under a text scale', () => {
  it('grows the floors of the dialog table with the text', () => {
    // One tier's floors: 248 px and the border's 2, then 496 and 2.
    expect(matrixLayoutFor(250, 1, 1)).toBe('table');
    expect(matrixLayoutFor(PHONE_FRAME, 1, 2)).toBe('stacked');
    expect(matrixLayoutFor(498, 1, 2)).toBe('table');
    expect(matrixLayoutFor(497, 1, 2)).toBe('stacked');
  });

  it('keeps the full table at any width while the text is normal', () => {
    for (const width of [null, 200, PHONE_FRAME, WIDE_FRAME]) {
      expect(fullMatrixLayoutFor(width, 1)).toBe('table');
    }
  });

  it('stacks it where half the frame is under the label floor at that scale', () => {
    expect(fullMatrixLayoutFor(PHONE_FRAME, 2)).toBe('stacked');
    expect(fullMatrixLayoutFor(879, 2)).toBe('stacked');
    expect(fullMatrixLayoutFor(880, 2)).toBe('table');
    expect(fullMatrixLayoutFor(null, 2)).toBe('table');
  });
});

describe.each([
  { frame: PHONE_FRAME, scale: 1, layout: 'table' },
  { frame: PHONE_FRAME, scale: 1.1, layout: 'table' },
  { frame: PHONE_FRAME, scale: 2, layout: 'stacked' },
  { frame: WIDE_FRAME, scale: 2, layout: 'table' },
])('one plan in a $frame px frame, text at $scale times', ({ frame, scale, layout }) => {
  it(`draws the dialog's rows as ${layout}`, () => {
    layOut(frame, scale);
    render(
      <CompareMatrixView
        tiers={[TIER]}
        sections={buildMatrix([TIER])}
        copy={COPY}
        badges={{
          currentLabel: 'Seu plano',
          offeredKey: null,
          offeredLabel: null,
        }}
        width={frame}
      />,
    );
    expect(screen.queryAllByTestId('plan-compare-table')).toHaveLength(layout === 'table' ? 1 : 0);
    expect(screen.queryAllByTestId('plan-compare-stacked')).toHaveLength(
      layout === 'stacked' ? 1 : 0,
    );
  });

  it(`draws the plan page's rows as ${layout}`, () => {
    layOut(frame, scale);
    render(<ComparisonTable tiers={[TIER]} copy={COPY} />);
    fireEvent.click(screen.getByTestId('plan-compare-toggle'));
    expect(screen.queryAllByTestId('plan-comparison-table')).toHaveLength(
      layout === 'table' ? 1 : 0,
    );
    expect(screen.queryAllByTestId('plan-compare-stacked')).toHaveLength(
      layout === 'stacked' ? 1 : 0,
    );
    expect(screen.getByText('Atendente de chat com IA')).toBeDefined();
  });
});

describe('stacked rows wider than their frame', () => {
  /** The width the element's line may take: the first cap on the way up. */
  function capOf(element: HTMLElement): string | undefined {
    for (let at: HTMLElement | null = element; at !== null; at = at.parentElement) {
      const { maxWidth } = getComputedStyle(at);
      if (maxWidth !== '' && maxWidth !== 'none') return maxWidth;
    }
    return undefined;
  }

  it('keeps the feature, the section and the legend in the part that shows', () => {
    layOut(PHONE_FRAME, 2);
    render(
      <CompareMatrixView
        tiers={[TIER]}
        sections={buildMatrix([TIER]).flatMap((section) => [
          section,
          { ...section, title: 'Vendas', rows: [] },
        ])}
        copy={COPY}
        badges={{
          currentLabel: 'Seu plano',
          offeredKey: null,
          offeredLabel: null,
        }}
        width={PHONE_FRAME}
      />,
    );
    expect(capOf(screen.getByTestId('plan-matrix-label'))).toBe(`${PHONE_FRAME}px`);
    expect(capOf(screen.getByText('ATENDIMENTO'))).toBe(`${PHONE_FRAME}px`);
    expect(capOf(screen.getByTestId('plan-matrix-current'))).toBe(`${PHONE_FRAME}px`);
    // The marks keep the columns' own width, and scroll.
    expect(capOf(screen.getByTestId('plan-matrix-tier-free'))).toBeUndefined();
  });
});

// jsdom has none. This one speaks only when `resizeText` says so.
class ToldResizeObserver {
  static readonly told = new Set<() => void>();
  readonly #tell: () => void;
  constructor(callback: ResizeObserverCallback) {
    this.#tell = () => callback([], this);
  }
  observe(): void {
    ToldResizeObserver.told.add(this.#tell);
  }
  unobserve(): void {}
  disconnect(): void {
    ToldResizeObserver.told.delete(this.#tell);
  }
}

const PAID: ComparisonTier = {
  ...TIER,
  key: 'pro',
  name: 'Profissional',
  current: false,
  upgrade: true,
  sections: [
    {
      title: 'Atendimento',
      lines: [
        {
          key: 'chat',
          label: 'Atendente de chat com IA',
          included: true,
          detail: null,
        },
      ],
    },
  ],
};

/** The reader's text takes another size while the screen is open. */
function resizeText(textScale: number): void {
  layOut(PHONE_FRAME, textScale);
  act(() => [...ToldResizeObserver.told].forEach((tell) => tell()));
}

/** Opens the dialog; a request for a plan is answered with `status`. Returns what opens and closes it. */
async function mountDialog(
  offer: 'one' | 'each',
  status: number,
): Promise<(open: boolean) => void> {
  const plan: TenantPlanPayload = {
    planKey: 'free',
    name: 'Gratuito',
    priceCents: 0,
    price: null,
    features: [],
    comparison: [TIER, PAID],
  };
  const web = createWebEntitlements({
    apiBase: '/api/admin/acme',
    fetchImpl: async (_url, init) =>
      init?.method === 'POST'
        ? Response.json({ data: {} }, { status })
        : Response.json({ data: { plan } }),
    canRequestPlanChange: true,
    copy: PT_BR_ENTITLEMENTS_WEB_COPY,
    plansPath: '/acme/planos',
  });
  const dialog = (open: boolean): JSX.Element => (
    <web.PlanCompare
      open={open}
      {...(offer === 'each' ? { offer } : {})}
      onClose={() => undefined}
      rows={[{ key: 'chat', label: 'Atendente de chat com IA' }]}
    />
  );
  const { rerender } = render(dialog(true));
  await screen.findByTestId('plan-compare');
  return (open) => rerender(dialog(open));
}

describe('the frame of the stacked rows', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', ToldResizeObserver));

  async function openDialog(): Promise<void> {
    await mountDialog('one', 200);
    await screen.findByTestId('plan-compare-stacked');
  }

  async function openPlanPage(): Promise<void> {
    render(<ComparisonTable tiers={[TIER]} copy={COPY} />);
    fireEvent.click(screen.getByTestId('plan-compare-toggle'));
    await screen.findByTestId('plan-compare-stacked');
  }

  const places = [
    {
      place: 'dialog',
      open: openDialog,
      name: PT_BR_ENTITLEMENTS_WEB_COPY.planCompare.title,
    },
    { place: 'plan page', open: openPlanPage, name: COPY.open },
  ];

  it.each(places)('scrolls sideways in the $place, as "$name"', async ({ open, name }) => {
    layOut(PHONE_FRAME, 2, PHONE_FRAME + 90);
    await open();
    const region = screen.getByRole('region', { name });
    expect(region.contains(screen.getByTestId('plan-compare-stacked'))).toBe(true);
    await waitFor(() => expect(region.tabIndex).toBe(0));
    expect(getComputedStyle(region).overflowX).toBe('auto');
  });

  it.each(places)('is no region in the $place where all of it fits', async ({ open }) => {
    layOut(PHONE_FRAME, 2);
    await open();
    expect(screen.queryAllByRole('region')).toHaveLength(0);
  });
});

describe("the dialog's actions", () => {
  /** Does the element scroll with the comparison, or stay under it? */
  const scrolls = (testId: string): boolean => {
    const content = screen.getByTestId('plan-compare').closest('.MuiDialogContent-root');
    return content?.contains(screen.getByTestId(testId)) ?? false;
  };
  const before = (first: string, then: string): boolean =>
    (screen.getByTestId(first).compareDocumentPosition(screen.getByTestId(then)) &
      Node.DOCUMENT_POSITION_FOLLOWING) !==
    0;

  const shown = vi.fn<(this: Element, options?: ScrollIntoViewOptions) => void>();
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', ToldResizeObserver);
    shown.mockReset();
    // jsdom lays nothing out and has no `scrollIntoView`.
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      value: shown,
      configurable: true,
    });
  });
  afterEach(() => void Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));

  const asks = [
    { offer: 'one', testId: 'plan-compare-footer' },
    { offer: 'each', testId: 'plan-compare-each' },
  ] as const;

  it.each(asks)('stay under the rows at normal text ($offer)', async ({ offer, testId }) => {
    layOut(PHONE_FRAME, 1);
    await mountDialog(offer, 200);
    expect(scrolls(testId)).toBe(false);
    expect(before('plan-compare', testId)).toBe(true);
  });

  it.each(asks)('scroll after the rows at large text ($offer)', async ({ offer, testId }) => {
    layOut(PHONE_FRAME, 2);
    await mountDialog(offer, 200);
    expect(scrolls(testId)).toBe(true);
    expect(before('plan-compare', testId)).toBe(true);
  });

  it.each([
    { answer: 'refusal', status: 500, testId: 'upsell-request-error' },
    { answer: 'receipt', status: 200, testId: 'upsell-request-sent' },
  ])('bring the $answer into view as it appears', async ({ status, testId }) => {
    layOut(PHONE_FRAME, 2);
    await mountDialog('one', status);
    expect(shown).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('upsell-cta'));
    const answer = await screen.findByTestId(testId);
    expect(scrolls(testId)).toBe(true);
    // Once, and a refusal with the button that tries again.
    expect(shown.mock.calls).toEqual([[{ block: 'nearest' }]]);
    const [seen] = shown.mock.contexts;
    expect(seen?.contains(answer)).toBe(true);
    // The box around the alert: the alert itself is still entering, lifted and small.
    expect(seen).not.toBe(answer);
    for (const again of screen.queryAllByTestId('upsell-cta')) {
      expect(seen?.contains(again)).toBe(true);
    }
  });

  it.each([
    { answer: 'refusal', status: 500, testId: 'upsell-request-error' },
    { answer: 'receipt', status: 200, testId: 'upsell-request-sent' },
  ])('keep the $answer when the text size changes, not after a close', async (sent) => {
    layOut(PHONE_FRAME, 1);
    const show = await mountDialog('one', sent.status);
    fireEvent.click(screen.getByTestId('upsell-cta'));
    await screen.findByTestId(sent.testId);
    expect(scrolls(sent.testId)).toBe(false);
    resizeText(2);
    expect(scrolls(sent.testId)).toBe(true);
    resizeText(1);
    expect(scrolls(sent.testId)).toBe(false);

    show(false);
    show(true);
    await screen.findByTestId('upsell-cta');
    expect(screen.queryAllByTestId(sent.testId)).toHaveLength(0);
  });
});
