/**
 * THE THEME DECLARES ITS CONTRAST AND ITS ROLES ARE COMPUTED FROM IT (FUT-8028).
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { getContrastRatio } from '../color';
import { resolveContrast, themeContrast } from '../contrast';
import { declaredPair } from '../declared-role';
import { inkOn } from '../hold-contrast';
import { augmentColor, paletteRole } from '../palette-role';
import { DEFAULT_BRAND, type UiThemeMode } from '../theme';
import { heldTheme } from './held-theme';
import { shades } from './measure';

const MODES: UiThemeMode[] = ['light', 'dark'];
const DARK_INK = 'rgba(0, 0, 0, 0.87)';
const SEEDS = {
  'default light primary': '#6366F1',
  'default light secondary': '#8B5CF6',
  'default dark primary': '#818CF8',
  'default dark secondary': '#A78BFA',
  lime: '#7ED957',
  navy: '#112233',
  grey: '#808080',
  black: '#000000',
  white: '#ffffff',
};

/** The ratio as the eye sees it: a translucent ink laid over its fill. */
const seen = (ink: string, fill: string): number => getContrastRatio(inkOn(ink, fill), fill);

describe('the contrast a theme declares', () => {
  it('is 3 for each when the host states none, the threshold this package has always inked at', () => {
    expect(resolveContrast()).toEqual({ text: 3, large: 3, nonText: 3 });
  });

  it('takes any subset, the rest keeping their default', () => {
    expect(resolveContrast({ text: 7 })).toEqual({ text: 7, large: 3, nonText: 3 });
    expect(resolveContrast({ large: 4.5, nonText: 4 })).toEqual({ text: 3, large: 4.5, nonText: 4 });
    expect(resolveContrast({ text: 1, large: 21 })).toEqual({ text: 1, large: 21, nonText: 3 });
  });

  it.each([
    [111, 21],
    [22, 21],
    [Number.POSITIVE_INFINITY, 21],
    [0.99, 1],
    [0, 1],
    [-3, 1],
  ])('%s is held to the end of the scale, %s', (declared, held) => {
    expect(resolveContrast({ text: declared, large: declared, nonText: declared })).toEqual({ text: held, large: held, nonText: held });
  });

  it('only a number that is none takes the default', () => {
    const none = Number.NaN;
    expect(resolveContrast({ text: none, large: none, nonText: none })).toEqual({ text: 3, large: 3, nonText: 3 });
  });

  it('111 paints what 21 paints', () => {
    expect(heldTheme({ contrast: { text: 111 } }).palette).toEqual(heldTheme({ contrast: { text: 21 } }).palette);
  });

  it('is read off a MUI theme, and a bare one reads as the defaults', () => {
    expect(themeContrast(createTheme())).toEqual(resolveContrast());
    expect(themeContrast(createTheme({ contrast: { text: 7 } }))).toEqual({ text: 7, large: 3, nonText: 3 });
  });
});

describe.each(MODES)('a seeded role, %s', (mode) => {
  describe.each([3, 4.5, 7])('at contrast.text %s', (text) => {
    it.each(Object.entries(SEEDS))('%s reaches it and stands on the page; the fill stays as typed when both already held', (_name, seed) => {
      const { palette } = heldTheme({
        mode,
        contrast: { text },
        palette: { primary: seed, secondary: seed, success: seed, warning: seed, info: seed, danger: seed },
      });
      const raw = augmentColor(seed);
      for (const role of [palette.primary, palette.secondary, palette.success, palette.warning, palette.info, palette.danger]) {
        expect(seen(role.contrastText, role.main)).toBeGreaterThanOrEqual(text);
        // A border or a hover built on the shades stays: they derive from the seed.
        expect({ light: role.light, dark: role.dark }).toEqual({ light: raw.light, dark: raw.dark });
        const stands = (fill: string) => [palette.background.default, palette.background.paper].every((ground) => getContrastRatio(fill, ground) >= 3);
        expect(stands(role.main)).toBe(true);
        if (stands(seed) && seen(raw.contrastText, seed) >= text) expect(role.main).toBe(raw.main);
      }
    });
  });

  it('at text 3 the brand roles of the palette are the seeds, as before the option existed', () => {
    const { palette } = heldTheme({ mode, contrast: { text: 3 } });
    expect(shades(palette.primary)).toEqual(augmentColor(DEFAULT_BRAND[mode].primary));
    expect(shades(palette.secondary)).toEqual(augmentColor(DEFAULT_BRAND[mode].secondary));
  });

  it('paints a stock semantic role as declared at 3, and its fill at the default numbers too', () => {
    const at = (text: number) => heldTheme({ mode, contrast: { text } }).palette;
    for (const key of ['success', 'warning', 'info', 'danger'] as const) {
      expect(declaredPair(at(3)[key]), key).toEqual({ main: at(3)[key].main, contrastText: at(3)[key].contrastText });
      expect(at(4.5)[key].main).toBe(at(3)[key].main);
    }
  });
});

describe('paletteRole', () => {
  it('calculates a pair whose ink the seed states, when it reads under the number', () => {
    const seed = { main: '#6366F1', contrastText: '#ffffff' };
    const role = paletteRole(seed, { text: 7 }, '#FAFAFA', '#fff');
    expect(seen(role.contrastText, role.main)).toBeGreaterThanOrEqual(7);
    expect(seen(role.contrastText, role.hover ?? '')).toBeGreaterThanOrEqual(7);
  });
});

describe.each([
  ['light', 'primary', '#5f61e7', '#fff', '#4547a8'],
  ['light', 'secondary', '#8558ec', '#fff', '#6140ac'],
  ['dark', 'primary', '#818CF8', DARK_INK, '#747bba'],
  ['dark', 'secondary', '#A78BFA', DARK_INK, '#8473b8'],
] as const)('the default %s %s at contrast.text 4.5', (mode, color, main, contrastText, hover) => {
  it('is this pair, at rest and hovered', () => {
    expect(heldTheme({ mode, contrast: { text: 4.5 } }).palette[color]).toMatchObject({ main, contrastText, hover });
  });
});
