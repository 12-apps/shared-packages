// @vitest-environment jsdom
/**
 * The tenant's own plan is marked twice in the table: a line under its name,
 * and, where a badge words it, a shade down its column (FUT-7300).
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ComparisonTier } from '../../plan-wire';
import { ComparisonMatrix, type MatrixDensity } from '../comparison-matrix';
import { buildMatrix } from '../comparison-rows';
import { IncludedMark } from '../marks';
import { PT_BR_ENTITLEMENTS_WEB_COPY } from '../pt-BR';

function tier(key: string, current: boolean): ComparisonTier {
  return {
    key,
    name: key,
    priceCents: null,
    price: null,
    priceNote: null,
    pitch: '',
    headline: '',
    headlineUnit: '',
    current,
    upgrade: !current,
    recommended: false,
    sections: [
      { title: 'Vendas', lines: [{ key: 'chat', label: 'Chat', included: true, detail: null }] },
    ],
  };
}

function draw(currentLabel: string | null, density: MatrixDensity = 'full'): void {
  const tiers = [tier('free', true), tier('pro', false)];
  render(
    <ComparisonMatrix
      tiers={tiers}
      sections={buildMatrix(tiers)}
      copy={PT_BR_ENTITLEMENTS_WEB_COPY.comparisonTable}
      density={density}
      badges={{ currentLabel, offeredKey: null, offeredLabel: null }}
    />,
  );
}

const head = (key: string): HTMLElement => screen.getByTestId(`plan-matrix-tier-${key}`);

/** The lines drawn over a head's foot. */
const lines = (key: string): Element[] =>
  [...head(key).children].filter((child) => getComputedStyle(child).position === 'absolute');

function shade(key: string): string {
  const cell = head(key).closest('th');
  if (cell === null) throw new Error(`no header cell for ${key}`);
  return getComputedStyle(cell).backgroundColor;
}

describe("the tenant's own plan in the table", () => {
  it('has the line under its name, and no other plan has one', () => {
    draw(null);
    expect(lines('free')).toHaveLength(1);
    expect(lines('pro')).toHaveLength(0);
  });

  it('is shaded where a badge words it, and only there', () => {
    draw('Seu plano');
    expect(shade('free')).not.toBe(shade('pro'));
  });

  it('is not shaded with no badge', () => {
    draw(null);
    expect(shade('free')).toBe(shade('pro'));
  });
});

describe('the column of feature names', () => {
  const held = (): string => getComputedStyle(screen.getByRole('rowheader')).position;

  it('stays in view where the table scrolls sideways', () => {
    draw(null);
    expect(held()).toBe('sticky');
  });

  it('is an ordinary column in a dialog, whose table never scrolls', () => {
    draw(null, 'compact');
    expect(held()).not.toBe('sticky');
  });
});

describe('the marks', () => {
  it('tick what a plan includes, and dash what it leaves out', () => {
    const drawn = (included: boolean): string =>
      render(<IncludedMark included={included} label={null} />).container.innerHTML;
    expect(drawn(true)).toContain('M8 12.5l2.5 2.5L16 9.5');
    expect(drawn(false)).toContain('M8 12h8');
  });
});
