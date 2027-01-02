import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { HeaderButton } from './HeaderButton';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { inkOn } from '../../../tokens/hold-contrast';
import { inheritFill } from '../../../tokens/inherit-fill';
import { pageGrounds } from '../../../tokens/page-grounds';
import { createUiTheme } from '../../../tokens/theme';
import { expectsARing } from '../Button/__tests__/focus-ring';
import { CLICKED, heldReads, paintedIn, REST, TAPPED, TOUCHED } from '../Button/__tests__/press-css';

/** An `inherit` HeaderButton is written in the page's own ink, on the grey MUI paints or on the page: it is read in every state (FUT-8231). */

afterEach(cleanup);

const VARIANTS = ['contained', 'outlined', 'text'] as const;
const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => VARIANTS.map((variant) => ({ mode, text, variant }))));
const themeOf = ({ mode, text }: Pick<(typeof CASES)[number], 'mode' | 'text'>) => createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text } })));

const draw = (theme: ReturnType<typeof themeOf>, variant: (typeof VARIANTS)[number]): HTMLElement => {
  render(<ThemeProvider theme={theme}><HeaderButton text="Nova mesa" icon={null} color="inherit" variant={variant} /></ThemeProvider>);
  return screen.getByRole('button');
};

describe.each(CASES)('an inherit HeaderButton, $variant, $mode at $text', ({ variant, ...page }) => {
  it('keeps its word under a finger and a mouse, and after a tap', () => {
    const theme = themeOf(page);
    const button = draw(theme, variant);
    const inked = (state: typeof REST) => {
      const painted = paintedIn(button, state);
      return painted.ink === 'inherit' ? { ...painted, ink: theme.palette.text.primary, ...(painted.ripple === 'inherit' && { ripple: theme.palette.text.primary }) } : painted;
    };
    const reads = [inked(TOUCHED), inked(CLICKED), { ...inked(TAPPED), ripple: 'transparent' }].map((held) => heldReads(held, pageGrounds(theme)));
    expect(Math.min(...reads), reads.map((read) => read.toFixed(2)).join(' | ')).toBeGreaterThanOrEqual(page.text);
  });

  it('rings under the keyboard, and paints no pulsate of its ink', async () => {
    await expectsARing(draw(themeOf(page), variant));
  });
});

it.each(['light', 'dark'] as const)('a contained one is as it rests after a tap, where no pointer hovers, %s', (mode) => {
  const theme = themeOf({ mode, text: 7 });
  const button = draw(theme, 'contained');
  expect(paintedIn(button, TAPPED).fill).toBe(paintedIn(button, REST).fill);
});

/** The resting step is too near the word at 7 and moves; the one under a mouse reads and stays. */
const NEAR_GREYS = { light: { 300: '#8a8a8a', A100: '#d0d0d0' }, dark: { 800: '#757575', 700: '#333333' } } as const;

it.each(['light', 'dark'] as const)('a contained one paints its moved grey at rest, under a mouse and after a tap, %s', (mode) => {
  const theme = createTheme({ ...themeOf({ mode, text: 7 }), palette: { mode, grey: NEAR_GREYS[mode] } });
  const button = draw(theme, 'contained');
  const [rest, hover] = [inheritFill(theme, false), inheritFill(theme, true)];
  expect(Object.values(NEAR_GREYS[mode])).not.toContain(rest);
  const painted = [REST, { matches: { '': 0, ':hover': 1 }, media: 'hover: hover' }, TAPPED].map((state) => inkOn(paintedIn(button, state).fill, '#fff'));
  expect(painted).toEqual([rest, hover, rest].map((fill) => inkOn(fill, '#fff')));
  expect(rest).not.toBe(hover);
});

it.each([['primary', 1], ['error', 1], ['inherit', 0]] as const)('only an inherit one gives up the focus ripple of MUI: %s', async (color, pulses) => {
  render(<ThemeProvider theme={themeOf({ mode: 'light', text: 4.5 })}><HeaderButton text="Nova mesa" icon={null} color={color} /></ThemeProvider>);
  const button = screen.getByRole('button');
  act(() => HTMLElement.prototype.focus.call(button));
  await waitFor(() => expect(button).toHaveClass('Mui-focusVisible'));
  await waitFor(() => expect(button.querySelectorAll('.MuiTouchRipple-ripplePulsate')).toHaveLength(pulses));
});
