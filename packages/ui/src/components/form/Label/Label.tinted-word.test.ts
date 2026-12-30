import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { type LabelStyleFlags, labelStyles } from './Label.styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';

const FLAGS: LabelStyleFlags = {
  variant: 'filled',
  size: 'md',
  color: 'primary',
  weight: 'regular',
  transform: 'none',
  align: 'left',
  error: false,
  disabled: false,
  glow: false,
  pulse: false,
  ripple: false,
  srOnly: false,
  nowrap: false,
  truncate: false,
  clickable: true,
};
const COLOURS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const;
const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => [true, false].map((solved) => ({ mode, text, solved }))));

interface Painted {
  color: string;
  backgroundColor: string;
}

/** What a label draws at rest and under the pointer. */
const looks = (theme: Theme, flags: Partial<LabelStyleFlags>): Painted[] => {
  const rest = labelStyles(theme, { ...FLAGS, ...flags }) as unknown as Painted & { '&:hover': Painted };
  return [{ ...rest, backgroundColor: rest.backgroundColor ?? 'rgba(0, 0, 0, 0)' }, { ...rest, ...rest['&:hover'] }];
};

describe.each(CASES)('the word of a label on its own tint, $mode, text at $text, solved $solved', ({ mode, text, solved }) => {
  const brand = { primary: '#6366f1', secondary: '#8b5cf6' };
  const contrast = { text };
  const theme = createTheme(
    muiThemeOptionsFrom(createUiTheme(solved ? { brandPalette: solveBrandPalette({ ...brand, mode, contrast }) } : { mode, contrast, palette: brand })),
  );
  const { paper, default: page } = theme.palette.background;

  it.each(COLOURS)('reads at the number of the theme in %s, filled and outlined, at rest and under the pointer', (color) => {
    for (const flags of [{ color }, { color, error: true }, { color, variant: 'outlined' as const }]) {
      for (const { color: word, backgroundColor } of looks(theme, flags)) {
        for (const ground of paintedOver([backgroundColor], [paper, page])) expect(exactSeen(word, ground)).toBeGreaterThanOrEqual(text);
      }
    }
  });
});
