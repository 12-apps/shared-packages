/** `drawnColor` reads the ink a browser paints: `currentColor` is the parent's own ink, a poor one included. */
import { createTheme, ThemeProvider } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { exactSeen } from '../../../tokens/__tests__/measure';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { drawnColor } from './drawn-color';

/** Each case starts on an empty page: a rule left by an earlier one is read again by every later one. */
afterEach(clearStyles);

it.each([['#eeeeee', false], ['#222222', true]] as const)('reads %s through the currentColor of the input', (ink, readable) => {
  const theme = createTheme({ components: { MuiInputBase: { styleOverrides: { root: { '&&': { color: ink } } } } } });
  render(<ThemeProvider theme={theme}><TextField label="Street" /></ThemeProvider>, { wrapper: FreshStyles });
  const drawn = drawnColor(screen.getByLabelText('Street'));
  expect(drawn).toBe(ink);
  expect(exactSeen(drawn, '#ffffff') >= 4.5).toBe(readable);
});
