import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { Text, type View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HeaderButton, headerButtonInk } from './HeaderButton.native';
import { HEADER_CONTROL } from './HeaderButton.metrics';
import * as entry from './index.native';
import { buttonPalette } from '../Button/Button.metrics';
import { Button, paintFor } from '../Button/Button.native';
import { Icon } from '../../../icons/Icon.native';
import Add from '../../../icons/glyphs/Add';
import type { InlineLevel } from '../../../platform/inline-level';
import { Text as UiText } from '../../typography/Text/Text.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';

const theme = createUiTheme();
const icon = <Text testID="glyph">g</Text>;

const atWidth = (width: number): void => {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
};

const button = (): HTMLElement => screen.getByRole('button', { name: 'Voltar' });
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
/** A theme colour as jsdom reports it on an element. */
const painted = (colour: string): string => {
  const probe = document.createElement('i');
  probe.style.color = colour;
  return window.getComputedStyle(probe).color;
};

const fillOf = (id: string): string => screen.getByTestId(id).querySelector('path')?.getAttribute('fill') ?? '';
const LOOKS = (['light', 'dark'] as const).flatMap((mode) =>
  (['contained', 'outlined', 'text'] as const).flatMap((variant) =>
    (['primary', 'secondary', 'success', 'error', 'info', 'warning', 'inherit'] as const).map(
      (color) => [mode, variant, color] as const,
    ),
  ),
);

describe('HeaderButton (native)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([320, 390, theme.breakpoints.md - 1])('draws the icon alone at %i and keeps its name', (width) => {
    atWidth(width);
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(screen.getByTestId('glyph')).toBeInTheDocument();
    expect(screen.queryAllByText('Voltar')).toHaveLength(0);
    expect(button()).toBeInTheDocument();
  });

  // Also the type test: `tsconfig.native.test.json` compiles this call.
  it("ignores the web's data-panel-dismiss", () => {
    atWidth(390);
    render(<HeaderButton text="Voltar" icon={icon} data-panel-dismiss />);
    expect(button()).not.toHaveAttribute('data-panel-dismiss');
  });

  it('draws the label from the md breakpoint up', () => {
    atWidth(theme.breakpoints.md);
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(screen.getByText('Voltar')).toBeInTheDocument();
    expect(button()).toBeInTheDocument();
  });

  it('keeps a touch target of at least 40', () => {
    atWidth(320);
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(Number.parseFloat(styleOf(button()).minWidth)).toBeGreaterThanOrEqual(40);
    expect(Number.parseFloat(styleOf(button()).minHeight)).toBeGreaterThanOrEqual(40);
  });

  it('draws the header-control token on the narrowest phones: 40', () => {
    atWidth(320);
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(Number.parseFloat(styleOf(button()).minHeight)).toBe(HEADER_CONTROL.xxs.size);
    expect(Number.parseFloat(styleOf(button()).minWidth)).toBe(HEADER_CONTROL.xxs.size);
  });

  it('keeps its 40 floor above xxs, where the token says 44 (a known divergence, FUT-8746)', () => {
    atWidth(390);
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(Number.parseFloat(styleOf(button()).minHeight)).toBe(40);
    expect(Number.parseFloat(styleOf(button()).minWidth)).toBe(40);
  });

  it('exports the header-control token from the native entry', () => {
    expect(entry.HEADER_CONTROL).toBe(HEADER_CONTROL);
    expect(entry.headerControlAt(320)).toEqual({ size: 40, glyph: 20 });
    expect(entry.headerControlAt(390)).toEqual({ size: 44, glyph: 22 });
    expect(entry.HEADER_CONTROL_XXS_MAX_WIDTH).toBe(374);
  });

  it('presses, carries its test id, and is held when disabled', () => {
    atWidth(320);
    const onClick = vi.fn();
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} onClick={onClick} dataTestId="back" />);
    fireEvent.click(screen.getByTestId('back'));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<HeaderButton text="Voltar" icon={icon} onClick={onClick} dataTestId="back" disabled />);
    fireEvent.click(screen.getByTestId('back'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('back')).toHaveAttribute('aria-disabled', 'true');
  });

  it('paints contained primary by default and maps error onto danger', () => {
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} />);
    const primary = styleOf(button()).backgroundColor;
    expect(primary).not.toBe('rgba(0, 0, 0, 0)');

    rerender(<HeaderButton text="Voltar" icon={icon} color="error" />);
    expect(styleOf(button()).backgroundColor).not.toBe(primary);
  });

  it.each([
    ['primary', 'primary'],
    ['secondary', 'secondary'],
    ['success', 'success'],
    ['error', 'danger'],
    ['info', 'info'],
    ['warning', 'warning'],
  ] as const)('fills a %s button as the %s Button', (color, house) => {
    render(
      <>
        <HeaderButton text="Voltar" icon={icon} color={color} />
        <Button color={house}>Outro</Button>
      </>,
    );

    expect(styleOf(button()).backgroundColor).toBe(styleOf(screen.getByRole('button', { name: 'Outro' })).backgroundColor);
  });

  it('keeps the 40 target where the theme’s fields are shorter', () => {
    atWidth(320);
    render(
      <UiProvider theme={{ fieldHeight: 1.75 }}>
        <HeaderButton text="Voltar" icon={icon} />
      </UiProvider>,
    );

    expect(Number.parseFloat(styleOf(button()).minHeight)).toBe(40);
    expect(Number.parseFloat(styleOf(button()).minWidth)).toBe(40);
  });

  it('draws outlined with a border and text without one', () => {
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} variant="outlined" />);
    expect(Number.parseFloat(styleOf(button()).borderTopWidth)).toBeGreaterThan(0);

    rerender(<HeaderButton text="Voltar" icon={icon} variant="text" />);
    expect(Number.parseFloat(styleOf(button()).borderTopWidth) || 0).toBe(0);
  });

  it.each(['light', 'dark'] as const)('writes an inherited label in the page ink (%s)', (mode) => {
    atWidth(1200);
    render(
      <UiProvider theme={{ mode }}>
        <HeaderButton text="Voltar" icon={icon} variant="text" color="inherit" />
      </UiProvider>,
    );

    expect(styleOf(screen.getByText('Voltar')).color).toBe(painted(createUiTheme({ mode }).palette.text.primary));
  });

  it('greys an inherited label when disabled', () => {
    atWidth(1200);
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} variant="text" color="inherit" />);
    const ink = styleOf(screen.getByText('Voltar')).color;

    rerender(<HeaderButton text="Voltar" icon={icon} variant="text" color="inherit" disabled />);
    expect(styleOf(screen.getByText('Voltar')).color).not.toBe(ink);
  });

  it('fades the icon of a disabled button, which may be all it draws', () => {
    atWidth(320);
    const faded = (): boolean => screen.getByTestId('glyph').closest('[style*="opacity: 0.38"]') !== null;
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} />);
    expect(faded()).toBe(false);

    rerender(<HeaderButton text="Voltar" icon={icon} disabled />);
    expect(faded()).toBe(true);
  });

  it.each(['sm', 'md', 'lg'] as const)('hides the label below %s and shows it from there', (collapseBelow) => {
    atWidth(theme.breakpoints[collapseBelow] - 1);
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} collapseBelow={collapseBelow} />);
    expect(screen.queryAllByText('Voltar')).toHaveLength(0);

    atWidth(theme.breakpoints[collapseBelow]);
    rerender(<HeaderButton text="Voltar" icon={icon} collapseBelow={collapseBelow} />);
    expect(screen.getByText('Voltar')).toBeInTheDocument();
  });

  it.each([320, 1200])('keeps the trailing icon at %i, after what comes before it', (width) => {
    atWidth(width);
    render(<HeaderButton text="Voltar" icon={icon} endIcon={<Text testID="chevron">v</Text>} />);

    expect(button().textContent).toBe(width === 320 ? 'gv' : 'gVoltarv');
  });

  it('fades the trailing icon of a disabled button', () => {
    atWidth(320);
    const faded = (): boolean => screen.getByTestId('chevron').closest('[style*="opacity: 0.38"]') !== null;
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} endIcon={<Text testID="chevron">v</Text>} />);
    expect(faded()).toBe(false);

    rerender(<HeaderButton text="Voltar" icon={icon} endIcon={<Text testID="chevron">v</Text>} disabled />);
    expect(faded()).toBe(true);
  });

  it.each([
    ['a string', '+', '+'],
    ['a number', 0, '0'],
    ['a fragment', <>{'+'}{1}</>, '+1'],
    ['a mix', <>+<Text testID="dot">.</Text></>, '+'],
  ])('writes %s given as either icon in a Text, in the ink of the button', (_, words, run) => {
    atWidth(320);
    const look = { variant: 'outlined', color: 'error' } as const;
    const raw = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<HeaderButton text="Voltar" icon={words} endIcon={words} {...look} />);

    const runs = screen.getAllByText(run);
    expect(runs).toHaveLength(2);
    for (const node of runs) expect(styleOf(node).color).toBe(painted(headerButtonInk(theme, look)));
    expect(raw).not.toHaveBeenCalled();
  });

  it.each([false, null, ''])('draws no cell for the empty trailing icon %j', (empty) => {
    atWidth(320);
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} />);
    const markup = button().innerHTML;
    rerender(<HeaderButton text="Voltar" icon={icon} endIcon={empty} />);
    expect(button().innerHTML).toBe(markup);
  });

  it('writes a word icon of a disabled button in the page ink, faded once', () => {
    atWidth(320);
    render(<HeaderButton text="Voltar" icon="+" disabled />);
    const word = screen.getByText('+');
    expect(styleOf(word).color).toBe(painted(headerButtonInk(theme, { disabled: true })));
    expect(styleOf(word).color).not.toBe(painted(headerButtonInk(theme, {})));
    expect(word.closest('[style*="opacity: 0.38"]')).not.toBeNull();
  });

  it.each(LOOKS)('draws a house icon in the ink of its label: %s %s %s', (mode, variant, color) => {
    atWidth(1200);
    render(
      <UiProvider theme={{ mode }}>
        <HeaderButton
          text="Voltar"
          icon={<Icon glyph={Add} testID="lead" />}
          endIcon={<><Icon glyph={Add} testID="end" /></>}
          variant={variant}
          color={color}
        />
      </UiProvider>,
    );
    const label = styleOf(screen.getByText('Voltar')).color;
    expect([fillOf('lead'), fillOf('end')].map(painted)).toEqual([label, label]);
    const { paper } = createUiTheme({ mode }).palette.background;
    const ground = variant === 'contained' ? styleOf(button()).backgroundColor : paper;
    expect(getContrastRatio(label, ground)).toBeGreaterThanOrEqual(3);
  });

  it.each(['light', 'dark'] as const)('draws the house icons of a disabled %s button in the page ink, faded once', (mode) => {
    atWidth(320);
    const at = (disabled: boolean) => (
      <UiProvider theme={{ mode }}>
        <HeaderButton
          text="Voltar"
          icon={<Icon glyph={Add} testID="lead" />}
          endIcon={<Icon glyph={Add} testID="end" />}
          color="warning"
          disabled={disabled}
        />
      </UiProvider>
    );
    const { rerender } = render(at(false));
    const drawn = ['lead', 'end'].map((id) => screen.getByTestId(id));
    rerender(at(true));
    ['lead', 'end'].forEach((id, index) => {
      expect(screen.getByTestId(id)).toBe(drawn[index]);
      expect(fillOf(id)).toBe(createUiTheme({ mode }).palette.text.primary);
      expect(screen.getByTestId(id).closest('[style*="opacity: 0.38"]')).not.toBeNull();
    });
  });

  it('leaves an icon the colour it carries', () => {
    render(
      <HeaderButton
        text="Voltar"
        icon={<Icon glyph={Add} testID="lead" color="#123456" />}
        endIcon={<Icon glyph={Add} testID="end" color="#654321" />}
      />,
    );
    expect([fillOf('lead'), fillOf('end')]).toEqual(['#123456', '#654321']);
  });

  it('keeps the icon mounted when it turns disabled', () => {
    atWidth(320);
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} />);
    const glyph = screen.getByTestId('glyph');
    rerender(<HeaderButton text="Voltar" icon={icon} disabled />);
    expect(screen.getByTestId('glyph')).toBe(glyph);
  });

  it('says what it opens and whether it is open', () => {
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} aria-haspopup="menu" aria-expanded={false} />);
    expect(button()).toHaveAttribute('aria-haspopup', 'menu');
    expect(button()).toHaveAttribute('aria-expanded', 'false');

    rerender(<HeaderButton text="Voltar" icon={icon} aria-haspopup="menu" aria-expanded />);
    expect(button()).toHaveAttribute('aria-expanded', 'true');

    rerender(<HeaderButton text="Voltar" icon={icon} />);
    expect(button()).not.toHaveAttribute('aria-haspopup');
    expect(button()).not.toHaveAttribute('aria-expanded');
  });

  it('passes its ref on to the button', () => {
    const ref = React.createRef<View>();
    const { unmount } = render(<HeaderButton ref={ref} text="Voltar" icon={icon} />);
    expect(ref.current).toBe(button());

    unmount();
    expect(ref.current).toBeNull();
  });

  it.each([
    ['contained', 'primary'],
    ['outlined', 'error'],
    ['text', 'secondary'],
    ['text', 'inherit'],
  ] as const)('answers the ink a %s %s label is written in', (variant, color) => {
    atWidth(1200);
    render(<HeaderButton text="Voltar" icon={icon} variant={variant} color={color} />);
    expect(styleOf(screen.getByText('Voltar')).color).toBe(painted(headerButtonInk(theme, { variant, color })));
  });

  it('shares its line', () => {
    expect((HeaderButton as InlineLevel).inlineLevel).toBe(true);
  });
});

/** A glyph written as a word: `ink="onFill"` is calculated on what the button paints (FUT-8230). */
describe('HeaderButton (native): a word for a glyph', () => {
  const dark = createUiTheme({ palette: { primary: '#1c2b4a' } });
  const plus = <UiText color="primary" ink="onFill" dataTestId="plus">+</UiText>;
  const inkIn = (props: Partial<React.ComponentProps<typeof HeaderButton>>, on = dark): string => {
    const view = render(<UiProvider theme={on}><HeaderButton text="Voltar" icon={plus} {...props} /></UiProvider>);
    const { color } = styleOf(screen.getByTestId('plus'));
    view.unmount();
    return color;
  };

  it('keeps the ink the brand typed for its fill on a contained button, and reads on the page elsewhere', () => {
    const typed = painted(dark.palette.primary.contrastText);
    expect(inkIn({})).toBe(typed);
    expect(inkIn({ icon: undefined, endIcon: plus })).toBe(typed);
    for (const props of [{ variant: 'outlined' }, { variant: 'text' }, { disabled: true }] as const) expect(inkIn(props), JSON.stringify(props)).not.toBe(typed);
  });

  it('reads on the fill of the role the button is drawn in, not on the primary one', () => {
    const pale = createUiTheme({ palette: { primary: '#1c2b4a', danger: '#f0c987' } });
    const words = { primary: <UiText color="primary" ink="onFill" dataTestId="plus">+</UiText>, danger: <UiText color="danger" ink="onFill" dataTestId="plus">+</UiText> };
    for (const icon of Object.values(words)) expect(exactSeen(inkIn({ color: 'error', icon }, pale), pale.palette.danger.main)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(LOOKS.filter(([, variant]) => variant === 'contained'))('reads on what the button paints at rest, pressed, and at rest again: %s %s %s', (mode, _, color) => {
    const theme = createUiTheme({ mode, palette: { danger: '#b3261e' } });
    const house = ({ error: 'danger', inherit: 'neutral' } as Partial<Record<string, ColorValue>>)[color] ?? (color as ColorValue);
    const { container, pressed } = paintFor(theme, 'solid', house, buttonPalette(theme, house), false);
    const glyph = <UiText color="danger" ink="onFill" dataTestId="plus">+</UiText>;
    const drawn = (disabled = false) => <UiProvider theme={theme}><HeaderButton text="Voltar" icon={glyph} color={color} disabled={disabled} /></UiProvider>;
    const { rerender } = render(drawn());
    const ink = () => styleOf(screen.getByTestId('plus')).color;
    const seen = ({ backgroundColor }: typeof container) => exactSeen(ink(), String(backgroundColor));
    const button = screen.getByRole('button');
    const rest = ink();
    expect(seen(container)).toBeGreaterThanOrEqual(4.5);
    fireEvent.keyDown(button, { key: 'Enter' });
    expect(seen(pressed)).toBeGreaterThanOrEqual(4.5);
    fireEvent.keyUp(button, { key: 'Enter' });
    expect(ink()).toBe(rest);
    // Switched off while held, it never hears the finger leave.
    fireEvent.keyDown(button, { key: 'Enter' });
    rerender(drawn(true));
    rerender(drawn());
    expect(ink()).toBe(rest);
  });
});

it.each((['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => (['contained', 'outlined', 'text'] as const).map((variant) => [mode, text, variant] as const))))(
  'keeps the word of an inherit button while a finger is on it: %s at %s, %s (FUT-8231)',
  (mode, text, variant) => {
    atWidth(1200);
    const page = { ...createUiTheme({ mode }), contrast: { text } };
    render(<UiProvider theme={page}><HeaderButton text="Voltar" icon={icon} variant={variant} color="inherit" /></UiProvider>);
    fireEvent.keyDown(button(), { key: 'Enter' });
    const { backgroundColor, boxShadow } = styleOf(button());
    expect(variant === 'contained' || boxShadow !== '', 'the press is drawn').toBe(true);
    const ink = styleOf(screen.getByText('Voltar')).color;
    const { background } = page.palette;
    for (const ground of [background.default, background.paper]) {
      const under = /^(?:transparent|rgba\(0, 0, 0, 0\)|)$/u.test(backgroundColor) ? ground : backgroundColor;
      expect(exactSeen(ink, under), `${ink} on ${under}`).toBeGreaterThanOrEqual(text);
    }
  },
);
