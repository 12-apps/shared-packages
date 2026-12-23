import { describe, expect, it } from 'vitest';

import { createTheme, darken } from '@12-apps/ui/mui/styles';
import { createUiTheme, getContrastRatio, themeContrast } from '@12-apps/ui/tokens';

import { severityFill, severityInk } from '../react/attention-button';

const MODES = ['light', 'dark'] as const;

/** A host's theme with this amber, held at this `contrast.text` or at the default. */
function hostTheme(mode: 'light' | 'dark', warning: string, text?: number) {
  const { palette, contrast } = createUiTheme({ mode, palette: { warning }, ...(text && { contrast: { text } }) });
  return createTheme({ contrast, palette: { mode, warning: { ...palette.warning } } });
}

/** The colour a `color-mix(in srgb, X 78%, black)` paints; any other fill is itself. */
const painted = (fill: string): string => {
  const mixed = /^color-mix\(in srgb, (.+) 78%, black\)$/.exec(fill);
  return mixed?.[1] ? darken(mixed[1], 0.22) : fill;
};

/** The ratio of an ink on a fill; MUI's soft dark ink is black at 87%, painted over the fill. */
const ratio = (ink: string, fill: string): number =>
  getContrastRatio(ink === 'rgba(0, 0, 0, 0.87)' ? darken(fill, 0.87) : ink, fill);

describe('the ink on the attention button', () => {
  const themes = MODES.flatMap((mode) =>
    ['#D97706', '#ed6c02', '#F59E0B', '#8A6408'].flatMap((warning) =>
      [undefined, 7].map((text) => ({ mode, warning, text })),
    ),
  );

  it.each(themes)('reads at the declared ratio on a spent wait, $mode, $warning, $text', ({ mode, warning, text }) => {
    const theme = hostTheme(mode, warning, text);
    const declared = themeContrast(theme).text;
    expect(declared).toBe(text ?? 4.5);
    expect(ratio(severityInk(theme, 'spent'), painted(severityFill(theme, 'spent')))).toBeGreaterThanOrEqual(declared);
  });

  it.each(themes)('is the theme’s own on a late one, $mode, $warning, $text', ({ mode, warning, text }) => {
    const theme = hostTheme(mode, warning, text);
    expect(severityInk(theme, 'late')).toBe(theme.palette.warning.contrastText);
  });

  it.each(themes.filter(({ text }) => text === undefined))(
    'keeps the approved step where it stands on the page, $mode, $warning',
    ({ mode, warning }) => {
      const theme = hostTheme(mode, warning);
      const { nonText } = themeContrast(theme);
      const step = `color-mix(in srgb, ${theme.palette.warning.main} 78%, black)`;
      const stands = (fill: string) => getContrastRatio(painted(fill), theme.palette.background.paper) >= nonText;
      expect(stands(severityFill(theme, 'spent'))).toBe(true);
      expect(severityFill(theme, 'spent') === step).toBe(stands(step));
    },
  );
});
