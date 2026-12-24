import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Breadcrumbs } from './Breadcrumbs';
import { collapseItems } from './Breadcrumbs.collapse';

const copy = { showMore: 'Mostrar mais', moreItems: 'Mais itens' };
const crumbs = (count: number) => Array.from({ length: count }, (_, i) => ({ label: `N${i}` }));
const menu = (count: number, effectiveMaxItems: number) => {
  const { displayItems, collapsedItems } = collapseItems({
    items: crumbs(count),
    effectiveMaxItems,
    collapseBehavior: 'menu',
  });
  return { line: displayItems.map((item) => item.label), hidden: collapsedItems.map((item) => item.label) };
};

describe('collapseItems, behaviour "menu"', () => {
  it.each([
    [8, 5, ['N0', '...', 'N5', 'N6', 'N7'], ['N1', 'N2', 'N3', 'N4']],
    [5, 3, ['N0', '...', 'N4'], ['N1', 'N2', 'N3']],
    [5, 2, ['N0', '...', 'N4'], ['N1', 'N2', 'N3']],
    [5, 1, ['N0', '...', 'N4'], ['N1', 'N2', 'N3']],
    [2, 1, ['N0', 'N1'], []],
    [1, 0, ['N0'], []],
    [3, 3, ['N0', 'N1', 'N2'], []],
  ])('%i crumbs, at most %i: each one is on the line or in the menu', (count, max, line, hidden) => {
    expect(menu(count, max)).toEqual({ line, hidden });
  });
});

describe('Breadcrumbs on the web', () => {
  it.each([1, 2, 3])('draws the menu, its crumbs and the current page with maxItems %i', (maxItems) => {
    // jsdom matches no media query, so the trail counts by `maxItems`.
    render(<Breadcrumbs copy={copy} items={crumbs(5)} maxItems={maxItems} />);
    expect(screen.getByTestId('breadcrumbs-link-0')).toHaveTextContent('N0');
    expect(screen.getByTestId('breadcrumbs-collapsed-menu')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^breadcrumbs-collapsed-item-/).map((crumb) => crumb.textContent)).toEqual([
      'N1',
      'N2',
      'N3',
    ]);
    expect(screen.getByText('N4').closest('[aria-current="page"]')).not.toBeNull();
  });

  describe('leaves the package\'s own collapse as it is, with none of MUI\'s on top', () => {
    afterEach(() => vi.unstubAllGlobals());
    const places = () => screen.getAllByRole('listitem').map((place) => place.textContent);

    it.each([
      ['menu', 9, 10],
      ['menu', 9, 12],
      ['menu', 10, 12],
      ['menu', 12, 15],
      ['ellipsis', 8, 10],
      ['ellipsis', 9, 12],
      ['ellipsis', 12, 15],
    ] as const)('%s, maxItems %i, %i crumbs', (collapseBehavior, maxItems, count) => {
      const items = crumbs(count);
      const { displayItems } = collapseItems({ items, effectiveMaxItems: maxItems, collapseBehavior });
      render(<Breadcrumbs {...{ copy, items, maxItems, collapseBehavior }} />);
      // MUI's own is a button; the package's menu and crumbs are not.
      expect(screen.queryAllByRole('button')).toEqual([]);
      expect(screen.getAllByRole('listitem').filter((place) => !place.hasAttribute('aria-hidden'))).toHaveLength(displayItems.length);
      expect(places().at(-1)).toBe(`N${count - 1}`);
    });

    it('on a phone, by mobileMaxItems', () => {
      const media = { matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
      vi.stubGlobal('matchMedia', () => media);
      render(<Breadcrumbs copy={copy} items={crumbs(12)} maxItems={3} mobileMaxItems={9} />);
      expect(screen.queryAllByRole('button')).toEqual([]);
      expect(places().filter((label) => /^N\d+$/.test(label ?? ''))).toEqual(['N0', 'N5', 'N6', 'N7', 'N8', 'N9', 'N10', 'N11']);
    });
  });
});
