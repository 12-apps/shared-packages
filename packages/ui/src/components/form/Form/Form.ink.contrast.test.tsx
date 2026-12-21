import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getContrastRatio } from '../../../tokens/color';

import { FormLabel, FormMessage } from './Form';
import { dialogPaper, errorTextInk } from './Form.ink';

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
      expect(getContrastRatio(theme.palette.error.main, dialogPaper(theme))).toBeLessThan(4.5);
      expect(getContrastRatio(errorTextInk(theme), dialogPaper(theme))).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(errorTextInk(theme), theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('keeps an ink that already reads there, and the light theme, as the palette has them', () => {
    const legible = createTheme({ palette: { mode: 'dark', error: { main: '#ffe0dc' } } });
    const light = createTheme();
    expect(errorTextInk(legible)).toBe('#ffe0dc');
    expect(errorTextInk(light)).toBe(light.palette.error.main);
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
