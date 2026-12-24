/**
 * The selected trigger and the chip keep the theme's text ratio on every tint
 * their words are read on (FUT-8028). The tint is the typed brand's, so the ink
 * cannot be a palette step taken as it comes: in dark mode `primary.dark` read
 * 3.06:1 on the default theme.
 */
import { createTheme, type Theme } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { blend } from '../../../../tokens/color';
import { tintOf } from '../../../../tokens/declared-role';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { chipSx, pinnedLabelSx, triggerChevronSx, triggerClearSx, triggerSx } from '../CategorySelect.styles';

type Mode = 'light' | 'dark';

const themeOf = (mode: Mode, primary?: string, text?: number): Theme =>
  createTheme(
    muiThemeOptionsFrom(createUiTheme({ mode, ...(primary ? { palette: { primary } } : {}), ...(text ? { contrast: { text } } : {}) })),
  );

const triggerInk = (theme: Theme): string => String(triggerSx(theme, true, false).color);
const chipInk = (theme: Theme): string => String(chipSx(theme).color);

/** The brand as typed, painted at each alpha, one over the other, over `page`. */
const painted = (theme: Theme, page: string, alphas: number[]): string =>
  alphas.reduce((ground, alpha) => blend(ground, tintOf(theme.palette.primary), alpha), page);

/** The lowest ratio of `ink` on that ground, over the page and over the paper. */
const lowest = (theme: Theme, ink: string, ...alphas: number[]): number =>
  Math.min(
    ...[theme.palette.background.default, theme.palette.background.paper].map((page) => exactSeen(ink, painted(theme, page, alphas))),
  );

/** Every ground the two parts paint, in the order the panel stacks them: tray, chip, hovered button. */
const expectHeld = (theme: Theme, min: number): void => {
  expect(lowest(theme, triggerInk(theme), 0.08), 'trigger').toBeGreaterThanOrEqual(min);
  expect(lowest(theme, chipInk(theme), 0.08), 'chip').toBeGreaterThanOrEqual(min);
  expect(lowest(theme, chipInk(theme), 0.03, 0.08), 'chip in its tray').toBeGreaterThanOrEqual(min);
  expect(lowest(theme, chipInk(theme), 0.16), 'hovered button').toBeGreaterThanOrEqual(min);
  expect(lowest(theme, chipInk(theme), 0.03, 0.08, 0.16), 'hovered button in its tray').toBeGreaterThanOrEqual(min);
};

describe('the accent ink of the trigger and the chip', () => {
  it('holds on the hovered button in its tray, where the dark step of #ff3ce1 does not', () => {
    const theme = themeOf('light', '#ff3ce1');
    expect(lowest(theme, theme.palette.primary.dark, 0.03, 0.08, 0.16)).toBeLessThan(4.5);
    expectHeld(theme, 4.5);
  });

  it.each([
    ['the default theme', undefined],
    ['#f00000', '#f00000'],
    ['#f0000f', '#f0000f'],
    ['#698769, whose tray, chip and button round apart', '#698769'],
    ['#0f000f, which reads lowest on the lightest tint', '#0f000f'],
  ])('holds in dark mode: %s', (_name, primary) => {
    const theme = themeOf('dark', primary);
    expect(lowest(theme, theme.palette.primary.dark, 0.08)).toBeLessThan(4.5);
    expectHeld(theme, 4.5);
  });

  it.each(['light', 'dark'] as const)('holds a declared 7, %s', (mode) => {
    expectHeld(themeOf(mode, '#0E9F6E', 7), 7);
  });

  it('follows a declared 3: held there, and no further than it needs', () => {
    const theme = themeOf('dark', undefined, 3);
    expectHeld(theme, 3);
    expect(lowest(theme, triggerInk(theme), 0.08)).toBeLessThan(4.5);
  });

  it('holds the trigger on its own tint only: the chip is read on deeper ones', () => {
    const theme = themeOf('light', '#ff3ce1');
    expect(triggerInk(theme)).toBe(theme.palette.primary.dark);
    expect(chipInk(theme)).not.toBe(theme.palette.primary.dark);
  });

  it('returns an ink that already holds as it was given', () => {
    const theme = themeOf('light');
    expect(triggerInk(theme)).toBe(theme.palette.primary.dark);
    expect(chipInk(theme)).toBe(theme.palette.primary.dark);
  });

  it.each([undefined, '#0E9F6E', '#D42B1F'])('its \u00d7 and chevron read at 3:1 through their own opacity: %s', (primary) => {
    const theme = themeOf('light', primary);
    for (const page of [theme.palette.background.default, theme.palette.background.paper]) {
      const tint = painted(theme, page, [0.08]);
      for (const { opacity } of [triggerClearSx(theme), triggerChevronSx(theme, false)]) {
        expect(exactSeen(blend(tint, triggerInk(theme), Number(opacity)), tint)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it.each(['light', 'dark'] as const)('the tray\u2019s heading holds a declared 7 on its tint, %s', (mode) => {
    const theme = themeOf(mode, '#0E9F6E', 7);
    expect(lowest(theme, String(pinnedLabelSx(theme).color), 0.03)).toBeGreaterThanOrEqual(7);
  });

  it('leaves an unselected trigger on the page text', () => {
    const theme = themeOf('dark');
    expect(triggerSx(theme, false, false).color).toBe(theme.palette.text.primary);
  });
});
