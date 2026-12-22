/**
 * The native `Toggle` through react-native-web: what a press reports, what a
 * screen reader is told, the paint per variant and state, and the props a
 * browser hides (`hitSlop`, `accessibilityState`, `onLayout`), read off the
 * `Pressable`.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { togglePaint, togglePalette, type ToggleState } from './Toggle.look.native';
import { Toggle } from './Toggle.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, getContrastRatio } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { inkOn } from '../Button/Button.hover';
import { tintOf } from '../../../tokens/hover-fill';

const pressed: Array<Record<string, unknown>> = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressed.push(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

afterEach(() => {
  pressed.length = 0;
});

const lastProps = (): Record<string, unknown> => pressed.at(-1)!;
const layout = (width: number): void => {
  act(() => (lastProps().onLayout as (event: unknown) => void)({ nativeEvent: { layout: { width } } }));
};
const styleOf = (testID: string): CSSStyleDeclaration => window.getComputedStyle(screen.getByTestId(testID));

/** A stand-in icon that shows the ink it was given. */
const Mark = ({ color }: { color?: string }): React.JSX.Element => <span data-testid="mark" data-ink={color ?? 'none'} />;

describe('Toggle (native): content and semantics', () => {
  it('draws a string child as text inside a button that says whether it is pressed', () => {
    const { rerender } = render(<Toggle value="a" selected={false} dataTestId="t">Negrito</Toggle>);
    const button = screen.getByTestId('t');
    expect(button).toHaveAttribute('role', 'button');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveTextContent('Negrito');
    expect(lastProps().accessibilityState).toEqual({ selected: false });
    rerender(<Toggle value="a" selected dataTestId="t">Negrito</Toggle>);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(lastProps().accessibilityState).toEqual({ selected: true });
  });

  it('claims no pressed state when none is given', () => {
    render(<Toggle value="a" dataTestId="t">A</Toggle>);
    expect(screen.getByTestId('t')).not.toHaveAttribute('aria-pressed');
  });

  it('names itself and its description', () => {
    render(<Toggle value="a" aria-label="Itálico" aria-describedby="hint" dataTestId="t">I</Toggle>);
    expect(screen.getByTestId('t')).toHaveAttribute('aria-label', 'Itálico');
    expect(screen.getByTestId('t')).toHaveAttribute('aria-describedby', 'hint');
  });

  it('keeps numbers and element children as given', () => {
    render(
      <Toggle value="a" dataTestId="t">
        Mesa {4}
        <span data-testid="count">3</span>
      </Toggle>,
    );
    expect(screen.getByTestId('t')).toHaveTextContent('Mesa 43');
    expect(screen.getByTestId('count').parentElement).toBe(screen.getByTestId('t'));
  });

  it('takes the id from testID, then data-testid, then dataTestId', () => {
    render(
      <>
        <Toggle value="a" testID="one" data-testid="x">A</Toggle>
        <Toggle value="a" data-testid="two" dataTestId="y">B</Toggle>
        <Toggle value="a" dataTestId="three">C</Toggle>
      </>,
    );
    for (const id of ['one', 'two', 'three']) expect(screen.getByTestId(id)).toBeInTheDocument();
  });

  it('draws the icon first, in the label ink, 8px before the children', () => {
    render(<Toggle value="a" icon={<Mark />} selected dataTestId="t">Curtir</Toggle>);
    const slot = screen.getByTestId('t-icon');
    expect(screen.getByTestId('t').firstElementChild).toBe(slot);
    expect(window.getComputedStyle(slot).marginRight).toBe('8px');
    expect(screen.getByTestId('mark')).toHaveAttribute('data-ink', createUiTheme().palette.primary.contrastText);
  });

  it('keeps an icon-only toggle without the gap, and keeps the icon colour its caller chose', () => {
    render(<Toggle value="a" icon={<Mark color="#123456" />} aria-label="Favorito" dataTestId="t" />);
    expect(window.getComputedStyle(screen.getByTestId('t-icon')).marginRight).toBe('0px');
    expect(screen.getByTestId('mark')).toHaveAttribute('data-ink', '#123456');
  });

  it.each([
    ['a string', '★'],
    ['a number', 7],
  ])('draws %s icon inside a Text, in the label ink', (_kind, icon) => {
    render(<Toggle value="a" icon={icon} selected dataTestId="t" />);
    const slot = screen.getByTestId('t-icon');
    const text = slot.firstElementChild as HTMLElement | null;
    expect(text).toHaveTextContent(String(icon));
    expect(text?.style.color).toBe(rgb(createUiTheme().palette.primary.contrastText));
  });

  it('wraps a long label instead of pushing past its box', () => {
    render(<Toggle value="a">Entregar somente depois das dezoito horas</Toggle>);
    const label = screen.getByText('Entregar somente depois das dezoito horas');
    expect(label.style.flexShrink).toBe('1');
    expect(label.style.textAlign).toBe('center');
  });
});

describe('Toggle (native): interaction', () => {
  it('calls onClick then onChange with the value', () => {
    const calls: string[] = [];
    render(
      <Toggle
        value="bold"
        dataTestId="t"
        onClick={(_event, value) => calls.push(`click ${String(value)}`)}
        onChange={(_event, value) => calls.push(`change ${String(value)}`)}
      >
        B
      </Toggle>,
    );
    fireEvent.click(screen.getByTestId('t'));
    expect(calls).toEqual(['click bold', 'change bold']);
  });

  it('keeps onChange quiet when the click was prevented', () => {
    const onClick = vi.fn();
    const onChange = vi.fn();
    render(<Toggle value="a" dataTestId="t" onClick={onClick} onChange={onChange}>A</Toggle>);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    event.preventDefault();
    fireEvent(screen.getByTestId('t'), event);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('takes no press while disabled, and says it is disabled', () => {
    const onChange = vi.fn();
    render(<Toggle value="a" disabled dataTestId="t" onChange={onChange}>A</Toggle>);
    fireEvent.click(screen.getByTestId('t'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('t')).toBeDisabled();
    expect(lastProps().disabled).toBe(true);
    expect(lastProps()['aria-disabled']).toBe(true);
  });

  it('reports focus and blur', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(<Toggle value="a" dataTestId="t" onFocus={onFocus} onBlur={onBlur}>A</Toggle>);
    fireEvent.focusIn(screen.getByTestId('t'));
    fireEvent.focusOut(screen.getByTestId('t'));
    await waitFor(() => expect(onFocus).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onBlur).toHaveBeenCalledTimes(1));
  });

  it('hands its view to the ref', () => {
    const ref = React.createRef<never>();
    render(<Toggle ref={ref} value="a" dataTestId="t">A</Toggle>);
    expect(ref.current).toBe(screen.getByTestId('t'));
  });

  it('reaches 44px by hitSlop on both axes of a small toggle, from its drawn width', () => {
    render(<Toggle value="a" size="xs">A</Toggle>);
    expect(lastProps().hitSlop).toEqual({ top: 6, bottom: 6, left: 0, right: 0 });
    layout(30);
    expect(lastProps().hitSlop).toEqual({ top: 6, bottom: 6, left: 7, right: 7 });
  });

  it('adds none to a toggle drawn 44px or more', () => {
    render(<Toggle value="a" size="xl">A</Toggle>);
    layout(120);
    expect(lastProps().hitSlop).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});

/** A colour as the browser writes it back. */
const rgb = (value: string): string => {
  const probe = document.createElement('span');
  probe.style.color = value;
  return probe.style.color;
};

const SIZES = [
  ['xs', 32, 8, 12],
  ['sm', 40, 12, 14],
  ['md', 40, 16, 16],
  ['lg', 48, 20, 18],
  ['xl', 56, 24, 20],
] as const;

describe('Toggle (native): frame', () => {
  it.each(SIZES)('draws %s at the field height, the web padding and type', (size, height, padding, font) => {
    render(<Toggle value="a" size={size} dataTestId="t">Texto</Toggle>);
    expect(styleOf('t').minHeight).toBe(`${height}px`);
    expect(styleOf('t').paddingLeft).toBe(`${padding}px`);
    expect(styleOf('t').paddingRight).toBe(`${padding}px`);
    expect(styleOf('t').borderTopLeftRadius).toBe(`${createUiTheme().radius.field}px`);
    const label = screen.getByText('Texto').style;
    expect(label.fontSize).toBe(`${font}px`);
    expect(label.fontWeight).toBe('500');
  });

  it('defaults to md, hugging its content', () => {
    render(<Toggle value="a" dataTestId="t">A</Toggle>);
    expect(styleOf('t').minHeight).toBe('40px');
    expect(styleOf('t').alignSelf).toBe('flex-start');
    expect(styleOf('t').maxWidth).toBe('100%');
    expect(styleOf('t').flexShrink).toBe('1');
  });

  it('spans the row when fullWidth', () => {
    render(<Toggle value="a" fullWidth dataTestId="t">A</Toggle>);
    expect(styleOf('t').alignSelf).toBe('stretch');
    expect(styleOf('t').width).toBe('100%');
  });

  it('lays icon and label in one centred row', () => {
    render(<Toggle value="a" dataTestId="t">A</Toggle>);
    expect(styleOf('t').flexDirection).toBe('row');
    expect(styleOf('t').alignItems).toBe('center');
    expect(styleOf('t').justifyContent).toBe('center');
  });

  it('paints its frame, in the primary colour when none is given', () => {
    render(<Toggle value="a" selected dataTestId="t">A</Toggle>);
    expect(styleOf('t').backgroundColor).toBe(rgb(createUiTheme().palette.primary.main));
  });

  it('paints itself disabled', () => {
    render(<Toggle value="a" disabled dataTestId="t">A</Toggle>);
    expect(styleOf('t').borderTopColor).toBe(rgb(createUiTheme().palette.action.disabledBackground));
  });

  it('lets style win over its own', () => {
    render(<Toggle value="a" dataTestId="t" style={{ minHeight: 44 }}>A</Toggle>);
    expect(styleOf('t').minHeight).toBe('44px');
  });

  it('takes the theme family', () => {
    render(
      <UiProvider theme={createUiTheme({ typography: { fontFamily: 'Kiosk' } })}>
        <Toggle value="a">A</Toggle>
      </UiProvider>,
    );
    expect(screen.getByText('A').style.fontFamily).toContain('Kiosk');
  });
});

const theme = createUiTheme();
const paintOf = (on: UiTheme, state: Partial<ToggleState>) =>
  togglePaint(on, { variant: 'default', color: 'primary', selected: false, disabled: false, ...state });

describe('Toggle (native): paint', () => {
  it('rests transparent in the field hairline and fills the colour when selected', () => {
    const { divider, background, text, primary } = theme.palette;
    expect(paintOf(theme, {})).toEqual({
      frame: { backgroundColor: 'transparent', borderWidth: 1, borderColor: resolveFieldEdge(divider, background.paper) },
      ink: text.primary,
    });
    expect(paintOf(theme, { selected: true })).toEqual({
      frame: { backgroundColor: primary.main, borderColor: primary.main, borderWidth: 1, boxShadow: expect.stringContaining('0px 2px 8px rgba(') },
      ink: primary.contrastText,
    });
  });

  it('outlines 2px in the colour, filling it flat when selected', () => {
    const { primary } = theme.palette;
    expect(paintOf(theme, { variant: 'outline' })).toEqual({
      frame: { backgroundColor: 'transparent', borderWidth: 2, borderColor: primary.main },
      ink: primary.main,
    });
    expect(paintOf(theme, { variant: 'outline', selected: true })).toEqual({
      frame: { backgroundColor: primary.main, borderColor: primary.main, borderWidth: 2 },
      ink: primary.contrastText,
    });
  });

  it('washes soft 10% at rest and 20% selected, with no border', () => {
    expect(paintOf(theme, { variant: 'soft' }).frame).toEqual({ backgroundColor: expect.stringMatching(/0\.1\)$/), borderWidth: 0 });
    expect(paintOf(theme, { variant: 'soft', selected: true }).frame).toEqual({ backgroundColor: expect.stringMatching(/0\.2\)$/), borderWidth: 0 });
  });

  it('draws neutral as grey 700, and danger as the danger colour', () => {
    expect(togglePalette(theme, 'neutral').main).toBe(theme.palette.grey[700]);
    expect(rgb(togglePalette(theme, 'neutral').contrastText)).toBe(rgb('#ffffff'));
    expect(paintOf(theme, { color: 'danger', selected: true }).frame.backgroundColor).toBe(theme.palette.danger.main);
  });

  it('turns a disabled, unselected toggle to the muted hairline, and leaves a selected one selected', () => {
    for (const variant of ['default', 'outline', 'soft'] as const) {
      const off = paintOf(theme, { variant, disabled: true });
      expect(off.frame).toMatchObject({ borderWidth: 1, borderColor: theme.palette.action.disabledBackground });
      expect(off.ink).not.toBe(paintOf(theme, { variant }).ink);
      expect(paintOf(theme, { variant, selected: true, disabled: true })).toEqual(paintOf(theme, { variant, selected: true }));
    }
  });

  it('washes a disabled soft toggle as it rests', () => {
    expect(paintOf(theme, { variant: 'soft', disabled: true }).frame.backgroundColor).toBe(
      paintOf(theme, { variant: 'soft' }).frame.backgroundColor,
    );
  });

  it.each([
    ['page', { default: '#c4c4c4', paper: '#ffffff' }],
    ['paper', { default: '#ffffff', paper: '#c4c4c4' }],
  ])('reads on the %s when that is the darker ground', (_name, background) => {
    const on = createUiTheme({ palette: { background } });
    const darker = '#c4c4c4';
    for (const disabled of [false, true]) {
      const { ink } = paintOf(on, { variant: 'outline', color: 'success', disabled });
      expect(getContrastRatio(inkOn(ink, darker), darker)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['glow', 'glass', 'gradient'] as const)('draws %s plain', (effect) => {
    render(<Toggle value="a" selected dataTestId="plain">A</Toggle>);
    render(<Toggle value="a" selected dataTestId="effect" {...{ [effect]: true }}>A</Toggle>);
    expect(screen.getByTestId('effect').className).toBe(screen.getByTestId('plain').className);
  });

  it('draws the label in the paint ink', () => {
    render(<Toggle value="a" color="success" variant="soft">Pago</Toggle>);
    const expected = paintOf(theme, { color: 'success', variant: 'soft' }).ink;
    expect(screen.getByText('Pago').style.color).toBe(rgb(expected));
  });
});

const COLORS = ['secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['default', 'outline', 'soft'] as const;
const THEMES = [
  ['light', createUiTheme({ mode: 'light' })],
  ['dark', createUiTheme({ mode: 'dark' })],
] as const;

describe.each(THEMES)('Toggle (native): 4.5:1 in %s', (_mode, on) => {
  const { default: page, paper } = on.palette.background;

  describe.each(VARIANTS)('%s', (variant) => {
    it.each(['primary', ...COLORS] as const)('%s, every state', (color) => {
      for (const selected of [false, true]) {
        for (const disabled of [false, true]) {
          // The primary token's own pair is the brand's; the washes and the muted ink are the toggle's.
          if (color === 'primary' && variant !== 'soft' && !(disabled && !selected)) continue;
          const { frame, ink } = togglePaint(on, { variant, color, selected, disabled });
          const main = togglePalette(on, color).main;
          const fill = String(frame.backgroundColor);
          const wash = fill.startsWith('rgba') ? Number(fill.slice(fill.lastIndexOf(',') + 1, -1)) : 0;
          const grounds = fill === main ? [main] : [page, paper].map((surface) => blend(surface, tintOf(togglePalette(on, color)), wash));
          for (const ground of grounds) {
            expect(getContrastRatio(inkOn(ink, ground), ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    });
  });
});

describe.each(['light', 'dark'] as const)('Toggle (native): a declared 7 in %s', (mode) => {
  const at = (text: number, primary?: string) => createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} });
  const worst = (on: ReturnType<typeof createUiTheme>, variant: (typeof VARIANTS)[number], color: 'primary' | (typeof COLORS)[number]) => {
    const { frame, ink } = togglePaint(on, { variant, color, selected: true, disabled: false });
    const { default: page, paper } = on.palette.background;
    const main = tintOf(togglePalette(on, color));
    const grounds = variant === 'soft' ? [page, paper].map((surface) => blend(surface, main, 0.2)) : [String(frame.backgroundColor)];
    return Math.min(...grounds.map((ground) => getContrastRatio(inkOn(ink, ground), ground)));
  };

  it.each([undefined, '#0E9F6E', '#D42B1F', '#1565C0'])('holds it on a selected primary, %s', (primary) => {
    for (const variant of VARIANTS) expect(worst(at(7, primary), variant, 'primary'), variant).toBeGreaterThanOrEqual(7);
  });

  it.each(COLORS)('holds it on a selected soft %s, and takes the best ink a stock fill allows', (color) => {
    const on = at(7);
    expect(worst(on, 'soft', color)).toBeGreaterThanOrEqual(7);
    const { main } = togglePalette(on, color);
    const best = Math.min(7, Math.max(getContrastRatio('#fff', main), getContrastRatio('#000', main)));
    for (const variant of ['default', 'outline'] as const) expect(worst(on, variant, color), variant).toBeGreaterThanOrEqual(best);
  });

  it.each([4.5, 7])('chooses the ink of a selected translucent brand on what it paints, at %s', (text) => {
    const seed = 'rgba(21,101,192,.6)';
    const on = createUiTheme({ mode, contrast: { text }, palette: { primary: seed, secondary: seed } });
    const { default: page, paper } = on.palette.background;
    for (const color of ['primary', 'secondary'] as const) {
      const { frame, ink } = togglePaint(on, { variant: 'default', color, selected: true, disabled: false });
      for (const surface of [page, paper]) {
        const ground = inkOn(String(frame.backgroundColor), surface);
        expect(getContrastRatio(inkOn(ink, ground), ground), color).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
