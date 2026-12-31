import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import type { TextInput, TextInputProps } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { boxHeights, boxStyle, rowHeight } from './Textarea.look.native';
import { TEXTAREA_LINE_HEIGHT, TEXTAREA_SIZES } from './Textarea.metrics';
import { Textarea } from './Textarea.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { createUiTheme } from '../../../tokens/theme';
import { SIZE_VALUES } from '../../../tokens/vocabulary';
import { Box } from '../../layout/Box/Box.native';

/** The props the field was last handed: react-native-web drops the ones only a device reads. */
const handed = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock('react-native', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-native')>();
  const react = await import('react');
  const Field = react.forwardRef<TextInput, TextInputProps>((props, ref) => {
    handed.props = props as Record<string, unknown>;
    return react.createElement(original.TextInput, { ...props, ref });
  });
  return { ...original, TextInput: Field };
});

const theme = createUiTheme();
const edge = resolveFieldEdge(theme.palette.divider, theme.palette.background.paper);
const PHONE = { fontScale: 1, pixelRatio: 1 };
const box = (): HTMLElement => screen.getByRole('textbox');

/** Hands the box the height a device would lay it out at: jsdom measures nothing. */
type LaidOut = HTMLElement & { __reactLayoutHandler?: (event: { nativeEvent: { layout: { height: number } } }) => void };
const layOut = (height: number): void => {
  const handler = (box() as LaidOut).__reactLayoutHandler;
  if (handler === undefined) throw new Error('the box listens to no layout');
  act(() => handler({ nativeEvent: { layout: { height } } }));
};

/** The screen the box is drawn on: react-native-web's own is always at a font scale of 1. */
const drawnAt = (fontScale: number, pixelRatio: number): void => {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 800, scale: pixelRatio, fontScale });
  vi.spyOn(ReactNative.PixelRatio, 'get').mockReturnValue(pixelRatio);
};

beforeEach(() => {
  handed.props = {};
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('Textarea (native): what it renders', () => {
  it('draws a multiline box named by its label, with the helper text under it', () => {
    render(<Textarea label="Observações" placeholder="Sem cebola" helperText="Vai na comanda" dataTestId="obs" />);
    expect(box().tagName).toBe('TEXTAREA');
    expect(screen.getByLabelText('Observações')).toBe(box());
    expect(box()).toHaveAttribute('placeholder', 'Sem cebola');
    expect(screen.getByTestId('obs')).toBe(box());
    const root = screen.getByTestId('obs-wrapper');
    expect([...root.children].map((child) => child.textContent)).toEqual(['Observações', '', 'Vai na comanda']);
  });

  it('draws neither line, and no test id, when none is given', () => {
    render(<Textarea label="" helperText="" aria-label="Nota" />);
    expect(box().parentElement?.children).toHaveLength(1);
    expect(box()).not.toHaveAttribute('data-testid');
    expect(screen.getByLabelText('Nota')).toBe(box());
  });

  it('lets an explicit aria-label win over the label', () => {
    render(<Textarea label="Nota" aria-label="Nota da mesa 4" />);
    expect(box()).toHaveAttribute('aria-label', 'Nota da mesa 4');
  });

  it('hands the field props on', () => {
    render(<Textarea id="nota" data-testid="n" maxLength={10} defaultValue="Oi" required aria-describedby="ajuda" />);
    expect(screen.getByTestId('n')).toBe(box());
    expect(box()).toHaveValue('Oi');
    expect(box()).toHaveAttribute('id', 'nota');
    expect(box()).toHaveAttribute('maxlength', '10');
    expect(box()).toHaveAttribute('aria-required', 'true');
    expect(box()).toHaveAttribute('aria-describedby', 'ajuda');
  });

  it("keeps the library's own test id prop from the field", () => {
    render(<Textarea dataTestId="obs" />);
    expect(handed.props.testID).toBe('obs');
    expect(handed.props).not.toHaveProperty('dataTestId');
  });

  it('fills the width of the row it stands in', () => {
    render(<Textarea dataTestId="obs" />);
    expect(screen.getByTestId('obs-wrapper')).toHaveStyle({ width: '100%', alignSelf: 'stretch' });
  });

  it('takes the focus on mount when asked, and hands its field to a ref', async () => {
    const ref = React.createRef<TextInput>();
    render(<Textarea autoFocus ref={ref} />);
    await waitFor(() => expect(box()).toHaveFocus());
    expect(ref.current).toBe(box());
  });
});

describe('Textarea (native): what it answers', () => {
  it("answers event.target.value for a device's event, whose target has no value", () => {
    const seen: string[] = [];
    render(<Textarea onChange={(event) => seen.push(event.target.value, event.nativeEvent.text)} />);
    const onChange = handed.props.onChange as (event: unknown) => void;
    onChange({ nativeEvent: { text: 'Mesa 4', eventCount: 1, target: 7 }, target: { _nativeTag: 7 } });
    expect(seen).toEqual(['Mesa 4', 'Mesa 4']);
  });

  it('follows a value the screen sets', () => {
    const { rerender } = render(<Textarea value="Oi" />);
    expect(box()).toHaveValue('Oi');
    rerender(<Textarea value="" />);
    expect(box()).toHaveValue('');
  });

  it('focuses the box when its label is pressed, unless it is disabled', async () => {
    const { rerender } = render(<Textarea label="Nota" />);
    fireEvent.click(screen.getByText('Nota'));
    await waitFor(() => expect(box()).toHaveFocus());
    act(() => box().blur());
    rerender(<Textarea label="Nota" disabled />);
    fireEvent.click(screen.getByText('Nota'));
    await waitFor(() => expect(box()).not.toHaveFocus());
  });

  it('asks a disabled box for no focus when its label is pressed', () => {
    render(<Textarea label="Nota" disabled />);
    const focus = vi.spyOn(box(), 'focus');
    fireEvent.click(screen.getByText('Nota'));
    expect(focus).not.toHaveBeenCalled();
  });

  it('reports focus and blur', () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(<Textarea onFocus={onFocus} onBlur={onBlur} />);
    fireEvent.focusIn(box());
    expect(onFocus).toHaveBeenCalledTimes(1);
    fireEvent.focusOut(box());
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('cannot be edited when it is read-only or disabled, and only disabled leaves the tab order', () => {
    const { rerender } = render(<Textarea readOnly value="Fechado" />);
    expect(handed.props.editable).toBe(false);
    expect(box()).toBeEnabled();
    rerender(<Textarea disabled />);
    expect(handed.props.editable).toBe(false);
    expect(box()).toBeDisabled();
    rerender(<Textarea />);
    expect(handed.props.editable).toBe(true);
  });
});

describe('Textarea (native): its height, in lines of its own text', () => {
  it.each(SIZE_VALUES)('opens %s at four lines, and grows with no cap', (size) => {
    render(<Textarea size={size} maxRows={6} />);
    const frame = 2 * (TEXTAREA_SIZES[size].vertical + 1);
    expect(box().style.minHeight).toBe(`${4 * TEXTAREA_LINE_HEIGHT[size] + frame}px`);
    // `maxRows` belongs to `autosize`.
    expect(box().style.maxHeight).toBe('');
    expect(box().style.height).toBe('');
  });

  it('caps autosize at maxRows, which wins over a larger minRows', () => {
    const { rerender } = render(<Textarea variant="autosize" minRows={2} maxRows={5} />);
    expect(box()).toHaveStyle({ minHeight: '60px', maxHeight: '117px' });
    rerender(<Textarea variant="autosize" minRows={8} maxRows={5} />);
    expect(box()).toHaveStyle({ minHeight: '117px', maxHeight: '117px' });
    rerender(<Textarea variant="autosize" minRows={2} />);
    expect(box().style.maxHeight).toBe('');
  });

  it("counts the reader's font scale into each row, up to a whole device pixel", () => {
    expect(rowHeight('md', { fontScale: 1.3, pixelRatio: 3 })).toBeCloseTo(75 / 3, 5);
    expect(rowHeight('md', { fontScale: 2, pixelRatio: 2 })).toBe(38);
    const large = boxHeights('md', { minRows: 4, maxRows: undefined }, { ...PHONE, fontScale: 2 });
    // The rows scale; the padding and the border do not.
    expect(large.minHeight).toBe(4 * 38 + 22);
  });

  it("opens at rows of the reader's own font scale", () => {
    drawnAt(2, 3);
    render(<Textarea variant="autosize" maxRows={5} />);
    // Rows of 38, twice the 19 of `md`; the frame of 22 does not scale.
    expect(box()).toHaveStyle({ minHeight: '174px', maxHeight: '212px' });
  });

  it("rounds its rows up to the device's own pixels", () => {
    drawnAt(1.3, 4);
    render(<Textarea />);
    // 19 at 1.3 is 24.7: 24.75 on quarters of a dp, 25 on whole ones.
    expect(box()).toHaveStyle({ minHeight: '121px' });
  });

  it('scrolls inside only while it stands at its cap', () => {
    render(<Textarea variant="autosize" minRows={2} maxRows={5} />);
    expect(handed.props.scrollEnabled).toBe(false);
    layOut(98);
    expect(handed.props.scrollEnabled).toBe(false);
    layOut(116.7);
    expect(handed.props.scrollEnabled).toBe(true);
    layOut(60);
    expect(handed.props.scrollEnabled).toBe(false);
  });

  it('never scrolls a box with no cap, however tall', () => {
    render(<Textarea />);
    layOut(4000);
    expect(handed.props.scrollEnabled).toBe(false);
  });

  it('never tells a device a number of lines, which Android would cap the box at', () => {
    render(<Textarea minRows={3} />);
    expect(handed.props).toMatchObject({ multiline: true });
    expect(handed.props).not.toHaveProperty('numberOfLines');
    expect(handed.props).not.toHaveProperty('rows');
  });
});

describe('Textarea (native): its paint', () => {
  const rest = { focused: false, error: false, disabled: false };

  it("starts at the top with none of Android's own font padding", () => {
    expect(boxStyle(theme, 'primary', 'md', rest)).toMatchObject({
      textAlignVertical: 'top',
      includeFontPadding: false,
    });
  });

  it.each(SIZE_VALUES)('thickens the focused border of %s without moving the text', (size) => {
    const at = boxStyle(theme, 'primary', size, rest);
    const on = boxStyle(theme, 'primary', size, { ...rest, focused: true });
    expect([at.borderWidth, on.borderWidth]).toEqual([1, 2]);
    expect(Number(on.paddingVertical) + 2).toBe(Number(at.paddingVertical) + 1);
    expect(Number(on.paddingHorizontal) + 2).toBe(Number(at.paddingHorizontal) + 1);
  });

  it('takes the accent and its soft ring on focus, and gives them back', () => {
    render(<Textarea color="success" />);
    expect(box()).toHaveStyle({ borderTopColor: edge });
    expect(box().style.boxShadow).toBe('');
    fireEvent.focusIn(box());
    expect(box()).toHaveStyle({ borderTopColor: theme.palette.success.main });
    expect(box().style.boxShadow).toContain('3px');
    fireEvent.focusOut(box());
    expect(box()).toHaveStyle({ borderTopColor: edge });
  });

  it('gives the focused border and ring back when it is disabled while it holds the focus', () => {
    const { rerender } = render(<Textarea />);
    fireEvent.focusIn(box());
    expect(box()).toHaveStyle({ borderTopWidth: '2px' });
    rerender(<Textarea disabled />);
    expect(box()).toHaveStyle({ borderTopWidth: '1px', borderTopColor: theme.palette.action.disabled });
    expect(box()).toHaveStyle({ color: theme.palette.text.disabled });
    expect(box().style.boxShadow).toBe('');
  });

  it('draws its border in the error colour', () => {
    render(<Textarea error />);
    expect(box()).toHaveStyle({ borderTopColor: theme.palette.danger.main });
  });

  it.each(SIZE_VALUES)('sets its text and its inset at %s', (size) => {
    render(<Textarea size={size} />);
    const { fontSize, horizontal } = TEXTAREA_SIZES[size];
    const style = ReactNative.StyleSheet.flatten(handed.props.style as ReactNative.TextStyle);
    expect(style).toMatchObject({ fontSize, paddingHorizontal: horizontal });
  });

  it("sets the label in the text's own ink and the helper text in the secondary one", () => {
    render(<Textarea label="Nota" helperText="Vai na comanda" />);
    expect(screen.getByText('Nota')).toHaveStyle({ color: theme.palette.text.primary });
    expect(screen.getByText('Vai na comanda')).toHaveStyle({ color: theme.palette.text.secondary });
  });

  it("draws neutral in the controls' grey, as the web does", () => {
    expect(boxStyle(theme, 'neutral', 'md', { ...rest, focused: true }).borderColor).toBe(theme.palette.grey[700]);
  });

  it('lets no browser ring cover the focused border, which a width of 0 alone would', () => {
    expect(boxStyle(theme, 'primary', 'md', { ...rest, focused: true })).toMatchObject({
      outlineStyle: 'solid',
      outlineWidth: 0,
    });
  });

  it('paints disabled over error, and error over focus', () => {
    const paint = (state: Partial<typeof rest>) => boxStyle(theme, 'primary', 'md', { ...rest, ...state });
    expect(paint({ focused: true, error: true })).toMatchObject({
      borderColor: theme.palette.danger.main,
      boxShadow: `0 0 0 3px ${alpha(theme.palette.danger.main, 0.1)}`,
    });
    expect(paint({ error: true, disabled: true })).toMatchObject({
      borderColor: theme.palette.action.disabled,
      color: theme.palette.text.disabled,
    });
  });

  it('says an error in the label, the helper text and to assistive technology', () => {
    render(<Textarea error label="Nota" helperText="Escreva a nota" />);
    const danger = { color: theme.palette.danger.main };
    expect(screen.getByText('Nota')).toHaveStyle(danger);
    expect(screen.getByText('Escreva a nota')).toHaveStyle(danger);
    expect(box()).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps the placeholder in the ink of its own paper inside a filled Box', () => {
    const dark = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <Box bg="primary">
          <Textarea aria-label="Notes" placeholder="Notes" />
        </Box>
      </UiProvider>,
    );
    expect(exactSeen(String(handed.props.placeholderTextColor), dark.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
  });

  it("reads the provider's theme, with the placeholder in its secondary ink", () => {
    const dark = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={dark}>
        <Textarea />
      </UiProvider>,
    );
    expect(box()).toHaveStyle({ backgroundColor: dark.palette.background.paper, color: dark.palette.text.primary });
    // rgba(255, 255, 255, 0.7) at the web's 0.7.
    expect(handed.props.placeholderTextColor).toMatch(/^rgba\(255, 255, 255, 0\.7\)$/);
  });
});
