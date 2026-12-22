/**
 * A TRANSLUCENT SEED IS READ AS IT IS PAINTED (FUT-8028).
 *
 * The fill stays as typed, so its ink is measured over the page and the paper.
 * `MAIN` is what this seed's label read before the theme computed its roles,
 * when the button walked the fill itself: no state may read lower.
 */
import { describe, expect, it } from 'vitest';

import { buttonVariantStyles, getColorFromTheme } from './Button.styles';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { pageGrounds, paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';

type Rule = Record<string, unknown>;
const SEED = 'rgba(21, 101, 192, 0.6)';
const MAIN = { rest: 4.59, hover: 4.51 };

describe.each(['light', 'dark'] as const)('a Button on a translucent primary, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: SEED } })));
  const rule = (variant: string): Rule => buttonVariantStyles(theme, variant, getColorFromTheme(theme, 'primary'), 'primary') as Rule;
  const lowest = (ink: unknown, fills: string[]): number =>
    Math.min(...paintedOver(fills, pageGrounds(theme)).map((ground) => exactSeen(String(ink), ground)));

  it('solid: the fill is the seed, and the label reads no lower than it did', () => {
    const { color, backgroundColor, '&:hover': hover } = rule('solid');
    expect(backgroundColor).toBe(SEED);
    expect(lowest(color, [String(backgroundColor)])).toBeGreaterThanOrEqual(MAIN.rest);
    expect(lowest(color, [String((hover as Rule).backgroundColor)])).toBeGreaterThanOrEqual(MAIN.hover);
  });

  it('gradient: the label holds 4.5 at both stops', () => {
    const { color, background } = rule('gradient');
    const stops = String(background).match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];
    expect(stops).toHaveLength(2);
    expect(lowest(color, stops)).toBeGreaterThanOrEqual(4.5);
  });
});
