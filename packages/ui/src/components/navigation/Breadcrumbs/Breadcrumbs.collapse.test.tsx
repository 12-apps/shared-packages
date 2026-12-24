import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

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
    expect([0, 1, 2].map((i) => screen.getByTestId(`breadcrumbs-collapsed-item-${i}`).textContent)).toEqual([
      'N1',
      'N2',
      'N3',
    ]);
    expect(screen.queryByTestId('breadcrumbs-collapsed-item-3')).toBeNull();
    expect(screen.getByText('N4').closest('[aria-current="page"]')).not.toBeNull();
  });
});
