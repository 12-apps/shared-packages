import { describe, expect, it, vi } from 'vitest';

import { createTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { uiThemeFromMui } from '../../provider/ui-theme-from-mui';
import { solveBrandPalette } from '../brand-palette';
import { resolveContrast } from '../contrast.core';
import { disabledInk } from '../disabled-ink';
import { inkOn, worstRatio } from '../hold-contrast';
import { onOwnFill } from '../page-around';
import { createUiTheme } from '../theme';

/** THE INK OF A LABEL THAT IS OFF, calculated by the theme between the two ratios it declares (FUT-9516). */

const RANGE = { min: 3.4, aim: 3.6, max: 3.8 };
const BRAND = { primary: '#24507a', secondary: '#c9862b' };
const ratio = (ink: string, ground: string): number => worstRatio(inkOn(ink, ground), [ground], 0);

describe('contrast.disabledLabel', () => {
  it('takes any part of the range, and keeps the aim between its ends', () => {
    expect(resolveContrast({ disabledLabel: { max: 3.1 } }).disabledLabel).toEqual({ min: 2.8, aim: 3, max: 3.1 });
    expect(resolveContrast({ disabledLabel: { min: 3.1 } }).disabledLabel).toEqual({ min: 3.1, aim: 3.1, max: 3.2 });
    expect(resolveContrast({ disabledLabel: { min: Number.NaN, aim: 0 } })).toEqual(resolveContrast());
  });

  it('follows neither the number of a word nor that of a mark', () => {
    expect(disabledInk(createUiTheme({ contrast: { text: 7, nonText: 4.5 } }))).toBe(disabledInk(createUiTheme()));
  });
});

describe('disabledInk', () => {
  it.each(['light', 'dark'] as const)('is calculated on the ground it is told, %s', (mode) => {
    const theme = createUiTheme({ mode, contrast: { disabledLabel: RANGE } });
    for (const ground of ['#c9d8e6', '#3b2f55']) {
      const read = ratio(disabledInk(theme, { on: [ground] }), ground);
      expect(read).toBeGreaterThanOrEqual(RANGE.min);
      expect(read).toBeLessThanOrEqual(RANGE.max);
    }
  });

  it('holds the aim on the worse of two grounds no ink serves', () => {
    const theme = createUiTheme();
    const on = ['#ffffff', '#94a3b2'];
    const ink = disabledInk(theme, { on });
    expect(Math.min(...on.map((ground) => ratio(ink, ground)))).toBeCloseTo(3, 1);
  });

  it.each(['light', 'dark'] as const)('is the ink of the page on a fill its part does not describe, %s', (mode) => {
    const theme = createUiTheme({ mode });
    expect(disabledInk(onOwnFill(theme))).toBe(disabledInk(theme));
  });

  it('reads the role a host states while it lands in the range, and calculates past one that does not', () => {
    const stated = (disabledOnPage: string) => {
      const base = createUiTheme();
      return { ...base, palette: { ...base.palette, action: { ...base.palette.action, disabledOnPage } } };
    };
    expect(disabledInk(stated('#949494'))).toBe('#949494');
    expect(disabledInk(stated('#111111'))).toBe(disabledInk(createUiTheme()));
  });
});

describe('what a theme pays for it', () => {
  it('is nothing until a label that is off is read, and one calculation after', () => {
    const theme = createUiTheme({ brandPalette: solveBrandPalette({ ...BRAND, mode: 'light' }) });
    const { disabledBackground, ...action } = theme.palette.action;
    expect(Object.keys(action)).toEqual(['active', 'hover', 'selected', 'focus', 'disabled']);
    const read = vi.fn(() => disabledBackground);
    const counted = { ...theme, palette: { ...theme.palette, action: { ...action, get disabledBackground() { return read(); } } } };
    const inks = Array.from({ length: 5 }, () => disabledInk(counted, { filled: true }));
    expect(new Set(inks).size).toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('the theme around the label', () => {
  it.each(['light', 'dark'] as const)('keeps the colours of everything else that is off, %s', (mode) => {
    const { palette } = createUiTheme({ mode, contrast: { disabledLabel: RANGE } });
    const mui = createTheme({ palette: { mode } }).palette;
    expect([palette.action.disabled, palette.text.disabled]).toEqual([mui.action.disabled, mui.text.disabled]);
  });

  it('carries the range, and the roles a host states, to MUI and back', () => {
    const base = createUiTheme({ contrast: { disabledLabel: RANGE } });
    const action = { ...base.palette.action, disabledOnPage: '#878787' };
    const mui = createTheme(muiThemeOptionsFrom({ ...base, palette: { ...base.palette, action } }));
    expect([disabledInk(mui), disabledInk(uiThemeFromMui(mui))]).toEqual(['#878787', '#878787']);
    expect(uiThemeFromMui(mui).palette.action).toEqual(action);
    expect(disabledInk(mui, { filled: true })).toBe(disabledInk(base, { filled: true }));
  });

  it('refuses a brand solved for another range', () => {
    const brandPalette = solveBrandPalette({ ...BRAND, mode: 'light', contrast: { disabledLabel: RANGE } });
    expect(createUiTheme({ brandPalette, contrast: { disabledLabel: RANGE } }).contrast?.disabledLabel).toEqual(RANGE);
    expect(() => createUiTheme({ brandPalette, contrast: { disabledLabel: { ...RANGE, max: 3.9 } } })).toThrow(RangeError);
  });
});
