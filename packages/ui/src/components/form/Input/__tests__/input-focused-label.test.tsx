/**
 * THE FOCUSED LABEL (FUT-8240). MUI paints it in `primary.main`, a fill: the package's own indigo reads 4.47:1 as a
 * word on white. It reads the theme's `primary.ink`, so it holds the contrast that theme declares.
 */
import { ThemeProvider, createTheme, rgbToHex } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import type { InputProps } from '../Input.types';
import { drawnColor } from '../../__tests__/drawn-color';
import { Input } from '../Input';
import { Input as OutlinedInput } from '../outlined';

const PRIMARIES = ['#6366F1', '#818CF8', '#F8D7A8', '#1B263B', '#00C853'];
const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [4.5, 7].flatMap((text) => PRIMARIES.map((primary) => ({ mode, text, primary }))),
);

function labelInk(Field: typeof Input, theme: ReturnType<typeof createUiTheme>, props: Partial<InputProps> = {}, focus = true): string {
  const { container } = render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
      <Field data-testid="f" label="Street" {...props} />
    </ThemeProvider>,
  );
  if (focus) fireEvent.focusIn(screen.getByTestId('f'));
  const label = container.querySelector('label') as HTMLElement;
  expect(label.classList.contains('Mui-focused')).toBe(focus);
  return drawnColor(label);
}

describe.each([
  ['generic', Input],
  ['outlined', OutlinedInput as typeof Input],
] as const)('the focused label of Input (%s entry)', (_name, Field) => {
  it.each(CASES)('reads at $text on the $mode page with $primary', ({ mode, text, primary }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: { primary } });
    const ink = labelInk(Field, theme);
    expect(ink).toBe(rgbToHex(theme.palette.primary.ink ?? '').toLowerCase());
    expect(exactSeen(ink, theme.palette.background.paper)).toBeGreaterThanOrEqual(text);
  });

  it('gives way to error and to the warning tone', () => {
    const theme = createUiTheme();
    const { danger, warning } = theme.palette;
    const hex = (color = '') => rgbToHex(color).toLowerCase();
    expect(labelInk(Field, theme, { error: true })).toBe(hex(danger.main));
    cleanup();
    expect([hex(warning.main), hex(warning.ink)]).toContain(labelInk(Field, theme, { tone: 'warning' }));
  });
});

it('keeps the host primary where a bare MUI theme states no ink', () => {
  render(
    <ThemeProvider theme={createTheme({ palette: { primary: { main: '#123456' } } })}>
      <Input data-testid="f" label="Street" />
    </ThemeProvider>,
  );
  fireEvent.focusIn(screen.getByTestId('f'));
  expect(drawnColor(screen.getByText('Street', { selector: 'label' }))).toBe('#123456');
});
