/**
 * A bar that shows the page through writes an ink that reads on the page (FUT-8028).
 *
 * `contrastText` is chosen for the role's own fill. On `glass` and on a
 * transparent bar there is no such fill, and it read 1.00:1 on a light page.
 */
import { describe, expect, it } from 'vitest';

import { barStyles } from './Menubar.styles';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { blend } from '../../../tokens/color';
import { tintOf } from '../../../tokens/hover-fill';
import { accentFor } from '../../../tokens/scales';
import { createUiTheme } from '../../../tokens/theme';
import { COLOR_VALUES } from '../../../tokens/vocabulary';
import { SOFT_GROUND_ALPHA } from '../../data-display/Chip/Chip.metrics';
import { filledGround } from '../Button/Button.on-ground';

const FLAGS = { size: 'md', color: 'primary', glow: false, pulse: false, transparent: false, glass: false, gradient: false, blur: false, elevation: 0 } as const;
const SEEDS = [undefined, '#0E9F6E', '#D42B1F', '#1565C0', 'rgba(21, 101, 192, 0.6)'];

/** What a stop paints over `under`: itself, or its composite when it is translucent. */
const onGround = (stop: string, under: string): string => {
  const [r, g, b, alpha = '1'] = stop.match(/[\d.]+/g) ?? [];
  return stop.startsWith('rgba') ? blend(under, `rgb(${r}, ${g}, ${b})`, Number(alpha)) : stop;
};

describe.each(['light', 'dark'] as const)('the ink of a see-through bar, %s', (mode) => {
  const bars = [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ text, seed: primary ?? 'the default seed', primary })));

  it.each(bars)('reads $text on what `glass` paints, $seed', ({ text, primary }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));
    const { default: page, paper } = theme.palette.background;
    for (const [glass, alpha] of [[false, 0.8], [true, 0.1]] as const) {
      const ink = String(barStyles(theme, { ...FLAGS, variant: 'glass', glass }).color);
      for (const under of [page, paper]) expect(exactSeen(ink, blend(under, paper, alpha))).toBeGreaterThanOrEqual(text);
    }
  });

  it.each(bars)('reads $text on the page of a transparent bar, $seed', ({ text, primary }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));
    const bar = barStyles(theme, { ...FLAGS, variant: 'default', transparent: true });
    expect(bar.backgroundColor).toBe('transparent');
    for (const under of [theme.palette.background.default, theme.palette.background.paper]) {
      expect(exactSeen(String(bar.color), under)).toBeGreaterThanOrEqual(text);
    }
  });

  it.each(bars)('holds $text at each stop of the `gradient` flag, $seed', ({ text, primary }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));
    const bar = barStyles(theme, { ...FLAGS, variant: 'gradient', gradient: true });
    const stops = String(bar.background).match(/#[0-9a-f]{6}|rgba?\([^)]*\)/gi) ?? [];
    expect(stops).toHaveLength(2);
    const { default: page, paper } = theme.palette.background;
    for (const stop of stops) for (const under of [page, paper, '#8B5CF6', '#000']) {
      expect(exactSeen(String(bar.color), onGround(stop, under))).toBeGreaterThanOrEqual(text);
    }
  });

  it.each(COLOR_VALUES)('leaves room for the tint of any soft Chip where a %s gradient starts, at a declared 7', (color) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 } })));
    const bar = barStyles(theme, { ...FLAGS, color, variant: 'gradient', gradient: true });
    const [start = ''] = String(bar.background).match(/#[0-9a-f]{6}|rgba?\([^)]*\)/gi) ?? [];
    for (const chip of COLOR_VALUES) {
      const tinted = blend(start, tintOf(accentFor(theme, chip)), SOFT_GROUND_ALPHA);
      expect(exactSeen(String(bar.color), tinted)).toBeGreaterThanOrEqual(7);
    }
  });

  it.each(COLOR_VALUES)('starts a %s gradient on the held light shade at the default ratio', (color) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    const { from } = filledGround(theme, color === 'neutral' ? 'primary' : color, '.MuiToolbar-root', 'light');
    const bar = barStyles(theme, { ...FLAGS, color, variant: 'gradient', gradient: true });
    expect(String(bar.background)).toContain(`(135deg, ${from}, `);
  });

  it('keeps the ink of the fill where the bar has one', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
    const { main, contrastText } = theme.palette.primary;
    expect(barStyles(theme, { ...FLAGS, variant: 'default' })).toMatchObject({ backgroundColor: main, color: contrastText });
  });
});
