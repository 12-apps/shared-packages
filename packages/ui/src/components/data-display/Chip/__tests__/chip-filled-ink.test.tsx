/**
 * ONE INK ON A FILLED CHIP, AND IT HOLDS THE THEME'S RATIO (FUT-8028). MUI writes a
 * stock warning in white at 3.11 and a plain letter as the avatar in grey.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { alpha, getContrastRatio, hexToRgb } from '../../../../tokens/color';
import { filledPair } from '../../../../tokens/hover-fill';
import { createUiTheme } from '../../../../tokens/theme';
import { Chip } from '../Chip';
import type { ChipColor } from '../Chip.types';

const css = (color: string): string => (color.startsWith('#') ? hexToRgb(color) : color);

const show = (mode: 'light' | 'dark', color: ChipColor) => {
  const own = createUiTheme({ mode });
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(own))}>
      <Chip label="Etiqueta" color={color} avatar={<span data-testid="letter">A</span>} deletable onDelete={() => undefined} onClick={() => undefined} />
    </ThemeProvider>,
  );
  const chip = screen.getByTestId('chip');
  const colorOf = (selector: string) => getComputedStyle(chip.querySelector(selector) as Element).color;
  return { own, chip, colorOf };
};

describe('the one ink of a filled chip', () => {
  it.each([
    ['light', 'warning'],
    ['light', 'info'],
    ['dark', 'danger'],
  ] as const)('%s %s holds the declared ratio', (mode, color) => {
    const { own, chip, colorOf } = show(mode, color);
    const ink = filledPair(own.palette[color], own.contrast.text).ink;
    const { color: painted, backgroundColor } = getComputedStyle(chip);
    expect(getContrastRatio(painted, backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(painted).toBe(css(ink));
    expect(colorOf('.MuiChip-avatar')).toBe(css(ink));
    expect(colorOf('.MuiChip-deleteIcon')).toBe(alpha(ink, 0.7));
  });

  it.each(['primary', 'secondary', 'success', 'danger'] as const)('a light %s one already holds, and keeps the role\'s ink', (color) => {
    const { own, chip, colorOf } = show('light', color);
    const role = own.palette[color];
    expect(getComputedStyle(chip).color).toBe(css(role.contrastText));
    expect(colorOf('.MuiChip-avatar')).toBe(css(role.contrastText));
  });
});
