import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { decomposeColor } from '../../../tokens/color';

import { FormLabel, FormMessage } from './Form';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { dialogPaper } from '../../../tokens/dialog-paper';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { errorTextInk } from './Form.ink';

/** MUI's own dark theme, and a store's night palette whose red read 3.13:1 on a dialog. */
const DARK = {
  default: createTheme({ palette: { mode: 'dark' } }),
  branded: createTheme({
    palette: { mode: 'dark', background: { paper: '#283127' }, error: { main: '#DF8D81' } },
  }),
};

describe('the error ink of a form label and message (FUT-7907)', () => {
  for (const [name, theme] of Object.entries(DARK)) {
    it(`reads at AA on a dark dialog, and on the flat paper, with the ${name} palette`, () => {
      expect(exactSeen(theme.palette.error.main, dialogPaper(theme))).toBeLessThan(4.5);
      expect(exactSeen(errorTextInk(theme), dialogPaper(theme))).toBeGreaterThanOrEqual(4.5);
      expect(exactSeen(errorTextInk(theme), theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    });
  }

  describe.each(['#6366F1', '#F8D7A8', '#1B263B', '#00C853'])('with the palette solved from %s', (primary) => {
    it.each([
      ['light', 4.5],
      ['light', 7],
      ['dark', 4.5],
      ['dark', 7],
    ] as const)('reads on the dialog and the card, %s, text at %s', (mode, text) => {
      const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }) })));
      for (const ground of [dialogPaper(theme), theme.palette.background.paper]) {
        expect(exactSeen(errorTextInk(theme), ground)).toBeGreaterThanOrEqual(text);
      }
    });
  });

  it('keeps an ink that already reads there, and the light theme, as the palette has them', () => {
    const legible = createTheme({ palette: { mode: 'dark', error: { main: '#ffe0dc' } } });
    const light = createTheme();
    expect(errorTextInk(legible)).toBe('#ffe0dc');
    expect(errorTextInk(light)).toBe(light.palette.error.main);
  });

  /** Contrast from unrounded luminance: the shared helper keeps three decimals. */
  function exactContrast(a: string, b: string): number {
    const [x, y] = [a, b].map((color) => {
      const [r, g, bl] = decomposeColor(color).values.map((value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (bl ?? 0) + 0.05;
    });
    return Math.max(x ?? 0, y ?? 0) / Math.min(x ?? 1, y ?? 1);
  }

  it('does not stop a rounding short of AA', () => {
    const theme = createTheme({
      palette: { mode: 'dark', background: { paper: '#060606' }, error: { main: '#db6868' } },
    });
    expect(exactContrast(errorTextInk(theme), dialogPaper(theme))).toBeGreaterThanOrEqual(4.5);
  });

  for (const paper of ['var(--paper)', 'black', 'oklch(0.3 0 0)']) {
    it(`falls back to the palette, and still renders, on a paper it cannot measure: ${paper}`, () => {
      const theme = createTheme({ palette: { mode: 'dark', background: { paper } } });
      render(
        <ThemeProvider theme={theme}>
          <FormLabel htmlFor="mail">E-mail</FormLabel>
          <FormMessage error>Informe um e-mail válido</FormMessage>
        </ThemeProvider>,
      );
      expect(screen.getByText('E-mail')).toBeTruthy();
      expect(errorTextInk(theme)).toBe(theme.palette.error.main);
    });
  }

  it('writes the required mark with it', () => {
    render(
      <ThemeProvider theme={DARK.branded}>
        <FormLabel htmlFor="mail" required dataTestId="required-label">
          E-mail
        </FormLabel>
      </ThemeProvider>,
    );
    const name = screen.getByTestId('required-label').className.split(' ').at(-1) ?? '';
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
    const mark = rules.find((rule) => rule.cssText.includes(`${name}::after`));
    expect(mark?.cssText).toContain(errorTextInk(DARK.branded));
  });

  it('draws both parts with it', () => {
    render(
      <ThemeProvider theme={DARK.branded}>
        <FormLabel htmlFor="mail" error dataTestId="label">
          E-mail
        </FormLabel>
        <FormMessage error dataTestId="message">
          Informe um e-mail válido
        </FormMessage>
      </ThemeProvider>,
    );
    const ink = errorTextInk(DARK.branded);
    expect(getComputedStyle(screen.getByTestId('label')).color).toBe(ink);
    expect(getComputedStyle(screen.getByTestId('message')).color).toBe(ink);
  });
});
