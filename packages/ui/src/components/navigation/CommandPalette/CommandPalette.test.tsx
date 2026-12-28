/** Which rows the web `CommandPalette` draws, and which of them Enter runs. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CommandPalette, type CommandPaletteProps, type PaletteCommand } from './index';
import { EN_US_COMMAND_PALETTE_COPY } from '../../../en-US.navigation';

const ran = vi.fn();
const command = (id: string, category?: string): PaletteCommand => ({ id, label: id, category, action: () => ran(id) });

/** Two categories taking turns, so the drawn order is not the order of the list. */
const commands = [command('home', 'Go'), command('export', 'Do'), command('orders', 'Go'), command('print', 'Do')];

const show = (props: Partial<CommandPaletteProps> = {}) =>
  render(<CommandPalette open copy={EN_US_COMMAND_PALETTE_COPY} onClose={vi.fn()} commands={commands} {...props} />);

const rows = (): HTMLElement[] => screen.getAllByTestId(/^command-palette-item-/);
const idOf = (row: HTMLElement): string => (row.dataset['testid'] ?? '').replace('command-palette-item-', '');
const search = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
const press = (key: string) => fireEvent.keyDown(window, { key });
const gone = (testId: string) => waitFor(() => expect(screen.queryByTestId(testId)).toBeNull());

const scrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
beforeEach(() => {
  ran.mockClear();
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
});
afterEach(() => {
  if (scrollIntoView) Object.defineProperty(Element.prototype, 'scrollIntoView', scrollIntoView);
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('CommandPalette on the web: the recent commands', () => {
  it('draws a recent command once, under the recent ones and out of its group', () => {
    show({ recentCommands: ['orders'] });
    expect(rows().map(idOf)).toEqual(['orders', 'home', 'export', 'print']);
    expect(within(screen.getByTestId('command-palette-group-go')).queryAllByText('orders')).toHaveLength(0);
    expect(screen.getByRole('separator')).toBeInTheDocument();
    expect(screen.getByText(/^4 commands/)).toBeInTheDocument();
  });

  it('draws one row for an id given twice', () => {
    show({ recentCommands: ['orders', 'orders'] });
    expect(rows().map(idOf)).toEqual(['orders', 'home', 'export', 'print']);
  });

  it('draws no heading over no row: neither for unknown recents nor for a group the recents emptied', async () => {
    const { unmount } = show({ recentCommands: ['gone'] });
    await gone('command-palette-group-recent');
    unmount();
    show({ recentCommands: ['home', 'orders'] });
    expect(screen.getByTestId('command-palette-group-recent')).toBeInTheDocument();
    await gone('command-palette-group-go');
  });

  it('draws the line only between the recents and other rows, whatever unknown ids it was given', () => {
    show({ recentCommands: ['orders', 'gone', 'lost', 'old'] });
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('draws no line under recents that are all there is', async () => {
    show({ recentCommands: ['orders', 'home', 'print', 'export'] });
    expect(rows()).toHaveLength(4);
    await waitFor(() => expect(screen.queryByRole('separator')).toBeNull());
  });
});

describe('CommandPalette on the web: the groups', () => {
  it.each(['constructor', 'toString', '__proto__'])('draws a group named %s like any other', (category) => {
    show({ commands: [...commands, command('odd', category)] });
    expect(rows().map(idOf)).toEqual(['home', 'orders', 'export', 'print', 'odd']);
    expect(within(screen.getByTestId(`command-palette-group-${category.toLowerCase()}`)).getByText('odd')).toBeInTheDocument();
  });
});

describe('CommandPalette on the web: Enter', () => {
  /** The rows that wear the highlight: it moves them aside. */
  const highlighted = (): string[] => rows().filter((row) => getComputedStyle(row).transform.startsWith('translateX')).map(idOf);

  it.each([
    ['no recents', {}, '', ['home', 'orders', 'export', 'print']],
    ['recents', { recentCommands: ['print', 'home'] }, '', ['print', 'home', 'export', 'orders']],
    ['a query', {}, 'o', ['orders', 'home', 'export', 'print']],
  ])('runs the row that is highlighted, whichever it is, with %s', (_with, props, query, drawn) => {
    drawn.forEach((id, index) => {
      const { unmount } = show(props);
      if (query) search(query);
      expect(rows().map(idOf)).toEqual(drawn);
      for (let presses = 0; presses < index; presses += 1) press('ArrowDown');
      expect(highlighted()).toEqual([id]);
      press('Enter');
      expect(ran).toHaveBeenLastCalledWith(id);
      unmount();
    });
    expect(ran).toHaveBeenCalledTimes(drawn.length);
  });
});
