/** The neutral `density` and "no tab selected", which hosts used to reach through MUI selectors and a cast. */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Tabs } from './Tabs';
import type { TabsProps } from './Tabs.types';

afterEach(cleanup);

const bare = [
  { id: 'a', label: 'Bebidas', content: null },
  { id: 'b', label: 'Pratos', content: null },
];

const renderTabs = (props: Partial<TabsProps> = {}): void => {
  render(<Tabs closeTabLabel="Fechar" value="a" onChange={vi.fn()} items={bare} dataTestId="t" {...props} />);
};

const VARIANTS = ['default', 'pills', 'underline', 'enclosed'] as const;

describe('Tabs density', () => {
  // jsdom applies rules in insertion order and ignores specificity: MUI's own
  // `Tab` rules have to be on the page before the strip's, as they are not on a first render. Each variant's tab has its own.
  beforeAll(() => {
    for (const variant of VARIANTS) {
      renderTabs({ variant });
      cleanup();
    }
  });

  it.each(VARIANTS)('compact: a %s tab is 30px with 2px above and below', (variant) => {
    renderTabs({ variant, density: 'compact' });
    const style = getComputedStyle(screen.getByRole('tab', { name: 'Bebidas' }));
    expect(style.minHeight).toBe('1.875rem');
    expect(style.paddingTop).toBe('2px');
    expect(style.paddingBottom).toBe('2px');
  });

  it('compact keeps the variant look', () => {
    renderTabs({ variant: 'pills', density: 'compact' });
    expect(getComputedStyle(screen.getByRole('tab', { name: 'Bebidas' })).borderRadius).toBe('24px');
  });

  it('compact draws no panels box when no tab has content, and names no panel', async () => {
    renderTabs({ density: 'compact' });
    await waitFor(() => expect(screen.queryByRole('tabpanel')).toBeNull());
    expect(screen.getByRole('tab', { name: 'Bebidas' })).not.toHaveAttribute('aria-controls');
  });

  it('compact keeps the panels when a tab has content', () => {
    renderTabs({ density: 'compact', items: [{ id: 'a', label: 'Bebidas', content: 'corpo' }] });
    expect(screen.getByRole('tabpanel')).toHaveTextContent('corpo');
  });

  it('normal draws the panels box even when it is empty', () => {
    renderTabs();
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Bebidas' })).toHaveAttribute('aria-controls', 'tabpanel-a');
  });
});

describe('Tabs with no tab selected', () => {
  it('selects none for value={false}', async () => {
    renderTabs({ value: false });
    for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveAttribute('aria-selected', 'false');
    await waitFor(() => expect(screen.queryByRole('tabpanel')).toBeNull());
  });
});
