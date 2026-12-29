/**
 * The native `CreatableSelect`: what a finger and a keyboard do to its field and
 * its list. How the list is placed is `field-list`'s own test; creating an
 * option is `CreatableSelect.create.native.test.tsx`.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, BackHandler, Platform, StyleSheet, type PressableProps, type TextInputProps, type TextStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FIELD_BUTTONS } from './CreatableSelect.metrics';
import { CreatableSelect, type CreatableSelectProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';
import { InteractiveTooltip } from '../../data-display/InteractiveTooltip/InteractiveTooltip.native';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { BoxForm } from '../../layout/BoxForm/BoxForm.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { inputPadding } from '../Input/Input.metrics';

/** The props the platform's own views got: jsdom has no keyboard, no hint and no touch area to act on. */
const drawn = vi.hoisted(() => ({ TextInput: {}, ScrollView: {}, Pressable: {}, View: {}, ActivityIndicator: {} }) as Record<string, Record<string, object>>);
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<Record<string, React.ElementType> & { Platform: { OS: string } }>();
  const recorded = Object.keys(drawn).map((name) => [
    name,
    React.forwardRef<unknown, { testID?: string }>(function Recorded(props, ref) {
      drawn[name]![props.testID ?? ''] = props;
      return React.createElement(actual[name]!, { ...props, ref });
    }),
  ]);
  return { ...actual, ...Object.fromEntries(recorded), Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } } };
});

const OPTIONS = [
  { value: 'drinks', label: 'Bebidas' },
  { value: 'coffee', label: 'Cafés', depth: 2 },
  { value: 'sweets', label: 'Doces' },
];

const onChange = vi.fn();
const backs = new Set<() => boolean | null | undefined>();
const back = (): boolean => [...backs].reverse().some((handler) => handler() === true);
beforeEach(() => {
  onChange.mockReset();
  backs.clear();
  vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, handler) => {
    backs.add(handler);
    return { remove: () => void backs.delete(handler) };
  });
});
afterEach(() => vi.restoreAllMocks());

/** What VoiceOver is told; react-native-web has no such call. */
const announced = vi.fn<(text: string, options: object) => void>();
Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: announced });

type HostProps = Partial<CreatableSelectProps>;
/** The caller: it holds the value, and tells `onChange` what it was given. */
function Host({ value: initial = null, ...props }: HostProps): React.JSX.Element {
  const [value, setValue] = React.useState(initial);
  return (
    <UiProvider>
      <PortalHost>
        <CreatableSelect
          options={OPTIONS}
          createOptionLabel={(name) => `Criar "${name}"`}
          noOptionsText="Nada encontrado"
          label="Categoria"
          {...props}
          value={value}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      </PortalHost>
    </UiProvider>
  );
}

const ID = 'creatable-select';
const field = () => screen.getByTestId<HTMLInputElement>(`${ID}-input`);
const isOpen = () => field().getAttribute('aria-expanded') === 'true';
const rows = () => screen.queryAllByRole('option').map((row) => row.textContent);
const active = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '')?.textContent ?? null;
/** Through the prototype: the flakiness lint flags `.focus()` (as `Autocomplete`'s tests do). */
const focus = () => act(() => HTMLElement.prototype.focus.call(field()));
const leave = () => act(() => HTMLElement.prototype.blur.call(field()));
const hasFocus = () => waitFor(() => expect(field()).toHaveFocus());
const press = () => {
  focus();
  fireEvent.click(field());
};
const write = (value: string) => {
  focus();
  fireEvent.change(field(), { target: { value } });
};
const key = (name: string, extra: object = {}) => fireEvent.keyDown(field(), { key: name, ...extra });
const tap = (id: string) => fireEvent.click(screen.getByTestId(`${ID}-${id}`));
const as = (os: 'ios' | 'android') => vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
const input = () => drawn.TextInput![`${ID}-input`] as TextInputProps;

function themeOf(): UiTheme {
  const read: { theme?: UiTheme } = {};
  const Read = () => {
    read.theme = useUiTheme();
    return null;
  };
  render(<UiProvider><Read /></UiProvider>);
  return read.theme as UiTheme;
}

describe('opening and leaving the list', () => {
  it('a press opens every option and never closes them', () => {
    render(<Host />);
    press();
    expect(rows()).toEqual(['Bebidas', 'Cafés', 'Doces']);
    fireEvent.click(field());
    expect(isOpen()).toBe(true);
  });

  it('is back at the first option on a new letter, wherever a hand had scrolled the list', () => {
    render(<Host />);
    write('e');
    const list = screen.getByRole('listbox');
    fireEvent.scroll(list, { target: { scrollTop: 120 } });
    write('es');
    expect(rows()).toEqual(['Cafés', 'Doces']);
    expect(list).toHaveProperty('scrollTop', 0);
  });

  it('on the web the focus alone opens nothing, and on a device it does', () => {
    render(<Host />);
    focus();
    expect(isOpen()).toBe(false);
    leave();
    as('android');
    focus();
    expect(rows()).toHaveLength(3);
  });

  it('a touch on a field that has no focus yet opens nothing: it may be a scroll', () => {
    render(<Host />);
    fireEvent.click(field());
    expect(isOpen()).toBe(false);
  });

  it('the arrow opens and closes, keeps the focus in the field and turns', async () => {
    render(<Host />);
    const arrow = () => screen.getByTestId(`${ID}-arrow`);
    expect(arrow().style.transform).toBe('rotate(0deg)');
    tap('arrow');
    await hasFocus();
    expect(isOpen()).toBe(true);
    expect(arrow().style.transform).toBe('rotate(180deg)');
    expect(fireEvent.mouseDown(arrow())).toBe(false);
    tap('arrow');
    expect(isOpen()).toBe(false);
    expect(arrow()).toHaveAttribute('aria-hidden', 'true');
  });

  it.each(['android', 'ios'] as const)('leaving the field closes the list on %s', (os) => {
    as(os);
    render(<Host />);
    focus();
    expect(isOpen()).toBe(true);
    leave();
    expect(isOpen()).toBe(false);
  });

  it('Back closes the list, then is the screen again', () => {
    as('android');
    render(<Host />);
    focus();
    act(() => expect(back()).toBe(true));
    expect(isOpen()).toBe(false);
    expect(back()).toBe(false);
  });

  it('Escape closes the list and keeps the text', () => {
    render(<Host />);
    write('beb');
    key('Escape');
    expect(isOpen()).toBe(false);
    expect(field().value).toBe('beb');
  });
});

describe('picking', () => {
  it('the first tap picks with the keyboard up, names the option and keeps the focus', async () => {
    render(<Host />);
    write('beb');
    expect(rows()).toEqual(['Bebidas']);
    // What makes a device give the first tap to the row rather than to the keyboard.
    expect(drawn.ScrollView!['']).toMatchObject({ keyboardShouldPersistTaps: 'handled' });
    tap('option-drinks');
    expect(onChange.mock.calls).toEqual([['drinks']]);
    expect(field().value).toBe('Bebidas');
    expect(isOpen()).toBe(false);
    await hasFocus();
  });

  it('shows the pick while its caller has not answered, and the value once the field is left', () => {
    render(
      <UiProvider>
        <CreatableSelect options={OPTIONS} value="sweets" onChange={onChange} createOptionLabel={String} />
      </UiProvider>,
    );
    write('beb');
    tap('option-drinks');
    expect(field().value).toBe('Bebidas');
    leave();
    expect(field().value).toBe('Doces');
  });

  it('says nothing to the caller when the value is picked again', () => {
    render(<Host value="drinks" />);
    press();
    tap('option-drinks');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('offers the whole list over a value, with the value marked, washed and under the cursor', () => {
    const theme = themeOf();
    render(<Host value="coffee" />);
    press();
    expect(rows()).toHaveLength(3);
    expect(active()).toBe('Cafés');
    const wash = () => screen.getByTestId(`${ID}-option-coffee`).style.backgroundColor;
    const painted = (opacity: number): string => {
      const probe = document.createElement('i');
      probe.style.backgroundColor = alpha(theme.palette.primary.main, opacity);
      return probe.style.backgroundColor;
    };
    expect(wash()).toBe(painted(0.12));
    key('ArrowDown');
    expect(wash()).toBe(painted(0.08));
    expect(screen.getAllByRole('option', { selected: true })).toEqual([screen.getByTestId(`${ID}-option-coffee`)]);
    expect(active()).toBe('Doces');
  });

  it('moves the cursor by the keys and picks with Enter, once', () => {
    render(<Host />);
    focus();
    key('Home');
    expect(isOpen()).toBe(false);
    key('ArrowDown');
    expect([isOpen(), active()]).toEqual([true, null]);
    key('Enter');
    expect(onChange).not.toHaveBeenCalled();
    // An arrow the list takes does not move the caret too.
    expect(key('ArrowUp')).toBe(false);
    expect(active()).toBe('Doces');
    key('Home');
    expect(active()).toBe('Bebidas');
    key('ArrowDown', { isComposing: true });
    expect(active()).toBe('Bebidas');
    key('Enter');
    expect(onChange.mock.calls).toEqual([['drinks']]);
  });

  it('keeps the Enter that picks from a form around, and sends it with one that has nothing to pick', () => {
    const onSend = vi.fn();
    render(<BoxForm onSend={onSend}><Host /></BoxForm>);
    focus();
    key('ArrowDown');
    key('ArrowDown');
    expect(active()).toBe('Bebidas');
    key('Enter');
    expect(onChange.mock.calls).toEqual([['drinks']]);
    expect(onSend).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
    key('Enter');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('keeps the cursor on its option when the options change under it', () => {
    const { rerender } = render(<Host />);
    press();
    fireEvent.pointerEnter(screen.getByTestId(`${ID}-option-coffee`));
    fireEvent.mouseEnter(screen.getByTestId(`${ID}-option-coffee`));
    expect(active()).toBe('Cafés');
    rerender(<Host options={[{ value: 'new', label: 'Avisos' }, ...OPTIONS]} />);
    expect(active()).toBe('Cafés');
  });

  it('forgets the cursor when the field is left', () => {
    render(<Host />);
    press();
    key('ArrowDown');
    expect(active()).toBe('Bebidas');
    leave();
    press();
    expect(active()).toBeNull();
    key('Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('forgets the cursor when the list closes and when the text changes', () => {
    render(<Host />);
    press();
    key('ArrowDown');
    key('Escape');
    press();
    expect(active()).toBeNull();
    key('ArrowDown');
    expect(active()).toBe('Bebidas');
    write('beb');
    expect([rows(), active()]).toEqual([['Bebidas'], null]);
  });
});

describe('the text', () => {
  it('goes back to the value when the field is left', () => {
    render(<Host value="drinks" />);
    write('do');
    leave();
    expect(field().value).toBe('Bebidas');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('emptied, clears the value once', () => {
    render(<Host value="drinks" />);
    write('');
    expect(onChange.mock.calls).toEqual([[null]]);
    write('d');
    write('');
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('follows a value that changes outside, over what was being typed', () => {
    const at = (value: string) => (
      <UiProvider><CreatableSelect options={OPTIONS} value={value} onChange={onChange} createOptionLabel={String} /></UiProvider>
    );
    const { rerender } = render(at('drinks'));
    write('ca');
    rerender(at('sweets'));
    expect(field().value).toBe('Doces');
  });

  it('is selected whole by the focus, and left alone by the platform', () => {
    render(<Host value="drinks" />);
    expect(input()).toMatchObject({ selectTextOnFocus: true, autoCorrect: false, autoComplete: 'off' });
  });

  it('is not selected by the focus while empty, so the first letters are not typed over', () => {
    render(<Host />);
    expect(input()).toMatchObject({ selectTextOnFocus: false });
  });

  it('is emptied by its button, there only with a value and the focus', async () => {
    render(<Host value="drinks" clearLabel="Limpar" />);
    const clear = () => screen.queryByRole('button', { name: 'Limpar' });
    expect(clear()).toBeNull();
    focus();
    fireEvent.click(clear() as HTMLElement);
    expect(onChange.mock.calls).toEqual([[null]]);
    expect(field().value).toBe('');
    expect(clear()).toBeNull();
    await hasFocus();
  });

  it('has buttons a finger can hit, side by side and never one over the other', () => {
    render(<Host value="drinks" />);
    focus();
    const reach = (name: string) => (drawn.Pressable![`${ID}-${name}`] as PressableProps).hitSlop;
    expect(reach('clear')).toEqual({ top: 6, bottom: 6, left: 12, right: 0 });
    expect(reach('arrow')).toEqual({ top: 6, bottom: 6, left: 0, right: 12 });
    // Pulled back into the field's own padding, as MUI's are.
    const group = screen.getByTestId(`${ID}-arrow`).parentElement as HTMLElement;
    expect(getComputedStyle(group).marginRight).toBe(`${FIELD_BUTTONS.pullRight}px`);
  });

  it('has buttons the Tab key passes by, named in English when nobody names them', () => {
    render(<Host value="drinks" loading placeholder="Escolha" />);
    focus();
    expect(field()).toHaveAttribute('placeholder', 'Escolha');
    expect(screen.getByTestId(`${ID}-arrow`)).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId(`${ID}-clear`)).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('button', { name: EN_US_UI_LABELS.common.delete })).toBe(screen.getByTestId(`${ID}-clear`));
    expect(screen.getByRole('progressbar', { name: EN_US_UI_LABELS.common.loading })).toBeInTheDocument();
  });
});

describe('what it says', () => {
  it('its label names the field and the list, and focuses the field', async () => {
    render(<Host />);
    fireEvent.click(screen.getByText('Categoria'));
    await hasFocus();
    expect(field()).toHaveAttribute('aria-label', 'Categoria');
    press();
    expect(screen.getByRole('listbox', { name: 'Categoria' })).toHaveAttribute('id', field().getAttribute('aria-controls'));
    expect(field()).toHaveAttribute('role', 'combobox');
    expect(field()).toHaveAttribute('aria-autocomplete', 'list');
  });

  it('its error marks the field and is read with it, before the hint of a tooltip', () => {
    render(<Host error="Escolha uma" accessibilityHint="Onde aparece" />);
    const message = screen.getByTestId(`${ID}-message`);
    expect(message).toHaveTextContent('Escolha uma');
    expect(field()).toHaveAttribute('aria-describedby', message.id);
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Categoria').style.color).toBe(message.style.color);
    expect(input().accessibilityHint).toBe('Escolha uma Onde aparece');
  });

  it('VoiceOver is told how many rows there are, by the number alone when nobody words it', () => {
    as('ios');
    render(<Host />);
    focus();
    expect(announced.mock.lastCall?.[0]).toBe('3');
    write('zzz');
    expect(announced.mock.lastCall?.[0]).toBe('Nada encontrado');
  });

  it('Android is told how many rows there are and the one under the cursor', () => {
    render(<Host countLabel={(count) => `${count} opções`} />);
    as('android');
    focus();
    expect(screen.getByText('3 opções')).toBeInTheDocument();
    key('ArrowDown');
    expect(screen.getByText('3 opções, Bebidas')).toBeInTheDocument();
  });

  it('with no label draws none, and its test id is the caller own', () => {
    render(<Host label={undefined} dataTestId="category" />);
    expect(screen.getByTestId('category-input')).not.toHaveAttribute('aria-label');
    fireEvent.click(screen.getByTestId('category-arrow'));
    expect(screen.getByTestId('category-list')).toBeInTheDocument();
    expect(screen.getByTestId('category-option-drinks')).toHaveTextContent('Bebidas');
  });

  it('disabled, takes no press and shows its value', () => {
    render(<Host value="drinks" disabled />);
    expect(field()).toBeDisabled();
    expect(field().value).toBe('Bebidas');
    tap('arrow');
    expect(isOpen()).toBe(false);
    expect(drawn.Pressable![`${ID}-arrow`]).toMatchObject({ disabled: true });
  });

  it('draws the arrow in the colour of an active control, and of a disabled one when it is off', () => {
    const { action } = themeOf().palette;
    const arrow = () => screen.getByTestId(`${ID}-arrow`).querySelector('path')?.getAttribute('fill');
    const { rerender } = render(<Host />);
    expect(arrow()).toBe(action.active);
    rerender(<Host disabled />);
    expect(arrow()).toBe(action.disabled);
  });

  it('keeps its touch under a tooltip that a press opens', () => {
    render(
      <UiProvider>
        <InteractiveTooltip dataTestId="tip" hoverContent="Dica" pinnedContent="Dica inteira">
          <CreatableSelect options={OPTIONS} value={null} onChange={onChange} createOptionLabel={String} />
        </InteractiveTooltip>
      </UiProvider>,
    );
    press();
    expect(isOpen()).toBe(true);
    // The box round it is a button that opens the tip when what it holds has no touch of its own.
    expect(screen.queryAllByRole('button', { expanded: false })).toEqual([]);
    expect(screen.queryAllByText('Dica inteira')).toEqual([]);
  });

  it.each([
    ['its value', 'sweets', 'Doces'],
    ['its placeholder', null, 'Escolha'],
  ])('disabled under a Tooltip, is read with %s', (_name, value, text) => {
    as('ios');
    render(
      <UiProvider>
        <Tooltip title="Só o gerente muda" data-testid="tip">
          <CreatableSelect options={OPTIONS} value={value} onChange={onChange} createOptionLabel={String} placeholder="Escolha" disabled />
        </Tooltip>
      </UiProvider>,
    );
    const trigger = drawn.View!['tip-trigger'] ?? drawn.Pressable!['tip-trigger'];
    expect(trigger).toMatchObject({ accessibilityValue: { text } });
  });

  it('turned off under the caret, closes, and does not open by itself when it is on again', () => {
    const { rerender } = render(<Host />);
    write('beb');
    rerender(<Host disabled />);
    expect(isOpen()).toBe(false);
    rerender(<Host />);
    expect([isOpen(), field().value]).toEqual([false, '']);
  });

  it('turned off with its list open and on again, opens with no cursor and takes text, by a press or the arrow', async () => {
    const { rerender } = render(<Host value="drinks" />);
    press();
    key('ArrowDown');
    expect(active()).toBe('Cafés');
    rerender(<Host disabled />);
    expect([isOpen(), screen.queryByTestId(`${ID}-clear`)]).toEqual([false, null]);
    rerender(<Host />);
    await hasFocus();
    fireEvent.click(field());
    expect([isOpen(), active()]).toEqual([true, 'Bebidas']);
    fireEvent.change(field(), { target: { value: 'do' } });
    expect([field().value, rows()]).toEqual(['do', ['Doces']]);
    key('Escape');
    tap('arrow');
    expect(isOpen()).toBe(true);
  });
});

describe('with nothing to offer', () => {
  it('says so in the caller words, and draws no list without them', async () => {
    const { rerender } = render(<Host options={[]} />);
    press();
    expect(screen.getByTestId(`${ID}-list`)).toHaveTextContent('Nada encontrado');
    rerender(<Host options={[]} noOptionsText={undefined} />);
    await waitFor(() => expect(screen.queryByTestId(`${ID}-list`)).toBeNull());
    expect(isOpen()).toBe(false);
  });

  it('while loading never says nothing was found, and keeps the field open to type in', () => {
    const { rerender } = render(<Host options={[]} loading />);
    press();
    expect(isOpen()).toBe(false);
    rerender(<Host options={[]} loading loadingLabel="Carregando" />);
    expect(screen.getByTestId(`${ID}-list`)).toHaveTextContent('Carregando');
    expect(within(screen.getByTestId(`${ID}-list`)).getByRole('progressbar')).toBeInTheDocument();
    expect(drawn.ActivityIndicator![`${ID}-loading`]).toMatchObject({ accessibilityLabel: 'Carregando', size: 18 });
    expect(field()).toBeEnabled();
    rerender(<Host loading loadingLabel="Carregando" />);
    expect(screen.getByTestId(`${ID}-list`)).not.toHaveTextContent('Carregando');
    as('ios');
    rerender(<Host loading />);
    expect(drawn.ActivityIndicator![`${ID}-loading`]).toMatchObject({ size: 'small' });
  });
});

it('insets a row by its depth and lets a long label wrap in what is left', () => {
  render(<Host />);
  press();
  expect(screen.getByText('Cafés').style).toMatchObject({ marginLeft: '32px', flexShrink: '1', minWidth: '0px' });
  expect(screen.getByText('Doces').style.marginLeft).toBe('0px');
  const ink = document.createElement('i');
  ink.style.color = themeOf().palette.text.primary;
  expect(screen.getByText('Doces').style.color).toBe(ink.style.color);
});

it('takes a size, and a width: its own and its field\'s, or neither', () => {
  const wide = (box: HTMLElement | null = field()): number =>
    box === null ? 0 : wide(box.parentElement) + (getComputedStyle(box).width === '100%' ? 1 : 0);
  // Its border is one of the pixels.
  const padding = () => Number(StyleSheet.flatten(input().style as TextStyle).paddingTop) + 1;
  const { rerender } = render(<Host />);
  expect([wide(), padding()]).toEqual([2, inputPadding('outlined', 'md').top]);
  rerender(<Host size="lg" fullWidth={false} />);
  expect([wide(), padding()]).toEqual([0, inputPadding('outlined', 'lg').top]);
});
