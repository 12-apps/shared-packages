// @vitest-environment jsdom
/**
 * Large text on a narrow screen stacks the comparison (FUT-7300): a table's
 * floors are px, so at twice the text size its feature names broke inside
 * words. At normal text every layout stays the one the frame's width chose.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComparisonTier } from '../../plan-wire';
import { buildMatrix } from '../comparison-rows';
import { ComparisonTable } from '../comparison-table';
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
      lines: [{ key: 'chat', label: 'Atendente de chat com IA', included: false, detail: null }],
    },
  ],
};

/** Lays the page out: the ruler as wide as the text makes it, any other box as wide as the frame. */
function layOut(frame: number, textScale: number): void {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function read(
    this: Element,
  ) {
    const ruler = this.getAttribute('data-testid') === 'plan-matrix-text-ruler';
    return new DOMRect(0, 0, ruler ? 16 * textScale : frame, 0);
  });
}

afterEach(() => vi.restoreAllMocks());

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
        badges={{ currentLabel: 'Seu plano', offeredKey: null, offeredLabel: null }}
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
        badges={{ currentLabel: 'Seu plano', offeredKey: null, offeredLabel: null }}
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
