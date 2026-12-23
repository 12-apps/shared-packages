/**
 * A TRANSLUCENT SEED IS READ AS IT IS PAINTED (FUT-8028).
 *
 * The fill is painted opaque, as it shows on the paper, so the label reads the
 * same on the page and on a card filled with the brand. In light it reads no lower than
 * main's, which walked the fill itself. In dark main's fill sank into the page (1.05:1), so
 * its 17.9 has no visible fill to stand on: there the label owes the declared ratio.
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
const FLOOR = { light: { rest: 4.59, hover: 4.51 }, dark: { rest: 4.5, hover: 4.5 } };

describe.each(['light', 'dark'] as const)('a Button on a translucent primary, %s', (mode) => {
  const themeAt = (text: number) => createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: { primary: SEED } })));
  const theme = themeAt(4.5);
  const rule = (variant: string): Rule => buttonVariantStyles(theme, variant, getColorFromTheme(theme, 'primary'), 'primary') as Rule;
  const lowest = (ink: unknown, fills: string[]): number =>
    Math.min(...paintedOver(fills, pageGrounds(theme)).map((ground) => exactSeen(String(ink), ground)));

  it('solid: the label holds at rest and hovered', () => {
    const { color, backgroundColor, '&:hover': hover } = rule('solid');
    expect(lowest(color, [String(backgroundColor)])).toBeGreaterThanOrEqual(FLOOR[mode].rest);
    expect(lowest(color, [String((hover as Rule).backgroundColor)])).toBeGreaterThanOrEqual(FLOOR[mode].hover);
  });

  it.each(['solid', 'gradient'])('%s: a declared 7 holds on a gradient Card, at rest and hovered', (variant) => {
    const strict = themeAt(7);
    const { color, backgroundColor, background, '&:hover': hover } = buttonVariantStyles(strict, variant, getColorFromTheme(strict, 'primary'), 'primary') as Rule;
    const { declared } = strict.palette.primary as unknown as { declared: { main: string } };
    const card = paintedOver([declared.main, strict.palette.secondary.main], [strict.palette.background.paper]);
    const painted = [backgroundColor ?? background, (hover as Rule).backgroundColor].join(' ').match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];
    expect(painted).toHaveLength(2);
    for (const fill of paintedOver(painted, card)) expect(exactSeen(String(color), fill)).toBeGreaterThanOrEqual(7);
  });

  it.each(['outline', 'glass'])('%s: a label with no fill under it reads on a gradient Card no lower than it did', (variant) => {
    const [card] = paintedOver([SEED], [theme.palette.background.paper]);
    expect(exactSeen(String(rule(variant).color), card!)).toBeGreaterThanOrEqual(mode === 'light' ? 3.05 : 3.2);
  });

  it('gradient: the label holds 4.5 at both stops', () => {
    const { color, background } = rule('gradient');
    const stops = String(background).match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];
    expect(stops).toHaveLength(2);
    expect(lowest(color, stops)).toBeGreaterThanOrEqual(4.5);
  });
});
