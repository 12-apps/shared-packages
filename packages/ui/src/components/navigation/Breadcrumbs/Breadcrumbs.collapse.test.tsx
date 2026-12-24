import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'storybook/test';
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

describe('collapseItems, behaviour "ellipsis"', () => {
  it.each([
    [1, 0, ['N0']],
    [2, 1, ['N0', 'N1']],
    [5, 3, ['N0', '...', 'N4']],
    [8, 5, ['N0', 'N1', '...', 'N6', 'N7']],
  ])('%i crumbs, at most %i: no crumb twice, and no "..." that stands for none', (count, effectiveMaxItems, line) => {
    const { displayItems } = collapseItems({ items: crumbs(count), effectiveMaxItems, collapseBehavior: 'ellipsis' });
    expect(displayItems.map((item) => item.label)).toEqual(line);
  });
});

/** `maxItems` with no room, or just room, for the current page. */
const TIGHT = [0, 1, 2].flatMap((max) => [3, 5, 12].map((count) => [max, count] as const));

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

  describe('the "..." that opens the menu', () => {
    const trigger = () => screen.getByRole('button', { name: 'Mostrar mais' });
    const items = () => screen.getByTestId('breadcrumbs-collapsed-menu-items');

    it.each(['{Enter}', ' '])('is the Tab stop after the first crumb, and %j opens it', async (key) => {
      const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
      render(<form onSubmit={submit}><Breadcrumbs copy={copy} items={crumbs(5)} maxItems={3} /></form>);
      expect(trigger()).toBe(screen.getByTestId('breadcrumbs-collapsed-menu'));
      await userEvent.tab();
      await waitFor(() => expect(screen.getByTestId('breadcrumbs-link-0')).toHaveFocus());
      await userEvent.tab();
      await waitFor(() => expect(trigger()).toHaveFocus());
      expect(items()).toHaveStyle({ display: 'none' });
      await userEvent.keyboard(key);
      expect(items()).toHaveStyle({ display: 'block' });
      expect(submit).not.toHaveBeenCalled();
    });

    it('keeps the look of a crumb, with nothing of a button in it', () => {
      render(<Breadcrumbs copy={copy} items={crumbs(5)} maxItems={3} />);
      const look = getComputedStyle(trigger());
      const crumb = getComputedStyle(screen.getByTestId('breadcrumbs-link-0'));
      for (const key of ['display', 'padding', 'borderRadius', 'fontSize', 'color', 'overflow'] as const) expect(look[key]).toBe(crumb[key]);
      expect(look.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(look.borderWidth).toMatch(/^0(px)?$/);
    });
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
      // MUI's own is a button with no test id; the package's menu has one.
      expect(screen.queryAllByRole('button').map((button) => button.dataset.testid)).toEqual(
        collapseBehavior === 'menu' ? ['breadcrumbs-collapsed-menu'] : [],
      );
      expect(screen.getAllByRole('listitem').filter((place) => !place.hasAttribute('aria-hidden'))).toHaveLength(displayItems.length);
      expect(places().at(-1)).toBe(`N${count - 1}`);
    });

    const onPhone = () => {
      const media = { matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
      vi.stubGlobal('matchMedia', () => media);
    };
    const drawn = () => screen.getAllByRole('listitem').filter((place) => !place.hasAttribute('aria-hidden')).map((place) => place.textContent);

    it.each(TIGHT)('ellipsis, maxItems %i, %i crumbs: the first, "..." and the current page', (maxItems, count) => {
      render(<Breadcrumbs {...{ copy, maxItems }} items={crumbs(count)} collapseBehavior="ellipsis" />);
      expect(drawn()).toEqual(['N0', '...', `N${count - 1}`]);
      expect(screen.queryAllByRole('button')).toEqual([]);
    });

    it.each(TIGHT)('ellipsis on a phone, mobileMaxItems %i, %i crumbs: the same three', (mobileMaxItems, count) => {
      onPhone();
      render(<Breadcrumbs {...{ copy, mobileMaxItems }} items={crumbs(count)} collapseBehavior="ellipsis" />);
      expect(drawn()).toEqual(['N0', '...', `N${count - 1}`]);
    });

    it('on a phone, by mobileMaxItems', () => {
      onPhone();
      render(<Breadcrumbs copy={copy} items={crumbs(12)} maxItems={3} mobileMaxItems={9} />);
      expect(screen.queryAllByRole('button')).toEqual([screen.getByTestId('breadcrumbs-collapsed-menu')]);
      expect(places().filter((label) => /^N\d+$/.test(label ?? ''))).toEqual(['N0', 'N5', 'N6', 'N7', 'N8', 'N9', 'N10', 'N11']);
    });
  });
});
