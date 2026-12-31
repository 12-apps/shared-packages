/** `drawnColor` reads the ink a browser paints: `currentColor` is the parent's own ink, a poor one included. */
import { createTheme, ThemeProvider } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { exactSeen } from '../../../tokens/__tests__/measure';
import { drawnColor } from './drawn-color';

it.each([['#eeeeee', false], ['#222222', true]] as const)('reads %s through the currentColor of the input', (ink, readable) => {
  const theme = createTheme({ components: { MuiInputBase: { styleOverrides: { root: { '&&': { color: ink } } } } } });
  render(<ThemeProvider theme={theme}><TextField label="Street" /></ThemeProvider>);
  const drawn = drawnColor(screen.getByLabelText('Street'));
  expect(drawn).toBe(ink);
  expect(exactSeen(drawn, '#ffffff') >= 4.5).toBe(readable);
});
