import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { HeaderButton } from './HeaderButton';
import { HEADER_CONTROL, HEADER_CONTROL_XXS_MAX_WIDTH } from './HeaderButton.metrics';
import { BUTTON_LINE_HEIGHT } from '../Button/Button.metrics';
import { Box } from '../../layout/Box/Box';
import { Text } from '../../typography/Text/Text';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inheritFill } from '../../../tokens/inherit-fill';
import { createUiTheme } from '../../../tokens/theme';

const icon = <span data-testid="glyph">g</span>;

describe('HeaderButton', () => {
  it('is named by its text and draws the icon and the label', () => {
    render(<HeaderButton text="Voltar" icon={icon} dataTestId="back" />);

    const button = screen.getByRole('button', { name: 'Voltar' });
    expect(button).toBe(screen.getByTestId('back'));
    expect(screen.getByTestId('glyph')).toBeInTheDocument();
    expect(screen.getByText('Voltar')).toBeInTheDocument();
  });

  it('presses, and does not when disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<HeaderButton text="Voltar" icon={icon} onClick={onClick} disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('defaults to a contained primary button and takes another', () => {
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} />);
    expect(screen.getByRole('button')).toHaveClass('MuiButton-contained', 'MuiButton-colorPrimary');

    rerender(<HeaderButton text="Voltar" icon={icon} variant="text" color="inherit" />);
    expect(screen.getByRole('button')).toHaveClass('MuiButton-text', 'MuiButton-colorInherit');
  });

  it('with its label (md and up) is the header-control size: one 16px line (28px) and 8px above and below, 44', () => {
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(screen.getByRole('button')).toHaveStyle({ paddingTop: '8px', paddingBottom: '8px', fontSize: '1rem' });
    expect(HEADER_CONTROL.size).toBe(8 + 16 * BUTTON_LINE_HEIGHT + 8);
  });

  it('below md shows only its icon, so from 375 to 899 px it stays 8 + icon + 8 (40) where the token says 44 (a known divergence, FUT-8746)', () => {
    render(<HeaderButton text="Voltar" icon={icon} />);

    // The label is hidden below the collapse breakpoint (md, 900px), so the height is the padding plus the icon slot.
    const css = [...document.querySelectorAll('style')].map((tag) => tag.textContent ?? '').join('\n');
    const label = [...screen.getByText('Voltar').classList].map((name) => `.${name}`);
    expect(label.some((cls) => css.includes(`${cls}{display:none;}`))).toBe(true);
    expect(label.some((cls) => css.includes(`@media (min-width:900px){${cls}{display:inline;}}`))).toBe(true);
    expect(screen.getByRole('button')).toHaveStyle({ paddingTop: '8px', paddingBottom: '8px' });
    // No rule of its own at the xxs rung (HEADER_CONTROL_XXS_MAX_WIDTH): the same padding on every width.
    expect(css).not.toContain(`max-width:${HEADER_CONTROL_XXS_MAX_WIDTH}`);
  });
});

/** A glyph written as a word: `ink="onFill"` is calculated on what the button paints (FUT-8230). */
describe('HeaderButton: a word for a glyph', () => {
  const theme = createTheme({ palette: { primary: { main: '#1c2b4a', contrastText: '#ffffff' } } });
  const plus = <Text color="primary" ink="onFill" dataTestId="plus">+</Text>;
  const inkIn = (props: Partial<React.ComponentProps<typeof HeaderButton>>, on: Theme = theme): string => {
    const view = render(<ThemeProvider theme={on}><HeaderButton text="Nova mesa" icon={plus} {...props} /></ThemeProvider>);
    const { color } = getComputedStyle(screen.getByTestId('plus'));
    view.unmount();
    return color;
  };

  it('keeps the ink the brand typed for its fill on a contained button, and reads on the page elsewhere', () => {
    expect(inkIn({})).toBe('rgb(255, 255, 255)');
    expect(inkIn({ icon: undefined, endIcon: plus })).toBe('rgb(255, 255, 255)');
    for (const props of [{ variant: 'outlined' }, { variant: 'text' }, { disabled: true }] as const) expect(inkIn(props), JSON.stringify(props)).not.toBe('rgb(255, 255, 255)');
  });

  it('reads on the fill of the role the button is drawn in, not on the primary one', () => {
    const pale = createTheme({ palette: { primary: theme.palette.primary, warning: { main: '#f0c987', contrastText: '#1a1a1a' } } });
    const words = { primary: <Text color="primary" ink="onFill" dataTestId="plus">+</Text>, warning: <Text color="warning" ink="onFill" dataTestId="plus">+</Text> };
    for (const icon of Object.values(words)) expect(exactSeen(inkIn({ color: 'warning', icon }, pale), pale.palette.warning.main)).toBeGreaterThanOrEqual(4.5);
  });

  const ROLES = ['primary', 'secondary', 'success', 'error', 'warning', 'info'] as const;
  describe.each(['light', 'dark'] as const)('hovered (%s)', (mode) => {
    const page = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    const glyph = (): string => getComputedStyle(screen.getByTestId('plus')).color;

    it.each(ROLES)('reads on what MUI paints under a pointer, no lower than the typed ink, and at rest again after: %s', (color) => {
      const { main, dark, contrastText } = page.palette[color];
      render(<ThemeProvider theme={page}><HeaderButton text="Nova mesa" icon={plus} color={color} /></ThemeProvider>);
      const button = screen.getByRole('button');
      const atRest = glyph();
      expect(exactSeen(atRest, main)).toBeGreaterThanOrEqual(4.5);
      fireEvent.mouseEnter(button);
      expect(exactSeen(glyph(), dark)).toBeGreaterThanOrEqual(Math.max(4.5, exactSeen(contrastText, dark)));
      fireEvent.mouseLeave(button);
      expect(glyph()).toBe(atRest);
    });
  });

  it.each(['light', 'dark'] as const)('calculates the glyph on the grey MUI paints for `inherit`, at rest and under a pointer, %s', (mode) => {
    for (const text of [4.5, 7]) {
      const page = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text } })));
      const view = render(<ThemeProvider theme={page}><HeaderButton text="Nova mesa" icon={plus} color="inherit" /></ThemeProvider>);
      expect(screen.getByRole('button')).toHaveStyle({ backgroundColor: inheritFill(page, false) });
      for (const hovered of [false, true]) expect(exactSeen(page.palette.text.primary, inheritFill(page, hovered)), `label, at ${text}`).toBeGreaterThanOrEqual(text);
      const reads = (hovered: boolean): number => exactSeen(getComputedStyle(screen.getByTestId('plus')).color, inheritFill(page, hovered));
      expect(reads(false), `rest, at ${text}`).toBeGreaterThanOrEqual(text);
      fireEvent.mouseEnter(screen.getByRole('button'));
      expect(reads(true), `hover, at ${text}`).toBeGreaterThanOrEqual(text);
      view.unmount();
    }
    expect([inheritFill(theme, false), inheritFill(theme, true)]).toEqual([theme.palette.grey[300], theme.palette.grey.A100]);
  });

  it('takes the stock steps of that grey where a hand-made theme leaves its own out', () => {
    const fills = (['light', 'dark'] as const).map((mode) => {
      const { palette, ...rest } = createTheme({ palette: { mode } });
      const bare = { ...rest, palette: { ...palette, grey: {} } } as unknown as Theme;
      return [inheritFill(bare, false), inheritFill(bare, true)];
    });
    expect(fills).toEqual([['#e0e0e0', '#f5f5f5'], ['#424242', '#616161']]);
  });

  it.each((['light', 'dark'] as const).flatMap((mode) => [[mode, undefined], [mode, 'inverse']] as const))('calculates every ink on that grey, and hands the page back to a paper laid on it, %s, in a Box %s', (mode, bg) => {
    const page = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 } })));
    const inks = (['primary', 'danger', 'neutral'] as const).flatMap((color) => (['onFill', 'onSolid'] as const).map((ink) => [color, ink] as const));
    const words = (at: string) => inks.map(([color, ink]) => <Text key={color + ink} color={color} ink={ink}>{`${color} ${ink} ${at}`}</Text>);
    const button = <HeaderButton text="Nova mesa" color="inherit" icon={<>{words('own')}<Box bg="paper">{words('paper')}</Box></>} />;
    render(<ThemeProvider theme={page}>{words('outside')}{bg ? <Box bg={bg}>{button}</Box> : button}</ThemeProvider>);
    const inkOf = (word: string): string => getComputedStyle(screen.getByText(word)).color;
    for (const [color, ink] of inks) {
      expect(exactSeen(inkOf(`${color} ${ink} own`), inheritFill(page, false)), `${color} ${ink}`).toBeGreaterThanOrEqual(7);
      expect(inkOf(`${color} ${ink} paper`), `${color} ${ink}`).toBe(inkOf(`${color} ${ink} outside`));
    }
  });

  it('keeps the ink of the fill at rest where the device hovers nothing, and after it was disabled under the pointer', () => {
    const page = createTheme(muiThemeOptionsFrom(createUiTheme()));
    const at = (disabled = false) => <ThemeProvider theme={page}><HeaderButton text="Nova mesa" icon={plus} disabled={disabled} /></ThemeProvider>;
    const glyph = (): string => getComputedStyle(screen.getByTestId('plus')).color;
    const { rerender } = render(at());
    const atRest = glyph();
    const media = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
    fireEvent.mouseEnter(screen.getByRole('button'));
    expect([glyph(), media.mock.calls]).toEqual([atRest, expect.arrayContaining([['(hover: hover)']])]);
    media.mockRestore();
    fireEvent.mouseLeave(screen.getByRole('button'));
    fireEvent.mouseEnter(screen.getByRole('button'));
    expect(glyph()).not.toBe(atRest);
    rerender(at(true));
    rerender(at());
    expect(glyph()).toBe(atRest);
  });

  it('reads on the button under a host theme with a palette of its own inside it', () => {
    const own = <ThemeProvider theme={(outer: Theme) => ({ ...outer, palette: { ...outer.palette, secondary: outer.palette.error } })}>{plus}</ThemeProvider>;
    expect(inkIn({ icon: own })).toBe('rgb(255, 255, 255)');
  });
});
