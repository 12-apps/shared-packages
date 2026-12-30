/**
 * THE THEME DECLARES ITS CONTRAST AND ITS ROLES ARE COMPUTED FROM IT (FUT-8028).
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { resolveContrast, themeContrast } from '../contrast';
import { declaredPair } from '../declared-role';
import { augmentColor, paletteRole } from '../palette-role';
import { createUiTheme, DEFAULT_BRAND, type UiThemeMode } from '../theme';
import { heldTheme } from './held-theme';
import { exactSeen, shades } from './measure';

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

const OFF = { min: 2.8, aim: 3, max: 3.2 };

describe('the contrast a theme declares', () => {
  it('is 4.5 for text and for a brand label, and 3 for the other two when the host states none', () => {
    expect(resolveContrast()).toEqual({ text: 4.5, large: 3, nonText: 3, brand: 4.5, disabledLabel: OFF });
  });

  it('takes any subset, the rest keeping their default', () => {
    expect(resolveContrast({ text: 7 })).toEqual({ text: 7, large: 3, nonText: 3, brand: 7, disabledLabel: OFF });
    expect(resolveContrast({ large: 4.5, nonText: 4 })).toEqual({ text: 4.5, large: 4.5, nonText: 4, brand: 4.5, disabledLabel: OFF });
    expect(resolveContrast({ text: 1, large: 21 })).toEqual({ text: 1, large: 21, nonText: 3, brand: 1, disabledLabel: OFF });
    expect(resolveContrast({ text: 7, brand: 3 })).toEqual({ text: 7, large: 3, nonText: 3, brand: 3, disabledLabel: OFF });
  });

  it.each([111, 21.01, 0.99, 0, -3, Number.NaN, Number.POSITIVE_INFINITY])('%s is no ratio, so each number keeps its default', (none) => {
    expect(resolveContrast({ text: none, large: none, nonText: none, brand: none })).toEqual(resolveContrast());
    expect(resolveContrast({ text: 7, brand: none }).brand).toBe(7);
  });

  it('is read off a MUI theme, and a bare one reads as the defaults', () => {
    expect(themeContrast(createTheme())).toEqual(resolveContrast());
    expect(themeContrast(createTheme({ contrast: { text: 7 } }))).toEqual({ text: 7, large: 3, nonText: 3, brand: 7, disabledLabel: OFF });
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
        expect(exactSeen(role.contrastText, role.main)).toBeGreaterThanOrEqual(text);
        // A border or a hover built on the shades stays: they derive from the seed.
        expect({ light: role.light, dark: role.dark }).toEqual({ light: raw.light, dark: raw.dark });
        const stands = (fill: string) => [palette.background.default, palette.background.paper].every((ground) => exactSeen(fill, ground) >= 3);
        expect(stands(role.main)).toBe(true);
        if (stands(seed) && exactSeen(raw.contrastText, seed) >= text) expect(role.main).toBe(raw.main);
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
    const role = paletteRole(seed, { text: 7 }, '#FAFAFA', '#fff', 'host');
    expect(exactSeen(role.contrastText, role.main)).toBeGreaterThanOrEqual(7);
    expect(exactSeen(role.contrastText, role.hover ?? '')).toBeGreaterThanOrEqual(7);
  });
});

describe.each([
  ['light', 'primary', '#6265f1', '#fff', '#4547a8'],
  ['light', 'secondary', '#8655f6', '#fff', '#6140ac'],
  ['dark', 'primary', '#818CF8', DARK_INK, '#7077b8'],
  ['dark', 'secondary', '#A78BFA', DARK_INK, '#8271b7'],
] as const)('the default %s %s at contrast.text 4.5', (mode, color, main, contrastText, hover) => {
  it('is this pair, at rest and hovered', () => {
    expect(heldTheme({ mode, contrast: { text: 4.5 } }).palette[color]).toMatchObject({ main, contrastText, hover });
  });
});

describe('createUiTheme({ contrast })', () => {
  it('resolves it once, and both bridges carry it', () => {
    const contrast = { text: 7, large: 3, nonText: 3, brand: 3, disabledLabel: OFF };
    const ui = createUiTheme({ contrast: { text: 7, brand: 3 } });
    expect(ui.contrast).toEqual(contrast);
    const mui = createTheme(muiThemeOptionsFrom(ui));
    expect(themeContrast(mui)).toEqual(contrast);
    expect(uiThemeFromMui(mui).contrast).toEqual(contrast);
    expect(createUiTheme().contrast).toEqual(resolveContrast());
  });

  it('carries the surfaces a theme states through the web one', () => {
    const uiSurfaces = { raised: '#f7f7f7', sunken: '#eeeeee' };
    expect(createTheme(muiThemeOptionsFrom({ ...createUiTheme(), uiSurfaces })).uiSurfaces).toMatchObject(uiSurfaces);
  });
});
