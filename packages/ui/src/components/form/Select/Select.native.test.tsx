import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { BackHandler, Platform } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Select } from './Select.native';
import { SELECT_ICON, SELECT_MENU, selectedWashAlpha } from './Select.metrics';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { createUiTheme } from '../../../tokens/theme';
import { INPUT_BORDER, INPUT_GRADIENT, inputPadding, MUI_INPUT_PADDING } from '../Input/Input.metrics';

const theme = createUiTheme();
const edge = resolveFieldEdge(theme.palette.divider, theme.palette.background.paper);

const OPTIONS = [
  { value: 'option1', label: 'Option 1' },
  { value: 'option2', label: 'Option 2' },
  { value: 'option3', label: 'Option 3 (Disabled)', disabled: true },
];

/** Open the list the way a shopper does. */
const openList = (testId = 'select'): void => {
  fireEvent.click(screen.getByTestId(testId));
};


const px = (value: string): number => Number.parseFloat(value || '0');

/** The box's outer height and the value's left and right offsets, from its inline styles. */
function boxOf(box: HTMLElement): { height: number; left: number; right: number } {
  const display = box.firstElementChild as HTMLElement;
  const sum = (sides: ReadonlyArray<[HTMLElement, keyof CSSStyleDeclaration]>): number =>
    sides.reduce((total, [el, key]) => total + px(String(el.style[key] ?? '')), 0);
  return {
    height: sum([
      [box, 'borderTopWidth'],
      [box, 'borderBottomWidth'],
      [box, 'paddingTop'],
      [box, 'paddingBottom'],
      [display, 'paddingTop'],
      [display, 'paddingBottom'],
    ]),
    left: sum([
      [box, 'borderLeftWidth'],
      [box, 'paddingLeft'],
      [display, 'paddingLeft'],
    ]),
    right: sum([
      [box, 'borderRightWidth'],
      [box, 'paddingRight'],
      [display, 'paddingRight'],
    ]),
  };
}

/** Open a Select of `variant`: its edge goes from `rest` to `open` px, the box and the value stay put. */
function expectThickensInPlace(variant: 'glass' | 'gradient', rest: number, open: number): void {
  render(<Select dataTestId={variant} variant={variant} options={OPTIONS} value="option1" />);
  const box = screen.getByTestId(`${variant}-select`);
  expect(box.style.borderTopWidth).toBe(`${rest}px`);
  const before = boxOf(box);

  openList(`${variant}-select`);

  expect(box.style.borderTopWidth).toBe(`${open}px`);
  expect(box.style.borderLeftWidth).toBe(`${open}px`);
  expect(boxOf(box)).toEqual(before);
}

describe('Select (native)', () => {
  it('renders a combobox under the web ids, closed, with the placeholder showing', async () => {
    render(<Select options={OPTIONS} placeholder="Escolha" />);
    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveAttribute('data-testid', 'select');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveTextContent('Escolha');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('derives the trigger and the option ids from the caller id, as the web does', () => {
    render(<Select dataTestId="country" options={OPTIONS} />);
    expect(screen.getByTestId('country')).toBeInTheDocument();
    openList('country-select');
    expect(screen.getByTestId('country-option-option1')).toHaveTextContent('Option 1');
    expect(screen.getByTestId('country-option-option3')).toHaveAttribute('aria-disabled', 'true');
  });

  it('opens and closes on press, and reports both edges', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(<Select options={OPTIONS} onOpen={onOpen} onClose={onClose} />);
    openList();
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledTimes(1);
    openList();
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('takes wrapOptions, and keeps the whole label of a long option with or without it', () => {
    const long = 'A reason much longer than the field it is chosen in, read whole before it is sent';
    const { rerender } = render(<Select options={[{ value: 'a', label: long }]} />);
    openList();
    const plain = screen.getByRole('option').outerHTML;
    rerender(<Select options={[{ value: 'a', label: long }]} wrapOptions />);
    expect(screen.getByRole('option').outerHTML).toBe(plain);
    expect(screen.getByText(long)).toHaveStyle({ whiteSpace: 'pre-wrap' });
  });

  it.each(['default', 'glass', 'gradient'] as const)('is as tall before a choice as after one: %s', (variant) => {
    render(<Select options={OPTIONS} variant={variant} value="" />);
    const display = screen.getByRole('combobox').firstElementChild as HTMLElement;
    const { minHeight, lineHeight, paddingTop, paddingBottom } = display.style;
    expect(px(minHeight)).toBe(px(lineHeight) + px(paddingTop) + px(paddingBottom));
    expect(px(paddingTop)).toBeGreaterThan(0);
  });

  it('closes on Escape and opens on the arrow keys', async () => {
    render(<Select options={OPTIONS} />);
    openList();
    // The whole key: the list is a `Modal`, which react-native-web closes as the key comes up.
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    fireEvent.keyUp(screen.getByRole('combobox'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it("closes on Android's Back, which its Modal takes: the screen under it never hears of it", async () => {
    const add = vi.spyOn(BackHandler, 'addEventListener');
    const platform = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    try {
      const onClose = vi.fn();
      render(<Select options={OPTIONS} onClose={onClose} />);
      const back = (): unknown => fireEvent.keyUp(document.body, { key: 'Escape' });
      back();
      expect(onClose).not.toHaveBeenCalled();
      openList();
      expect(screen.getByRole('listbox')).toBeInTheDocument();
      // Android hands Back to the `Modal` alone, as `onRequestClose`: what react-native-web makes of Escape's key-up.
      back();
      expect(onClose).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
      back();
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(add).not.toHaveBeenCalled();
    } finally {
      platform.mockRestore();
      add.mockRestore();
    }
  });

  it('reports a pick as MUI does — a target-shaped event and the option itself', async () => {
    const onChange = vi.fn();
    render(<Select dataTestId="s" options={OPTIONS} onChange={onChange} />);
    openList('s-select');
    fireEvent.click(screen.getByTestId('s-option-option2'));
    expect(onChange).toHaveBeenCalledWith({ target: { value: 'option2' } }, OPTIONS[1]);
    expect(screen.getByRole('combobox')).toHaveTextContent('Option 2');
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('holds the value itself when the caller does not, and defers to it when it does', () => {
    const { rerender } = render(<Select dataTestId="s" options={OPTIONS} defaultValue="option2" />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Option 2');

    rerender(<Select dataTestId="s" options={OPTIONS} value="option1" />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Option 1');
    openList('s-select');
    fireEvent.click(screen.getByTestId('s-option-option2'));
    // Controlled: the display follows the caller's value, not the press.
    expect(screen.getByRole('combobox')).toHaveTextContent('Option 1');
  });

  it('shows the LAST option matching the value, as MUI resolves a duplicate', () => {
    render(
      <Select
        dataTestId="s"
        placeholder="Escolha"
        options={[{ value: '', label: 'Vazio' }, ...OPTIONS]}
      />,
    );
    // Both the placeholder and the empty-valued option answer to '': MUI shows
    // the one it walks last.
    expect(screen.getByRole('combobox')).toHaveTextContent('Vazio');
  });

  it('gives the placeholder a disabled row with no test id of its own', () => {
    render(<Select dataTestId="s" placeholder="Escolha" options={OPTIONS} />);
    openList('s-select');
    const rows = screen.getAllByRole('option');
    expect(rows).toHaveLength(OPTIONS.length + 1);
    expect(rows[0]).toHaveAttribute('aria-disabled', 'true');
    expect(rows[0]).not.toHaveAttribute('data-testid');
  });

  it('washes the chosen row and fades a disabled one, at MUI opacities', () => {
    render(<Select dataTestId="s" options={OPTIONS} defaultValue="option1" />);
    openList('s-select');
    expect(screen.getByTestId('s-option-option1')).toHaveStyle({
      backgroundColor: alpha(theme.palette.primary.main, selectedWashAlpha(theme)),
    });
    expect(screen.getByTestId('s-option-option3')).toHaveStyle({
      opacity: String(SELECT_MENU.disabledOpacity),
    });
    expect(screen.getByTestId('s-option-option1')).toHaveStyle({
      minHeight: `${SELECT_MENU.itemMinHeight}px`,
      paddingLeft: `${SELECT_MENU.itemPaddingHorizontal}px`,
    });
  });

  it('draws the outlined box the Input draws, and thickens it while open', () => {
    render(<Select dataTestId="s" options={OPTIONS} />);
    const trigger = screen.getByTestId('s-select');
    expect(trigger).toHaveStyle({ borderTopColor: edge, borderTopWidth: `${INPUT_BORDER.rest}px` });
    expect(trigger.style.paddingLeft).toBe(
      `${MUI_INPUT_PADDING.outlined.medium.left - INPUT_BORDER.rest}px`,
    );
    // The arrow's own inset, so the value still stops 32px from the edge.
    expect(trigger.style.paddingRight).toBe(`${SELECT_ICON.right - INPUT_BORDER.rest}px`);
    openList('s-select');
    expect(trigger).toHaveStyle({
      borderTopColor: theme.palette.primary.main,
      borderTopWidth: `${INPUT_BORDER.focused}px`,
    });
  });

  /**
   * A glass Select draws the glass Input's box (FUT-8116): its 1px edge
   * thickens to 2px while open, and the inset gives that pixel back, so the
   * box keeps its outer size and the value does not move sideways.
   */
  it('thickens a glass box to 2px while open, at the same size, with the value in place', () => {
    expectThickensInPlace('glass', INPUT_BORDER.rest, INPUT_BORDER.focused);
  });

  /** The gradient Select reaches the gradient Input's 2px to 3px focus edge through `fieldLook`. */
  it('thickens a gradient box to 3px while open, at the same size, with the value in place', () => {
    expectThickensInPlace('gradient', INPUT_GRADIENT.borderWidth, INPUT_GRADIENT.focusedBorderWidth);
  });

  it('paints the error hue and stays shut while disabled', async () => {
    render(
      <>
        <Select dataTestId="bad" options={OPTIONS} error helperText="Obrigatório" />
        <Select dataTestId="off" options={OPTIONS} disabled />
      </>,
    );
    expect(screen.getByTestId('bad-select')).toHaveStyle({
      borderTopColor: theme.palette.danger.main,
    });
    expect(screen.getByText('Obrigatório')).toHaveStyle({ color: theme.palette.danger.main });
    expect(screen.getByTestId('off-select')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByTestId('off-select'));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('names itself through the label and the helper text', () => {
    render(<Select dataTestId="s" options={OPTIONS} label="País" helperText="Onde você mora" />);
    const trigger = screen.getByTestId('s-select');
    const labelId = trigger.getAttribute('aria-labelledby');
    const helperId = trigger.getAttribute('aria-describedby');
    expect(labelId).toBeTruthy();
    expect(helperId).toBeTruthy();
    expect(document.getElementById(labelId as string)).toHaveTextContent('País');
    expect(document.getElementById(helperId as string)).toHaveTextContent('Onde você mora');
  });

  it('announces what it pops open, whether it is invalid, and leaves the tab order when disabled', () => {
    render(
      <>
        <Select dataTestId="plain" options={OPTIONS} />
        <Select dataTestId="bad" options={OPTIONS} error />
        <Select dataTestId="off" options={OPTIONS} disabled />
      </>,
    );
    // The web trigger carries all three; the native one used to carry none.
    expect(screen.getByTestId('plain-select')).toHaveAttribute('aria-haspopup', 'listbox');
    expect(screen.getByTestId('bad-select')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('plain-select')).not.toHaveAttribute('aria-invalid', 'true');
    // A disabled field is not a tab stop on either renderer.
    expect(screen.getByTestId('off-select')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId('plain-select')).toHaveAttribute('tabindex', '0');
  });

  it('pads the trigger to the field height at both of its sizes', () => {
    render(
      <>
        <Select dataTestId="small" options={OPTIONS} size="sm" />
        <Select dataTestId="medium" options={OPTIONS} size="md" />
      </>,
    );
    // `sm` and `md` are both the standard field height (FUT-2555), so both
    // centre the 23px line in 40dp. The inset sits on the DISPLAY, which is the
    // trigger's own child — the trigger carries only the horizontal padding.
    const display = (id: string): HTMLElement =>
      screen.getByTestId(`${id}-select`).firstElementChild as HTMLElement;
    const inset = `${inputPadding('outlined', 'md').top - INPUT_BORDER.rest}px`;
    expect(display('small').style.paddingTop).toBe(inset);
    expect(display('medium').style.paddingTop).toBe(inset);
  });

  it('is a tab stop with the arrow MUI draws, turned over while open', () => {
    render(<Select dataTestId="s" options={OPTIONS} />);
    expect(screen.getByTestId('s-select')).toHaveAttribute('tabindex', '0');
    const icon = screen.getByTestId('s-select-icon');
    expect(icon).toHaveAttribute('width', String(SELECT_ICON.size));
    expect(icon.style.transform).toBe('');
    openList('s-select');
    expect(screen.getByTestId('s-select-icon').style.transform).toContain(
      `${SELECT_ICON.openRotateDeg}deg`,
    );
  });

  it('reads the provider theme for the box it draws while open', () => {
    render(
      <UiProvider theme={{ palette: { primary: '#00897b' } }}>
        <Select dataTestId="t" options={OPTIONS} />
      </UiProvider>,
    );
    openList('t-select');
    expect(screen.getByTestId('t-select')).toHaveStyle({ borderTopColor: 'rgb(0, 137, 123)' });
  });

  it('draws the open list outside the field, so nothing on the page can cover or clip it', () => {
    render(<Select dataTestId="z" options={OPTIONS} />);
    const page = screen.getByTestId('z').parentElement as HTMLElement;
    openList('z-select');
    expect(page).not.toContainElement(screen.getByRole('listbox'));
    expect(screen.getByRole('dialog')).toContainElement(screen.getByRole('listbox'));
  });

  it('renders the pulse bar only while pulsing', async () => {
    const { rerender } = render(<Select dataTestId="p" options={OPTIONS} pulse />);
    expect(screen.getByTestId('p-select-pulse')).toHaveAttribute('aria-hidden', 'true');
    rerender(<Select dataTestId="p" options={OPTIONS} />);
    await waitFor(() => expect(screen.queryByTestId('p-select-pulse')).not.toBeInTheDocument());
  });
});
