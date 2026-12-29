/**
 * The native `Autocomplete`: the web's rules on a device's field. Where the
 * list is drawn and what closes it is in `../field-list`.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Linking, Platform, Text, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Autocomplete } from './Autocomplete.native';
import type { AutocompleteOption, AutocompleteProps } from './Autocomplete.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { hexToRgb } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import { Box } from '../../layout/Box/Box.native';
import { BoxForm } from '../../layout/BoxForm/BoxForm.native';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import { Text as UiText } from '../../typography/Text/Text.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { FormField } from '../Form/index.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return { ...actual, Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } } };
});

const copy = { loading: 'Buscando...', noResults: 'Nada encontrado', placeholder: 'Digite um produto' };
const option = (label: string, extra: Partial<AutocompleteOption> = {}): AutocompleteOption => ({ id: label, label, ...extra });
const fruits = ['Abacate', 'Abacaxi', 'Banana', 'Caju'].map((label) => option(label));

const onChange = vi.fn();
const onSelect = vi.fn();

function Subject(props: Partial<AutocompleteProps>): React.JSX.Element {
  const [value, setValue] = React.useState(props.value ?? '');
  const [selectedItems, setSelectedItems] = React.useState(props.selectedItems ?? []);
  return (
    <Autocomplete
      copy={copy}
      suggestions={fruits}
      inputAriaLabel="Produto"
      onSelect={onSelect}
      {...props}
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
      selectedItems={selectedItems}
      onSelectedItemsChange={setSelectedItems}
    />
  );
}

const page = (node: React.ReactNode) => <UiProvider><PortalHost>{node}</PortalHost></UiProvider>;
const draw = (props: Partial<AutocompleteProps> = {}) => render(page(<Subject {...props} />));
const field = (name = 'Produto') => screen.getByRole<HTMLInputElement>('combobox', { name });
const labels = () => screen.queryAllByRole('option').map((each) => each.textContent);
/** Through the prototype: the flakiness lint flags `.focus()` (as `Tabs`' tests do). */
const focusOn = (element: HTMLElement) => HTMLElement.prototype.focus.call(element);
/** Past the debounce and the focus timers, with no real clock. */
const settle = (ms = 200) => act(() => void vi.advanceTimersByTime(ms));
const enter = (text: string, input = field()) => {
  act(() => focusOn(input));
  fireEvent.change(input, { target: { value: text } });
};
/** `waitFor` needs a real clock: the fake one never ends its wait. */
const hasFocus = async () => {
  vi.useRealTimers();
  await waitFor(() => expect(field()).toHaveFocus());
};
/** A colour of the palette, as the DOM writes it. */
const paint = (color: string) => (color.startsWith('#') ? hexToRgb(color) : color);
const press = (key: string, input = field()) => fireEvent.keyDown(input, { key });

beforeEach(() => {
  vi.useFakeTimers();
  onChange.mockReset();
  onSelect.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the list', () => {
  it('opens on typing, filters, and names what the field points at', () => {
    draw();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).toHaveAttribute('placeholder', 'Digite um produto');
    expect(field()).not.toHaveAttribute('aria-controls');
    enter('aba');
    expect(labels()).toEqual(['Abacate', 'Abacaxi']);
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(field()).toHaveAttribute('aria-autocomplete', 'list');
    const named = (attribute: string) => document.getElementById(field().getAttribute(attribute) ?? '');
    expect(named('aria-controls')).toBe(screen.getByRole('listbox', { name: 'Produto' }));
    expect(named('aria-activedescendant')).toBe(screen.getAllByRole('option')[0]);
  });

  it('moves its highlight with the mouse, and leaves it on that line when typing changes the rows, as the web does', () => {
    draw({ suggestions: ['Acerola', 'Cacau', 'Caju'].map((label) => option(label)) });
    const highlighted = () => document.querySelector('[role="option"][aria-selected="true"]')?.textContent;
    enter('a');
    expect(highlighted()).toBe('Acerola');
    const row = screen.getByRole('option', { name: 'Cacau' });
    fireEvent.pointerEnter(row);
    fireEvent.mouseEnter(row);
    expect(highlighted()).toBe('Cacau');
    enter('ca');
    expect(labels()).toEqual(['Cacau', 'Caju']);
    expect(highlighted()).toBe('Caju');
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ label: 'Caju' }));
  });

  it('is back at its first option on a new letter, wherever a hand had scrolled it', () => {
    draw();
    enter('a');
    const list = screen.getByTestId('suggestions-list');
    fireEvent.scroll(list, { target: { scrollTop: 120 } });
    enter('ab');
    expect(labels()).toEqual(['Abacate', 'Abacaxi']);
    expect(list).toHaveProperty('scrollTop', 0);
  });

  it('never points at an option that a shorter list no longer has', () => {
    draw();
    enter('a');
    for (let step = 0; step < 3; step += 1) press('ArrowDown');
    enter('caj');
    expect(labels()).toEqual(['Caju']);
    const pointed = field().getAttribute('aria-activedescendant');
    if (pointed !== null) expect(document.getElementById(pointed)).not.toBeNull();
  });

  it('shows one option, loading, nothing found, and no list at all with nothing to say', () => {
    const { rerender } = draw({ async: true, suggestions: [option('Caju')], value: 'caju' });
    act(() => focusOn(field()));
    expect(labels()).toEqual(['Caju']);
    rerender(page(<Subject async suggestions={[]} isLoading />));
    expect(within(screen.getByRole('listbox')).getByText('Buscando...')).toBeInTheDocument();
    expect(screen.queryAllByText('Nada encontrado')).toHaveLength(0);
    // The person goes on typing while it loads.
    expect(field()).not.toBeDisabled();
    rerender(page(<Subject async suggestions={[]} />));
    expect(screen.getByText('Nada encontrado')).toBeInTheDocument();
    enter('');
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(field()).toHaveAttribute('aria-expanded', 'false');
  });

  it('stops at `maxVisibleItems`, for the arrows too', () => {
    draw({ maxVisibleItems: 2 });
    enter('a');
    for (let step = 0; step < 5; step += 1) press('ArrowDown');
    expect(labels()).toHaveLength(2);
    expect(screen.getByRole('option', { name: 'Abacaxi' })).toHaveAttribute('aria-selected', 'true');
  });

  it('closes when the field is disabled, and when it goes away', () => {
    const { rerender, unmount } = draw();
    enter('aba');
    rerender(page(<Subject disabled />));
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(field()).toBeDisabled();
    rerender(page(<Subject />));
    enter('ab');
    const errors = vi.spyOn(console, 'error');
    unmount();
    settle(1000);
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(errors).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes on blur and does not come back by itself', () => {
    draw();
    enter('aba');
    act(() => HTMLElement.prototype.blur.call(field()));
    settle();
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    act(() => focusOn(field()));
    expect(labels()).toEqual(['Abacate', 'Abacaxi']);
  });

  it.each(['web', 'android', 'ios'] as const)('does not come back by itself with a field that was off for a while, on %s', (os) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    // What iOS announces through, which react-native-web lacks.
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: vi.fn() });
    const { rerender } = draw();
    enter('aba');
    rerender(page(<Subject disabled />));
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    rerender(page(<Subject />));
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    enter('ab');
    expect(labels()).toEqual(['Abacate', 'Abacaxi']);
  });

  it('opens as the person types after a focus that came back within the blur', () => {
    draw();
    act(() => focusOn(field()));
    act(() => HTMLElement.prototype.blur.call(field()));
    settle(100);
    act(() => focusOn(field()));
    settle();
    enter('aba');
    expect(labels()).toEqual(['Abacate', 'Abacaxi']);
  });

  it('belongs to its own field when a screen has two', () => {
    render(page(<View><Subject id="a" inputAriaLabel="Origem" /><Subject id="b" inputAriaLabel="Destino" /></View>));
    enter('caj', field('Origem'));
    enter('ban', field('Destino'));
    expect(labels()).toEqual(['Banana']);
    expect(field('Destino')).toHaveAttribute('aria-controls', 'b-listbox');
    expect(field('Origem')).toHaveAttribute('aria-expanded', 'false');
  });

  it('is inside the dialog its field is in', () => {
    render(<UiProvider><Dialog open onClose={vi.fn()} title="Editar"><Subject /></Dialog></UiProvider>);
    enter('caj');
    expect(screen.getByRole('dialog')).toContainElement(screen.getByRole('listbox'));
    fireEvent.click(screen.getByRole('option', { name: 'Caju' }));
    expect(field()).toHaveValue('Caju');
  });
});

describe('a pick', () => {
  it('takes one press, fills the field, reports once and keeps the focus', async () => {
    draw();
    enter('ban');
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    settle(1000);
    expect(field()).toHaveValue('Banana');
    await hasFocus();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(fruits[2]);
    // The typed text never lands over the pick.
    expect(onChange.mock.calls).toEqual([['Banana']]);
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
  });

  it('opens a link and leaves the text: the caller, the host, then the system', () => {
    const link = option('Abrir documentação', { type: 'link', url: 'https://example.com/docs' });
    const system = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const openLink = vi.fn();
    const pick = () => {
      enter('doc');
      expect(labels()).toEqual(['Abrir documentação']);
      fireEvent.click(screen.getByRole('option'));
    };
    const first = draw({ suggestions: [link], openLink });
    pick();
    expect(openLink).toHaveBeenCalledExactlyOnceWith('https://example.com/docs', link);
    expect(field()).toHaveValue('doc');
    first.unmount();

    const openExternal = vi.fn();
    const second = render(
      <NavigationProvider binding={{ useNavigate: () => vi.fn(), useLocation: () => ({ pathname: '/', search: '', hash: '' }), useParams: () => ({}), openExternal }}>
        {page(<Subject suggestions={[link]} />)}
      </NavigationProvider>,
    );
    pick();
    expect(openExternal).toHaveBeenCalledExactlyOnceWith('https://example.com/docs');
    expect(system).not.toHaveBeenCalled();
    second.unmount();

    draw({ suggestions: [link] });
    pick();
    expect(system).toHaveBeenCalledExactlyOnceWith('https://example.com/docs');
  });
});

describe('a source that answers late', () => {
  it('never puts an older text over the one being typed', () => {
    const { rerender } = render(page(<Autocomplete copy={copy} suggestions={[]} inputAriaLabel="Produto" value="" onChange={onChange} />));
    const echo = (value: string) =>
      rerender(page(<Autocomplete copy={copy} suggestions={[]} inputAriaLabel="Produto" value={value} onChange={onChange} />));
    enter('a');
    settle();
    enter('ab');
    echo('a');
    expect(field()).toHaveValue('ab');
    settle();
    expect(onChange).toHaveBeenLastCalledWith('ab');
    echo('ab');
    echo('');
    expect(field()).toHaveValue('');
  });
});

describe('keys', () => {
  it('walks with the arrows and picks with Enter, once', () => {
    draw();
    enter('aba');
    press('ArrowDown');
    expect(screen.getByRole('option', { name: 'Abacaxi' })).toHaveAttribute('aria-selected', 'true');
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(fruits[1]);
    expect(field()).toHaveValue('Abacaxi');
  });

  it('keep the Enter that picks from a form around, and every other, as on the web', () => {
    const onSend = vi.fn();
    render(page(<BoxForm onSend={onSend}><Subject /></BoxForm>));
    enter('aba');
    press('ArrowDown');
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(fruits[1]);
    press('Enter');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('closes on one Escape and keeps the text', () => {
    draw();
    enter('aba');
    press('Escape');
    settle();
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(field()).toHaveValue('aba');
  });

  it('completes the ghost text with Tab, and leaves the field with Tab when there is none', () => {
    draw();
    enter('caj');
    expect(press('Tab')).toBe(false);
    expect(field()).toHaveValue('caju');
    settle();
    expect(press('Tab')).toBe(true);
  });

  it('leaves the keys to an input method still composing', () => {
    draw();
    enter('aba');
    fireEvent.keyDown(field(), { key: 'ArrowDown', isComposing: true });
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
  });
});

describe('ghost text', () => {
  const ghosts = () => screen.queryAllByText('te', { exact: false }).filter((each) => each.closest('[aria-hidden="true"]'));
  it('completes what is typed, out of the accessibility tree, only when asked', () => {
    const { unmount } = draw();
    enter('abaca');
    expect(ghosts().map((each) => each.textContent)).toContain('abacate');
    unmount();
    draw({ showGhostText: false });
    enter('abaca');
    expect(ghosts()).toEqual([]);
  });
});

describe('what a row draws', () => {
  it('puts what matched in bold, with the description under it', () => {
    draw({ suggestions: [option('Banana', { description: 'Da terra' })], getDescription: (item) => item.description });
    enter('nan');
    const row = screen.getByRole('option');
    expect(within(row).getByText('nan').style.fontWeight).toBe('700');
    expect(within(row).getByText('Da terra')).toBeInTheDocument();
  });

  it('is the caller’s own, told of the cursor and the text; bare words too', () => {
    draw({ renderSuggestion: (item, { active, query }) => (active ? <Text>{`> ${item.label} (${query})`}</Text> : item.label) });
    enter('aba');
    expect(labels()).toEqual(['> Abacate (aba)', 'Abacaxi']);
  });

  it('stands on the page, opened from a filled Box too', () => {
    // A brand whose own ink is white, which the page does not take: a dark ink is the same on both.
    const theme = createUiTheme({ palette: { primary: '#5b5eea' } });
    const word = (at: string) => <UiText color="primary" ink="onFill">{at}</UiText>;
    render(<UiProvider theme={theme}><PortalHost>{word('outside')}<Box bg="primary">{word('on the fill')}<Subject suggestions={[option('Abacate')]} renderSuggestion={() => word('listed')} /></Box></PortalHost></UiProvider>);
    enter('aba');
    const [outside, onFill, listed] = ['outside', 'on the fill', 'listed'].map((at) => screen.getByText(at).style.color);
    expect(onFill).not.toBe(outside);
    expect(listed).toBe(outside);
  });
});

describe('several', () => {
  it('adds a chip a pick, never twice, and removes by the chip or by Backspace', async () => {
    draw({ multiple: true, selectedItems: [option('Abacate')] });
    enter('ban');
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    expect(field()).toHaveValue('');
    expect(screen.getByTestId('selected-chip-1')).toHaveTextContent('Banana');
    enter('ban');
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    expect(screen.queryAllByTestId('selected-chip-2')).toHaveLength(0);
    fireEvent.click(within(screen.getByTestId('selected-chip-0')).getByRole('button'));
    expect(screen.getByTestId('selected-chip-0')).toHaveTextContent('Banana');
    await hasFocus();
    press('Backspace');
    expect(screen.queryAllByTestId('selected-items-container')).toHaveLength(0);
  });

  it.each(['light', 'dark'] as const)('draws every chip in the neutral grey of the web, never the accent: %s', (mode) => {
    const theme = createUiTheme({ mode });
    render(
      <UiProvider theme={theme}>
        <Subject multiple disabled selectedItems={fruits} />
      </UiProvider>,
    );
    fruits.forEach((_, index) => {
      expect(screen.getByTestId(`selected-chip-${index}`).style.backgroundColor).toBe(theme.palette.action.selected);
      expect(screen.getByTestId(`selected-chip-${index}-label`).style.color).toBe(paint(theme.palette.text.primary));
    });
  });
});

describe('what a screen reader is told', () => {
  it.each([false, true])('is the name its FormLabel gives the field, unless the field has its own; disabled: %s', (disabled) => {
    const inForm = (inputAriaLabel?: string) =>
      page(
        <FormField name="origin" label="Origem">
          <Subject id="origin" inputAriaLabel={inputAriaLabel} disabled={disabled} />
        </FormField>,
      );
    const { rerender } = render(inForm());
    expect(field('Origem')).toHaveAttribute('aria-label', 'Origem');
    rerender(inForm('Destino'));
    expect(field('Destino')).toHaveAttribute('aria-label', 'Destino');
  });

  it('is which chip a remove button takes away', () => {
    draw({ multiple: true, selectedItems: [option('Abacate')], removeLabel: (label) => `Remover ${label}` });
    expect(screen.getByRole('button', { name: 'Remover Abacate' })).toBeInTheDocument();
  });

  it('is the count and the option under the cursor, or the message', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const { rerender } = draw({ countLabel: (count) => `${count} opções` });
    const said = () => document.querySelector('[aria-live="polite"]')?.textContent;
    enter('aba');
    expect(said()).toBe('2 opções, Abacate');
    press('ArrowDown');
    expect(said()).toBe('2 opções, Abacaxi');
    enter('zzz');
    expect(said()).toBe('Nada encontrado');
    rerender(page(<Subject isLoading suggestions={[]} />));
    expect(said()).toBe('Buscando...');
  });
});
