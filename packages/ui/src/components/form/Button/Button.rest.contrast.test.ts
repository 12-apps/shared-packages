/**
 * A BUTTON'S LABEL MAKES 4.5:1 AT REST, ON EVERY VARIANT AND COLOUR (FUT-4894).
 *
 * The hover (FUT-6356) and the outline at rest (FUT-6887) were already held at
 * AA; the solid fill at rest was not. With the default palette a solid label
 * read 3.11-4.47:1 in light (info, primary, secondary, warning: white on the
 * seed's `main`) and 3.68:1 in dark (white on the danger seed), and a host's
 * dark contained "Confirmar" read 4.49:1 (FUT-6837). This reads the rule the
 * Button emits at rest for each variant and colour, on the two default themes
 * and on a host palette whose `contrastText` misses AA on `main` by a hair,
 * and measures the label against what it is painted on, as the eye sees it.
 * Hovered states are measured by Button.hover.contrast.test.ts.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio, recomposeColor } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import type { UiThemeOptions } from '../../../tokens/theme';
import { inkOn } from './Button.hover';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const LABEL = 4.5;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const VARIANTS = ['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'] as const;
/** White on this `main` is 4.49:1: the host case FUT-6837 measured, one hair under AA. */
const HAIR = { main: '#6465f1', contrastText: '#ffffff' };
const THEMES: Array<[string, UiThemeOptions]> = [
  ['light', { mode: 'light' }],
  ['dark', { mode: 'dark' }],
  ['host dark (white on a main at 4.49:1)', { mode: 'dark', palette: { primary: HAIR.main, danger: HAIR } }],
];

type Rule = Record<string, unknown>;

/** A colour as the eye sees it: its alpha laid over `surface`. */
const seen = (color: string, surface: string): string => {
  const { values } = decomposeColor(color);
  return blend(surface, recomposeColor({ type: 'rgb', values: values.slice(0, 3) }), values[3] ?? 1);
};

const ratio = (ink: string, fill: string): number => getContrastRatio(inkOn(ink, fill), fill);

describe.each(THEMES)('Button at rest, %s theme', (_name, options) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme(options)));
  const paper = theme.palette.background.paper;

  describe.each(VARIANTS)('%s', (variant) => {
    it.each(COLORS)('%s: the label makes 4.5:1 on what it is painted on', (color) => {
      const rule = buttonVariantStyles(theme, variant, getColorFromTheme(theme, color), color) as Rule;
      const ink = String(rule.color);

      if (variant === 'gradient') {
        const stops = String(rule.background).match(/(#[0-9a-f]{3,8}|rgba?\([^)]*\))/gi) ?? [];
        expect(stops.length).toBe(2);
        for (const stop of stops) expect(ratio(ink, stop), `${ink} on ${stop}`).toBeGreaterThanOrEqual(LABEL);
        return;
      }

      const fill = variant === 'solid' ? String(rule.backgroundColor) : seen(String(rule.backgroundColor === 'transparent' ? paper : rule.backgroundColor), paper);
      expect(ratio(ink, fill), `${ink} on ${fill}`).toBeGreaterThanOrEqual(LABEL);
    });
  });
});

describe('a palette that already passes keeps its pair', () => {
  it('light success solid keeps white on main', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
    const rule = buttonVariantStyles(theme, 'solid', getColorFromTheme(theme, 'success'), 'success') as Rule;
    expect(rule.backgroundColor).toBe(theme.palette.success.main);
    expect(rule.color).toBe(theme.palette.success.contrastText);
  });
});
