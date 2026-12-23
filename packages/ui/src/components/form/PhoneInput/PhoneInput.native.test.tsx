import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { countries } from './countries';
import { PhoneInput } from './PhoneInput.native';
import type { PhoneInputProps } from './PhoneInput.types.native';
import { PT_BR_PHONE_INPUT_COPY as copy } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Tooltip } from '../../data-display/Tooltip/Tooltip.native';

/**
 * What a device is handed, by test id. react-native-web drops the hint and the
 * value before the DOM, so the props are what can be checked.
 */
const handed = vi.hoisted(() => new Map<string, Record<string, unknown>>());
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const kept = (name: string, Real: unknown) => {
    const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      handed.set(String(props.testID), props);
      return createElement(Real as React.ComponentType<Record<string, unknown>>, { ...props, ref });
    });
    Kept.displayName = name;
    return Kept;
  };
  return {
    ...native,
    TextInput: kept('TextInput', native.TextInput),
    Pressable: kept('Pressable', native.Pressable),
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const MOBILE = '11987654321';
const MOBILE_WRITTEN = '+55 11 98765 4321';

const show = (props: Partial<PhoneInputProps> = {}) => render(<PhoneInput copy={copy} {...props} />);
const field = () => screen.getByTestId('phone-input-field') as HTMLInputElement;
const selector = () => screen.getByTestId('country-selector');
const dial = () => screen.getByTestId('country-dial-code').textContent;
const write = (value: string) => fireEvent.change(field(), { target: { value } });
const leave = () => fireEvent.blur(field());
const enter = (value: string) => {
  fireEvent.focusIn(field());
  write(value);
  leave();
};
const openList = async (): Promise<HTMLElement> => {
  fireEvent.click(selector());
  await waitFor(() => expect(screen.getByRole('menu')).toBeTruthy());
  return screen.getByRole('menu');
};
const pick = async (code: string): Promise<void> => {
  await openList();
  fireEvent.click(screen.getByTestId(`country-option-${code}`));
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
};
const describedBy = () => document.getElementById(field().getAttribute('aria-describedby') as string) as HTMLElement;

beforeEach(() => handed.clear());
afterEach(() => vi.restoreAllMocks());

describe('PhoneInput (native), the number', () => {
  it('is a phone field named by the pack, at Brazil, empty and with no error', () => {
    show();
    expect(field()).toHaveAttribute('type', 'tel');
    expect(screen.getByLabelText('Telefone')).toBe(field());
    expect(field()).toHaveAttribute('placeholder', 'Seu número');
    expect(field()).toHaveValue('');
    expect(field()).not.toHaveAttribute('aria-invalid', 'true');
    expect(dial()).toBe('+55');
    expect(screen.getByTestId('country-flag').textContent).toBe('🇧🇷');
  });

  it('tells each change with whether it validates and its country, and nothing on mount', () => {
    const onChange = vi.fn();
    show({ onChange, defaultValue: MOBILE });
    expect(onChange).not.toHaveBeenCalled();
    write('119');
    expect(onChange).toHaveBeenLastCalledWith('119', false, 'BR');
    write(MOBILE);
    expect(onChange).toHaveBeenLastCalledWith(MOBILE, true, 'BR');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('writes the number out as the person leaves it, not while it is typed', () => {
    show();
    fireEvent.focusIn(field());
    write(MOBILE);
    expect(field()).toHaveValue(MOBILE);
    leave();
    expect(field()).toHaveValue(MOBILE_WRITTEN);
  });

  it('says a number does not validate only once it is left, and not of an empty one', () => {
    show();
    fireEvent.focusIn(field());
    write('123');
    expect(field()).not.toHaveAttribute('aria-invalid', 'true');
    leave();
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(copy.invalidNumber('Brasil'))).toBeTruthy();
    enter('');
    expect(field()).not.toHaveAttribute('aria-invalid', 'true');
    expect(describedBy().textContent).toBe('');
  });

  it('takes the country of a pasted international number, and keeps its own for one it does not list', () => {
    show({ countryCode: 'US' });
    write('+5511987654321');
    expect(dial()).toBe('+55');
    // Iceland is not one of the listed countries.
    expect(countries.some(({ code }) => code === 'IS')).toBe(false);
    write('+3544101000');
    expect(dial()).toBe('+55');
  });
});

describe('PhoneInput (native), the list of countries', () => {
  it('lists every country by its shown name, with its dial code', async () => {
    show();
    const rows = within(await openList()).getAllByRole('menuitem');
    const names = rows.map((row) => row.getAttribute('aria-label'));
    expect(names).toHaveLength(countries.length);
    expect(names).toContain('Alemanha +49');
    expect(names).toEqual(
      [...countries]
        .map((country) => ({ ...country, shown: copy.countryName(country.code, country.name) }))
        .sort((a, b) => a.shown.localeCompare(b.shown, 'pt-BR'))
        .map((country) => `${country.shown} ${country.dial}`),
    );
  });

  it('marks the country it stands on, and no other', async () => {
    show({ countryCode: 'PT' });
    const list = await openList();
    expect(list.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(screen.getByTestId('country-option-PT')).toHaveAttribute('aria-current', 'true');
    expect(handed.get('country-option-PT')?.accessibilityState).toEqual({ selected: true });
  });

  it('takes the picked country, closes, writes the number its way and tells it', async () => {
    const onChange = vi.fn();
    show({ onChange, countryCode: 'US', defaultValue: MOBILE });
    await pick('BR');
    expect(dial()).toBe('+55');
    expect(field()).toHaveValue(MOBILE_WRITTEN);
    expect(onChange).toHaveBeenLastCalledWith(MOBILE_WRITTEN, true, 'BR');
  });

  it('puts the keyboard away before the list is drawn', async () => {
    const drawn: boolean[] = [];
    vi.spyOn(ReactNative.Keyboard, 'dismiss').mockImplementation(() => void drawn.push(screen.queryAllByRole('menu').length > 0));
    show();
    expect(drawn).toEqual([]);
    await openList();
    expect(drawn).toEqual([false]);
  });

  it('measures the field again once the keyboard has gone, for the field moves with it', async () => {
    const hidden: (() => void)[] = [];
    const remove = vi.fn();
    vi.spyOn(ReactNative.Keyboard, 'addListener').mockImplementation(((event: string, done: () => void) => {
      if (event === 'keyboardDidHide') hidden.push(done);
      return { remove };
    }) as unknown as typeof ReactNative.Keyboard.addListener);
    show();
    expect(hidden).toHaveLength(0);
    await openList();
    expect(hidden).toHaveLength(1);
    const measured = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    act(() => hidden[0]?.());
    await waitFor(() => expect(measured.mock.contexts).toContain(selector()));
    fireEvent.click(screen.getByTestId('country-option-BR'));
    await waitFor(() => expect(remove).toHaveBeenCalled());
  });

  it('closes on Escape (Back on a device) with the country and the number as they were', async () => {
    const onChange = vi.fn();
    show({ onChange, defaultValue: MOBILE_WRITTEN });
    await openList();
    expect(selector()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.keyUp(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(selector()).toHaveAttribute('aria-expanded', 'false');
    expect(dial()).toBe('+55');
    expect(field()).toHaveValue(MOBILE_WRITTEN);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is a button that says what it does and, on a device, the country it stands on', () => {
    show();
    expect(screen.getByRole('button', { name: copy.selectCountry })).toBe(selector());
    expect(selector()).toHaveAttribute('aria-haspopup', 'menu');
    expect(handed.get('country-selector')?.accessibilityValue).toEqual({ text: 'Brasil +55' });
  });

  it('can be pressed over 40dp', () => {
    show();
    const { top, bottom } = handed.get('country-selector')?.hitSlop as { top: number; bottom: number };
    // 20 of flag and 4 above and below it.
    expect(28 + top + bottom).toBeGreaterThanOrEqual(40);
  });
});

describe('PhoneInput (native), its states', () => {
  it("shows the caller's error over the sentence of its own", () => {
    show({ error: true, errorMessage: 'Já cadastrado', helper: 'Com DDD' });
    enter('123');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(describedBy().textContent).toBe('Já cadastrado');
  });

  it('describes the field by its helper text, and hands both it and the hint to a device', () => {
    show({ helper: 'Com DDD', accessibilityHint: 'Dica' });
    expect(describedBy().textContent).toBe('Com DDD');
    expect(handed.get('phone-input-field')?.accessibilityHint).toBe('Com DDD Dica');
    enter('123');
    expect(handed.get('phone-input-field')?.accessibilityHint).toBe(`${copy.invalidNumber('Brasil')} Dica`);
  });

  it('says an error out loud on iOS as it comes, and not the helper text', () => {
    vi.spyOn(ReactNative.Platform, 'OS', 'get').mockReturnValue('ios');
    const said: string[] = [];
    const info = ReactNative.AccessibilityInfo as unknown as Record<string, unknown>;
    const before = info.announceForAccessibilityWithOptions;
    info.announceForAccessibilityWithOptions = (text: string) => said.push(text);
    try {
      show({ helper: 'Com DDD' });
      expect(said).toEqual([]);
      enter('123');
      expect(said).toEqual([copy.invalidNumber('Brasil')]);
    } finally {
      info.announceForAccessibilityWithOptions = before;
    }
  });

  it('draws the error in a live region, for Android and a browser', () => {
    show();
    enter('123');
    expect(screen.getByText(copy.invalidNumber('Brasil')).closest('[aria-live="polite"]')).toBeTruthy();
  });

  it('turns the field and the country off when disabled', () => {
    show({ disabled: true });
    expect(field()).toBeDisabled();
    expect(selector()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(selector());
    expect(screen.queryAllByRole('menu')).toHaveLength(0);
  });

  it('marks a required field on its label', () => {
    show({ required: true });
    expect(screen.getByTestId('phone-input-container').textContent).toContain('*');
  });

  it('keeps its name when floating hides the label', () => {
    show({ floating: true });
    expect(screen.queryAllByText('Telefone')).toHaveLength(0);
    expect(screen.getByLabelText('Telefone')).toBe(field());
  });

  it('draws a phone at its end, the caller\'s icon in its place, or none for null', () => {
    const { rerender } = show();
    expect(screen.getByTestId('phone-input-icon').querySelector('svg')).toBeTruthy();
    rerender(<PhoneInput copy={copy} icon="WhatsApp" />);
    expect(screen.getByTestId('phone-input-icon').textContent).toBe('WhatsApp');
    rerender(<PhoneInput copy={copy} icon={null} />);
    expect(screen.queryAllByTestId('phone-input-icon')).toHaveLength(0);
  });

  it.each(['light', 'dark'] as const)('tints the icon once the number validates (%s)', (mode) => {
    render(
      <UiProvider theme={{ mode }}>
        <PhoneInput copy={copy} />
      </UiProvider>,
    );
    const ink = () => screen.getByTestId('phone-input-icon').querySelector('path')?.getAttribute('fill');
    const before = ink();
    write(MOBILE);
    const valid = ink();
    expect(valid).not.toBe(before);
    expect(valid).toBe(createUiTheme({ mode }).palette.success.main);
    write('119');
    expect(ink()).toBe(before);
  });

  it.each(['outlined', 'filled', 'glass'] as const)('draws %s with its label, its value and its list', async (variant) => {
    show({ variant, defaultValue: MOBILE });
    expect(field()).toHaveValue(MOBILE);
    expect(await openList()).toBeTruthy();
  });

  it('is as wide as its text needs with fullWidth off', () => {
    const { container, unmount } = show();
    const full = container.innerHTML;
    unmount();
    expect(show({ fullWidth: false }).container.innerHTML).not.toBe(full);
  });
});

describe('PhoneInput (native), what it tells the pieces round it', () => {
  it('reads the hint a Tooltip round it hands it, after its own line', () => {
    vi.spyOn(ReactNative.Platform, 'OS', 'get').mockReturnValue('ios');
    render(
      <Tooltip title="Usado na entrega" data-testid="tip">
        <PhoneInput copy={copy} helper="Com DDD" onChange={vi.fn()} />
      </Tooltip>,
    );
    expect(handed.get('phone-input-field')?.accessibilityHint).toBe('Com DDD Usado na entrega');
  });
});
