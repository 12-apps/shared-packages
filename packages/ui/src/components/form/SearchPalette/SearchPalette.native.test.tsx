/**
 * The native `SearchPalette`: what it draws in each state, and what each prop,
 * key and press does. The react-native elements are recorded because
 * react-native-web drops the props only a device reads.
 */
import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { SearchPalette, type SearchPaletteProps } from './index.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';

const recorded: Array<Record<string, unknown>> = [];
const lastWith = (key: string, value: unknown) => recorded.filter((props) => props[key] === value).at(-1);

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const record = (component: unknown) =>
    React.forwardRef<unknown, Record<string, unknown>>(function Recorded(props, ref) {
      recorded.push(props);
      return React.createElement(component as React.ElementType, { ...props, ref });
    });
  return {
    ...actual,
    Pressable: record(actual.Pressable),
    TextInput: record(actual.TextInput),
    ScrollView: record(actual.ScrollView),
    Text: record(actual.Text),
  };
});

interface Item {
  id: string;
  name: string;
  sub?: string;
}

const items: Item[] = [
  { id: 'a', name: 'Sabão em pó', sub: 'Limpeza' },
  { id: 'b', name: 'Sabonete' },
  { id: 'c', name: 'Detergente' },
];

const firstTwo: Item[] = [
  { id: 'a', name: 'Sabão em pó' },
  { id: 'b', name: 'Sabonete' },
];

const light = createUiTheme({ mode: 'light' });
const dark = createUiTheme({ mode: 'dark' });

type Props = SearchPaletteProps<Item>;

const element = (props: Partial<Props>, theme = light) => (
  <UiProvider theme={theme}>
    <SearchPalette<Item>
      value="Sab"
      onChange={vi.fn()}
      items={items}
      getKey={(item) => item.id}
      getPrimary={(item) => item.name}
      getSecondary={(item) => item.sub}
      onSelect={vi.fn()}
      submitAllLabel={(query) => `Tudo para "${query}"`}
      noResultsLabel="Nada encontrado"
      placeholder="Buscar páginas"
      inputAriaLabel="Buscar"
      {...props}
    />
  </UiProvider>
);
const show = (props: Partial<Props> = {}, theme = light) => render(element(props, theme));

const field = (): HTMLInputElement => screen.getByRole('combobox');
const row = (index: number): HTMLElement => screen.getByTestId(`search-palette-result-${index}`);
const footer = (): HTMLElement => screen.getByTestId('search-palette-submit-all');
const press = (key: string): boolean => fireEvent.keyDown(field(), { key });
/** Which rows say they are active. */
const activeRows = (): number[] =>
  screen.getAllByRole('option').flatMap((option, i) => (option.getAttribute('aria-selected') === 'true' ? [i] : []));

/** A colour as the DOM spells it, so a token compares with a computed style. */
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

beforeEach(() => {
  recorded.length = 0;
});

describe('SearchPalette on React Native: the field', () => {
  it('is a combobox with its name, its placeholder, its value and the focus', async () => {
    show();
    expect(field()).toHaveAttribute('aria-label', 'Buscar');
    expect(field()).toHaveAttribute('aria-autocomplete', 'list');
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(field()).toHaveAttribute('placeholder', 'Buscar páginas');
    expect(field()).toHaveValue('Sab');
    await waitFor(() => expect(field()).toHaveFocus());
  });

  it('is collapsed with no query, and leaves the focus alone when told to', () => {
    show({ value: '  ', autoFocus: false });
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(lastWith('role', 'combobox')).toMatchObject({ autoFocus: false });
  });

  it('reports what is typed', () => {
    const onChange = vi.fn();
    show({ onChange });
    fireEvent.change(field(), { target: { value: 'Sabo' } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Sabo');
  });

  it('asks a device for a search key that keeps the keyboard up', () => {
    show();
    expect(lastWith('role', 'combobox')).toMatchObject({
      returnKeyType: 'search',
      blurOnSubmit: false,
    });
  });

  it('ends a long placeholder in an ellipsis, for the eye alone, until something is typed', async () => {
    const { rerender } = show({ value: '' });
    const drawn = () => screen.queryByText('Buscar páginas');
    expect(lastWith('children', 'Buscar páginas')).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'tail' });
    expect(getComputedStyle(drawn() as Element).color).toBe(css(light.palette.text.secondary));
    expect(drawn()?.closest('[aria-hidden="true"]')).toHaveStyle({ pointerEvents: 'none' });
    expect(lastWith('role', 'combobox')).toMatchObject({ placeholderTextColor: 'transparent' });
    rerender(element({ value: 'S' }));
    await waitFor(() => expect(drawn()).toBeNull());
  });

  it('is named by its placeholder when it is given no name', () => {
    show({ inputAriaLabel: undefined });
    expect(field()).toHaveAttribute('aria-label', 'Buscar páginas');
  });

  it('fills the row, so the whole height takes the tap', () => {
    show();
    expect(getComputedStyle(field()).height).toBe('56px');
  });

  it('draws no browser focus ring of its own, which a width of 0 alone does not turn off', () => {
    show();
    expect(StyleSheet.flatten(lastWith('role', 'combobox')?.style as StyleProp<ViewStyle>)).toMatchObject({
      outlineStyle: 'solid',
      outlineWidth: 0,
    });
  });

  it('shows a named spinner only while loading', () => {
    const { rerender } = show();
    expect(screen.queryAllByLabelText(EN_US_UI_LABELS.common.loading)).toHaveLength(0);
    rerender(element({ isLoading: true }));
    expect(screen.getByLabelText(EN_US_UI_LABELS.common.loading)).toBeInTheDocument();
  });
});

describe('SearchPalette on React Native: the ghost text', () => {
  const ghost = () => screen.queryAllByText('ão em pó', { selector: '[aria-hidden="true"] *' });

  it('completes the query to the top result, out of the way of touch and screen readers', () => {
    show();
    const [completion] = ghost() as [HTMLElement];
    const overlay = completion.closest('[aria-hidden="true"]');
    expect(overlay).not.toBeNull();
    expect(getComputedStyle(overlay as Element).pointerEvents).toBe('none');
    expect(getComputedStyle(completion).color).toBe(css(light.palette.text.secondary));
    // The copy of the query that pushes it along is not seen twice.
    expect(getComputedStyle(within(completion).getByText('Sab')).color).toBe('rgba(0, 0, 0, 0)');
  });

  it.each([
    ['turned off', { showGhostText: false }],
    ['the top result does not start with the query', { value: 'onete' }],
    ['there are no results', { items: [] }],
  ])('is absent when %s', (_when, props) => {
    show(props);
    expect(ghost()).toHaveLength(0);
  });

  it('is cut without a mark, so nothing is drawn over a query wider than the field', () => {
    show();
    const [completion] = ghost() as [HTMLElement];
    expect(getComputedStyle(completion).textOverflow).toBe('clip');
    // What a device reads instead.
    expect(lastWith('ellipsizeMode', 'clip')).toMatchObject({ numberOfLines: 1 });
  });

  it('is not accepted by Tab or ArrowRight', () => {
    const onChange = vi.fn();
    show({ onChange });
    press('Tab');
    press('ArrowRight');
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('SearchPalette on React Native: the keys', () => {
  it('selects the active row once on the submit key', async () => {
    const onSelect = vi.fn();
    show({ onSelect });
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[0]);
    await waitFor(() => expect(field()).toHaveFocus());
  });

  it('commits from the submit key a device reports, not from its key press', () => {
    const onSelect = vi.fn();
    show({ onSelect });
    const input = lastWith('role', 'combobox') as {
      onSubmitEditing: () => void;
      onKeyPress: (event: object) => void;
    };
    input.onKeyPress({ nativeEvent: { key: 'Enter' }, preventDefault: vi.fn() });
    expect(onSelect).not.toHaveBeenCalled();
    input.onSubmitEditing();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[0]);
  });

  it('submits all with the typed query on the submit key when there are no results', () => {
    const onSelect = vi.fn();
    const onSubmitAll = vi.fn();
    show({ onSelect, onSubmitAll, value: ' zzz ', items: [] });
    const { onSubmitEditing } = lastWith('role', 'combobox') as { onSubmitEditing: () => void };
    onSubmitEditing();
    expect(onSubmitAll).toHaveBeenCalledExactlyOnceWith('zzz');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('moves with the arrows, stopping at either end', () => {
    const onSelect = vi.fn();
    const onSubmitAll = vi.fn();
    show({ onSelect, onSubmitAll });
    press('ArrowUp');
    expect(activeRows()).toEqual([0]);
    press('ArrowDown');
    expect(activeRows()).toEqual([1]);
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[1]);
    for (let i = 0; i < 5; i += 1) press('ArrowDown');
    expect(activeRows()).toEqual([]);
    press('Enter');
    expect(onSubmitAll).toHaveBeenCalledExactlyOnceWith('Sab');
    press('ArrowUp');
    expect(activeRows()).toEqual([2]);
  });

  it('takes the arrows from the caret and leaves the other keys to the field', () => {
    show();
    expect(press('ArrowDown')).toBe(false);
    expect(press('a')).toBe(true);
  });

  it('closes on Escape, and has nothing to do without a handler', () => {
    const onClose = vi.fn();
    const { rerender } = show({ onClose });
    press('Escape');
    expect(onClose).toHaveBeenCalledOnce();
    rerender(element({}));
    press('Escape');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('submits nothing without a query or without a row', () => {
    const onSelect = vi.fn();
    const onSubmitAll = vi.fn();
    const { rerender } = show({ onSelect, onSubmitAll, value: ' ' });
    press('Enter');
    rerender(element({ onSelect, items: [] }));
    press('Enter');
    expect(onSelect).not.toHaveBeenCalled();
    expect(onSubmitAll).not.toHaveBeenCalled();
  });

  it('keeps the active row in range when the results shrink', () => {
    const { rerender } = show();
    press('ArrowDown');
    press('ArrowDown');
    rerender(element({ items: firstTwo }));
    expect(activeRows()).toEqual([1]);
  });

  it('runs the row shown active on an Enter that comes as soon as the results shrink', () => {
    const onSelect = vi.fn();
    /** Presses Enter as soon as its results are in the page, before any effect of them has run. */
    const EnterAtOnce = ({ on }: { on: boolean }): null => {
      React.useLayoutEffect(() => {
        if (on) press('Enter');
      }, [on]);
      return null;
    };
    const page = (list: Item[]) => (
      <>
        {element({ items: list, onSelect })}
        <EnterAtOnce on={list.length < items.length} />
      </>
    );
    const { rerender } = render(page(items));
    press('ArrowDown');
    press('ArrowDown');
    rerender(page(firstTwo));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(firstTwo[1]);
    expect(activeRows()).toEqual([1]);
  });
});

describe('SearchPalette on React Native: the results', () => {
  it('lists each item with its bold match, its second line and its trailing text', () => {
    show({ value: ' sab ', getTrailing: (item) => (item.id === 'a' ? 7 : undefined) });
    const list = screen.getByRole('listbox');
    expect(list).toBe(screen.getByTestId('search-palette-results'));
    expect(within(list).getAllByRole('option')).toHaveLength(3);
    expect(row(0)).toHaveTextContent('Sabão em póLimpeza7');
    expect(row(1)).toHaveTextContent(/^Sabonete$/);
    expect(getComputedStyle(within(row(1)).getByText('Sab')).fontWeight).toBe('700');
    expect(within(row(2)).getByText('Detergente')).toBeInTheDocument();
    expect(getComputedStyle(within(row(0)).getByText('Limpeza')).color).toBe(css(light.palette.text.secondary));
    expect(within(row(0)).getByText('7').style.fontSize).toBe('12px');
  });

  it('shows five rows, or as many as asked', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: String(i), name: `Item ${i}` }));
    const { rerender } = show({ items: many });
    expect(screen.getAllByRole('option')).toHaveLength(5);
    rerender(element({ items: many, maxItems: 2 }));
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });

  it('selects the pressed row and leaves the focus in the field', () => {
    const onSelect = vi.fn();
    show({ onSelect });
    const down = createEvent.mouseDown(row(1));
    fireEvent(row(1), down);
    expect(down.defaultPrevented).toBe(true);
    fireEvent.click(row(1));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(items[1]);
  });

  it('scrolls in what the field and the chips leave, and takes no more than it needs', () => {
    show();
    const { style } = lastWith('keyboardShouldPersistTaps', 'handled') as { style: StyleProp<ViewStyle> };
    expect(StyleSheet.flatten(style)).toMatchObject({ flexShrink: 1, flexGrow: 0 });
  });

  it('keeps the active row in view as the arrows move it, the footer too, moving the list no more than it needs', () => {
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scroll', { configurable: true, value: scroll });
    // Three rows of 40 and the footer, in a list 100 high.
    const tops = ['search-palette-result-0', 'search-palette-result-1', 'search-palette-result-2', 'search-palette-submit-all'];
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function top(this: HTMLElement) {
      return Math.max(0, tops.indexOf(this.dataset['testid'] ?? '') * 40);
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(100);
    try {
      show({ onSubmitAll: vi.fn() });
      press('ArrowDown');
      expect(scroll).not.toHaveBeenCalled();
      press('ArrowDown');
      expect(scroll).toHaveBeenLastCalledWith({ left: 0, top: 20, behavior: 'auto' });
      press('ArrowDown');
      expect(scroll).toHaveBeenLastCalledWith({ left: 0, top: 60, behavior: 'auto' });
      expect(scroll).toHaveBeenCalledTimes(2);
    } finally {
      vi.restoreAllMocks();
      Reflect.deleteProperty(HTMLElement.prototype, 'scroll');
    }
  });

  it('answers the first tap with the keyboard still up', () => {
    show();
    expect(lastWith('keyboardShouldPersistTaps', 'handled')).toBeDefined();
  });

  it.each([
    ['light', light, 0.08],
    ['dark', dark, 0.16],
  ])('washes the active row in %s, and a pressed one', (_mode, theme, wash) => {
    show({}, theme);
    const { style } = lastWith('testID', 'search-palette-result-0') as {
      style: (state: { pressed: boolean }) => StyleProp<ViewStyle>;
    };
    expect(StyleSheet.flatten(style({ pressed: false }))).toMatchObject({
      backgroundColor: alpha(tintOf(theme.palette.primary), wash),
      minHeight: 40,
    });
    expect(StyleSheet.flatten(style({ pressed: true })).backgroundColor).toBe(theme.palette.action.hover);
  });

  it('says there is nothing, but not while it is still loading', () => {
    const { rerender } = show({ items: [] });
    expect(screen.getByTestId('search-palette-no-results')).toHaveTextContent('Nada encontrado');
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    rerender(element({ items: [], isLoading: true }));
    expect(screen.queryAllByTestId('search-palette-no-results')).toHaveLength(0);
  });

  it('shows the host’s content before typing, a bare string included', () => {
    const { rerender } = show({ value: '', emptyQueryContent: 'Populares', onSubmitAll: vi.fn() });
    expect(within(screen.getByTestId('search-palette-empty-query')).getByText('Populares')).toBeInTheDocument();
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(screen.queryAllByTestId('search-palette-submit-all')).toHaveLength(0);
    rerender(element({ value: '' }));
    expect(screen.queryAllByTestId('search-palette-empty-query')).toHaveLength(0);
  });
});

describe('SearchPalette on React Native: the lead', () => {
  it('draws an image, decorative until it is given an alt', () => {
    const { rerender } = show({ getLead: () => ({ kind: 'image', src: 'a.png', alt: 'Caixa' }), maxItems: 1 });
    const image = within(row(0)).getByLabelText('Caixa');
    expect(getComputedStyle(image)).toMatchObject({ width: '32px', height: '32px' });
    rerender(element({ getLead: () => ({ kind: 'image', src: 'a.png' }), maxItems: 1 }));
    expect(within(row(0)).queryAllByLabelText('Caixa')).toHaveLength(0);
  });

  it('draws an avatar that leaves the touch to the row', () => {
    const { rerender } = show({ getLead: () => ({ kind: 'avatar', fallback: 'AB' }), maxItems: 1 });
    const initials = within(row(0)).getByText('AB');
    const hidden = initials.closest('[aria-hidden="true"]');
    expect(hidden).not.toBeNull();
    expect(getComputedStyle(hidden as Element).pointerEvents).toBe('none');
    rerender(element({ getLead: () => ({ kind: 'avatar', src: 'b.png', alt: 'Ana' }), maxItems: 1 }));
    expect(within(row(0)).getAllByLabelText('Ana')[0]?.closest('[aria-hidden="true"]')).toBeNull();
    expect(row(0).querySelector('img')).toHaveAttribute('src', 'b.png');
  });

  it('draws an icon node, a bare string included', () => {
    show({ getLead: () => ({ kind: 'icon', node: '#' }), maxItems: 1 });
    expect(getComputedStyle(within(row(0)).getByText('#')).color).toBe(css(light.palette.text.secondary));
  });
});

describe('SearchPalette on React Native: the footer', () => {
  it('submits the trimmed query, with no key hint', () => {
    const onSubmitAll = vi.fn();
    show({ value: ' Sab ', onSubmitAll });
    expect(screen.getByRole('button')).toBe(footer());
    expect(footer()).toHaveTextContent(/^Tudo para "Sab"$/);
    expect(getComputedStyle(footer()).borderTopWidth).toBe('1px');
    fireEvent.click(footer());
    expect(onSubmitAll).toHaveBeenCalledExactlyOnceWith('Sab');
  });

  it('wears the active wash once the arrows pass the last row', () => {
    show({ onSubmitAll: vi.fn() });
    const paint = () => {
      const { style } = lastWith('testID', 'search-palette-submit-all') as {
        style: (state: { pressed: boolean }) => StyleProp<ViewStyle>;
      };
      return StyleSheet.flatten(style({ pressed: false })).backgroundColor;
    };
    expect(paint()).toBeUndefined();
    for (let i = 0; i < items.length; i += 1) press('ArrowDown');
    expect(paint()).toBe(alpha(tintOf(light.palette.primary), 0.08));
  });

  it('is absent without a handler', () => {
    show();
    expect(screen.queryAllByTestId('search-palette-submit-all')).toHaveLength(0);
  });
});

describe('SearchPalette on React Native: the filters', () => {
  const filters = [
    { id: 'last7', label: 'Últimos 7 dias', icon: <i data-testid="glyph" /> },
    { id: 'mine', label: 'Meus' },
  ];
  const chip = (id: string): HTMLElement => screen.getByTestId(`search-palette-filter-${id}`);

  it('toggles a chip and says which are on', () => {
    const onToggleFilter = vi.fn();
    show({ filters, activeFilterIds: ['last7'], onToggleFilter });
    expect(within(screen.getByTestId('search-palette-filters')).getAllByRole('button')).toHaveLength(2);
    expect(chip('last7')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('mine')).toHaveAttribute('aria-pressed', 'false');
    expect(getComputedStyle(chip('last7')).backgroundColor).toBe(css(light.palette.primary.main));
    expect(getComputedStyle(chip('mine')).backgroundColor).not.toBe(css(light.palette.primary.main));
    expect(within(chip('last7')).getByTestId('glyph')).toBeInTheDocument();
    fireEvent.click(chip('mine'));
    expect(onToggleFilter).toHaveBeenCalledExactlyOnceWith('mine');
  });

  it('gives a device its state and a finger its room', () => {
    show({ filters, activeFilterIds: ['last7'] });
    expect(lastWith('testID', 'search-palette-filter-last7')).toMatchObject({ 'aria-selected': true, hitSlop: 8 });
    expect(lastWith('testID', 'search-palette-filter-mine')).toMatchObject({ 'aria-selected': false, hitSlop: 8 });
    expect(getComputedStyle(chip('mine')).borderTopLeftRadius).toBe('8px');
  });

  it('draws no row without filters', () => {
    show();
    expect(screen.queryAllByTestId('search-palette-filters')).toHaveLength(0);
  });
});

describe('SearchPalette on React Native: the card', () => {
  it.each([
    ['light', light],
    ['dark', dark],
  ])('is a raised paper of the %s theme, and takes a style', (_mode, theme) => {
    show({ style: { marginTop: 9 } }, theme);
    const card = getComputedStyle(screen.getByTestId('search-palette'));
    expect(card.backgroundColor).toBe(css(theme.palette.background.paper));
    expect(card.maxWidth).toBe('640px');
    expect(card.maxHeight).toBe('100%');
    expect(card.marginTop).toBe('9px');
    expect(card.boxShadow.replace(/\s/g, '')).toBe(ELEVATION_SHADOWS[8].replace(/\s/g, ''));
  });

  it('answers to each spelling of the test id', () => {
    const { rerender } = show({ dataTestId: 'one' });
    expect(screen.getByTestId('one')).toBeInTheDocument();
    rerender(element({ testID: 'two' }));
    expect(screen.getByTestId('two')).toBeInTheDocument();
    rerender(element({ 'data-testid': 'three' }));
    expect(screen.getByTestId('three')).toBeInTheDocument();
  });

  it('leaves the web-only props out of its types', () => {
    expectTypeOf<Props>().not.toHaveProperty('submitKeyLabel');
    expectTypeOf<Props>().not.toHaveProperty('className');
  });
});
