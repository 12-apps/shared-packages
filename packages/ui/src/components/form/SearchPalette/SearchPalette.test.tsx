/**
 * The web `SearchPalette`: what each key does in the field, and what the
 * pointer does on a row.
 */
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { SearchPalette, type SearchPaletteProps } from './index';

interface Item {
  id: string;
  name: string;
}

const items: Item[] = [
  { id: 'a', name: 'Sabão em pó' },
  { id: 'b', name: 'Sabonete' },
  { id: 'c', name: 'Detergente' },
];

const show = (props: Partial<SearchPaletteProps<Item>> = {}) => {
  const calls = { onChange: vi.fn(), onSelect: vi.fn(), onSubmitAll: vi.fn(), onClose: vi.fn() };
  render(
    <SearchPalette<Item>
      value="Sab"
      items={items}
      getKey={(item) => item.id}
      getPrimary={(item) => item.name}
      submitAllLabel={(query) => `Tudo para "${query}"`}
      submitKeyLabel="Enter"
      noResultsLabel="Nada encontrado"
      placeholder="Buscar páginas"
      {...calls}
      {...props}
    />,
  );
  return calls;
};

const row = (index: number): HTMLElement => screen.getByTestId(`search-palette-result-${index}`);
const footer = (): HTMLElement => screen.getByTestId('search-palette-submit-all');
/** Presses `key` in the field; false when the palette took it from the browser. */
const press = (key: string): boolean => fireEvent.keyDown(screen.getByRole('combobox'), { key });
/** Which rows say they are active. */
const activeRows = (): number[] =>
  screen.getAllByRole('option').flatMap((option, i) => (option.getAttribute('aria-selected') === 'true' ? [i] : []));

describe('SearchPalette on the web: the keys', () => {
  it('moves with the arrows through the rows and the footer, stopping at either end', () => {
    show();
    expect(press('ArrowUp')).toBe(false);
    expect(activeRows()).toEqual([0]);
    expect(press('ArrowDown')).toBe(false);
    expect(activeRows()).toEqual([1]);
    for (let i = 0; i < 5; i += 1) press('ArrowDown');
    expect(activeRows()).toEqual([]);
    expect(footer()).toHaveClass('Mui-selected');
    press('ArrowUp');
    expect(activeRows()).toEqual([2]);
    expect(footer()).not.toHaveClass('Mui-selected');
  });

  it('selects the active row on Enter', () => {
    const { onSelect, onSubmitAll } = show();
    press('ArrowDown');
    expect(press('Enter')).toBe(false);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[1]);
    expect(onSubmitAll).not.toHaveBeenCalled();
  });

  it('submits the trimmed query on Enter from the footer', () => {
    const { onSelect, onSubmitAll } = show({ value: ' Sab ' });
    for (let i = 0; i < items.length; i += 1) press('ArrowDown');
    press('Enter');
    expect(onSubmitAll).toHaveBeenCalledExactlyOnceWith('Sab');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('submits the typed query on Enter when there are no results', () => {
    const { onSelect, onSubmitAll } = show({ value: ' zzz ', items: [] });
    press('Enter');
    expect(onSubmitAll).toHaveBeenCalledExactlyOnceWith('zzz');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('does nothing on Enter without a query', () => {
    const { onSelect, onSubmitAll } = show({ value: ' ' });
    press('Enter');
    expect(onSelect).not.toHaveBeenCalled();
    expect(onSubmitAll).not.toHaveBeenCalled();
  });

  it.each(['Tab', 'ArrowRight'])('completes the query to the top result on %s', (key) => {
    const { onChange } = show();
    expect(press(key)).toBe(false);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Sabão em pó');
  });

  it.each([
    ['Tab', 'the ghost text is off', { showGhostText: false }],
    ['ArrowRight', 'the ghost text is off', { showGhostText: false }],
    ['Tab', 'the top result does not start with the query', { value: 'onete' }],
  ])('leaves %s to the browser when %s', (key, _when, props) => {
    const { onChange } = show(props);
    expect(press(key)).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes on Escape', () => {
    const { onClose } = show();
    expect(press('Escape')).toBe(false);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('leaves the other keys to the field', () => {
    const { onChange, onSelect, onClose } = show();
    expect(press('a')).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('SearchPalette on the web: Enter as the results shrink', () => {
  /** Presses Enter as soon as its results are in the page, before any effect of them has run. */
  const EnterAtOnce = ({ on }: { on: boolean }): null => {
    React.useLayoutEffect(() => {
      if (on) press('Enter');
    }, [on]);
    return null;
  };

  it.each([
    ['the last row left, with no footer', undefined],
    ['the footer', vi.fn()],
  ])('runs %s', (_what, onSubmitAll) => {
    const onSelect = vi.fn();
    const page = (list: Item[]) => (
      <>
        <SearchPalette<Item>
          value="Sab"
          onChange={vi.fn()}
          items={list}
          getKey={(item) => item.id}
          getPrimary={(item) => item.name}
          onSelect={onSelect}
          onSubmitAll={onSubmitAll}
          submitAllLabel={(query) => `Tudo para "${query}"`}
          submitKeyLabel="Enter"
          noResultsLabel="Nada encontrado"
          placeholder="Buscar páginas"
        />
        <EnterAtOnce on={list.length < items.length} />
      </>
    );
    const { rerender } = render(page(items));
    for (let i = 0; i < items.length; i += 1) press('ArrowDown');
    rerender(page(items.slice(0, 2)));
    if (onSubmitAll) {
      expect(onSubmitAll).toHaveBeenCalledExactlyOnceWith('Sab');
      expect(onSelect).not.toHaveBeenCalled();
      expect(footer()).toHaveClass('Mui-selected');
    } else {
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[1]);
      expect(activeRows()).toEqual([1]);
    }
  });
});

describe('SearchPalette on the web: the pointer', () => {
  it('makes the hovered row or footer the active one', () => {
    show();
    fireEvent.mouseEnter(row(2));
    expect(activeRows()).toEqual([2]);
    fireEvent.mouseEnter(footer());
    expect(activeRows()).toEqual([]);
    expect(footer()).toHaveClass('Mui-selected');
  });

  it('selects the clicked row and submits from the clicked footer', () => {
    const { onSelect, onSubmitAll } = show();
    fireEvent.click(row(1));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[1]);
    fireEvent.click(footer());
    expect(onSubmitAll).toHaveBeenCalledExactlyOnceWith('Sab');
  });

  it('leaves the focus in the field on a press', async () => {
    show();
    const presses = [row(0), footer()].map((target) => ({ target, event: createEvent.mouseDown(target) }));
    // MUI mounts its ripple from a promise, so the act has to be awaited.
    await act(async () => {
      presses.forEach(({ target, event }) => fireEvent(target, event));
    });
    expect(presses.map(({ event }) => event.defaultPrevented)).toEqual([true, true]);
  });
});
