import { describe, expect, it } from 'vitest';

import { createTheme, darken } from '@12-apps/ui/mui/styles';
import { createUiTheme, holdContrast } from '@12-apps/ui/tokens';

import { severityInk } from '../react/attention-button';

const ENDS = { white: '#fff', black: '#000' };

/** A host's theme with this amber: the ink is the one the theme chose for `warning`. */
function hostTheme(mode: 'light' | 'dark', warning: string) {
  const role = createUiTheme({ mode, palette: { warning } }).palette.warning;
  const { main, contrastText, dark, light } = role;
  return createTheme({ palette: { mode, warning: { main, contrastText, dark, light } } });
}

/** An ink the hold leaves alone reads at that ratio on that fill. */
const reads = (ink: string, fill: string): boolean => holdContrast(ink, [fill], 4.5, ENDS) === ink;

describe('the ink on the attention button', () => {
  const themes = (['light', 'dark'] as const).flatMap((mode) =>
    ['#D97706', '#ED6C02', '#F59E0B', '#8A6508'].map((warning) => ({ mode, warning })),
  );

  it.each(themes)('reads on the deeper fill of a spent wait, $mode, $warning', ({ mode, warning }) => {
    const theme = hostTheme(mode, warning);
    expect(reads(severityInk(theme, 'spent'), darken(theme.palette.warning.main, 0.22))).toBe(true);
  });

  it.each(themes)('is the theme’s own on the plain fill of a late one, $mode, $warning', ({ mode, warning }) => {
    const theme = hostTheme(mode, warning);
    expect(severityInk(theme, 'late')).toBe(theme.palette.warning.contrastText);
  });
});
