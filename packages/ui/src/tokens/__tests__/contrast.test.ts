/**
 * THE THEME DECLARES ITS CONTRAST AND ITS ROLES ARE COMPUTED FROM IT (FUT-8028).
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { inkOn } from '../../components/form/Button/Button.hover';
import { buttonVariantStyles, getColorFromTheme } from '../../components/form/Button/Button.styles';
import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { getContrastRatio } from '../color';
import { resolveContrast, themeContrast } from '../contrast';
import { augmentColor, createUiTheme, DEFAULT_BRAND, paletteRole, type UiThemeMode } from '../theme';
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
  it('is WCAG AA when the host states none', () => {
    expect(createUiTheme().contrast).toEqual({ text: 4.5, large: 3, nonText: 3 });
    expect(resolveContrast()).toEqual({ text: 4.5, large: 3, nonText: 3 });
  });

  it('takes any subset, the rest keeping their default', () => {
    expect(createUiTheme({ contrast: { text: 7 } }).contrast).toEqual({ text: 7, large: 3, nonText: 3 });
    expect(resolveContrast({ large: 4.5, nonText: 4 })).toEqual({ text: 4.5, large: 4.5, nonText: 4 });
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
    expect(resolveContrast({ text: none, large: none, nonText: none })).toEqual({ text: 4.5, large: 3, nonText: 3 });
  });

  it('111 paints what 21 paints', () => {
    expect(createUiTheme({ contrast: { text: 111 } }).palette).toEqual(createUiTheme({ contrast: { text: 21 } }).palette);
  });

  it('crosses the MUI bridge both ways, and a bare MUI theme reads as the defaults', () => {
    const ui = createUiTheme({ contrast: { text: 7, nonText: 4 } });
    const mui = createTheme(muiThemeOptionsFrom(ui));
    expect(themeContrast(mui)).toEqual(ui.contrast);
    expect(uiThemeFromMui(mui).contrast).toEqual(ui.contrast);
    expect(uiThemeFromMui(createTheme()).contrast).toEqual({ text: 4.5, large: 3, nonText: 3 });
    expect(themeContrast(createTheme({ contrast: { text: 7 } }))).toEqual({ text: 7, large: 3, nonText: 3 });
  });
});

describe.each(MODES)('a seeded role, %s', (mode) => {
  describe.each([3, 4.5, 7])('at contrast.text %s', (text) => {
    it.each(Object.entries(SEEDS))('%s reaches it, and is kept byte for byte when it already did', (_name, seed) => {
      const { palette } = createUiTheme({
        mode,
        contrast: { text },
        palette: { primary: seed, secondary: seed, success: seed, warning: seed, info: seed, danger: seed },
      });
      const raw = augmentColor(seed);
      for (const role of [palette.primary, palette.secondary, palette.success, palette.warning, palette.info, palette.danger]) {
        expect(seen(role.contrastText, role.main)).toBeGreaterThanOrEqual(text);
        // A border or a hover built on the shades stays: they derive from the seed.
        expect({ light: role.light, dark: role.dark }).toEqual({ light: raw.light, dark: raw.dark });
        // The one move: at 7 a fill too pale to stand on a light page takes full black, so that its hover has room to step away.
        const contrastText = mode === 'light' && text > 4.5 && raw.contrastText === 'rgba(0, 0, 0, 0.87)' ? '#000' : raw.contrastText;
        if (seen(raw.contrastText, seed) >= text) expect(shades(role)).toEqual({ ...raw, contrastText });
      }
    });
  });

  it('at text 3 the brand roles of the palette are the seeds, as before the option existed', () => {
    const { palette } = createUiTheme({ mode, contrast: { text: 3 } });
    expect(shades(palette.primary)).toEqual(augmentColor(DEFAULT_BRAND[mode].primary));
    expect(shades(palette.secondary)).toEqual(augmentColor(DEFAULT_BRAND[mode].secondary));
  });

  it('leaves the stock semantic roles as declared, whatever the contrast, but the dark danger at 7', () => {
    const at = (text: number) => createUiTheme({ mode, contrast: { text } }).palette;
    const kept = ['success', 'warning', 'info', ...(mode === 'light' ? (['danger'] as const) : [])] as const;
    for (const key of kept) expect(shades(at(7)[key])).toEqual(shades(at(3)[key]));
    expect(shades(at(4.5).danger)).toEqual(shades(at(3).danger));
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

/**
 * THE PAIR EVERY COMPONENT PAINTS, the solid Button included. Three of the four
 * are what that button drew on main at 1c4b12f1. The light secondary is not: it
 * took the dark ink on the seed, and the seed is also text on the page, where it
 * read 4.23:1. White stays now and the fill darkens one step, 4.56:1 both ways.
 */
describe.each([
  ['light', 'primary', 'rgb(95, 97, 231)', '#fff', 'rgb(69, 71, 168)'],
  ['light', 'secondary', 'rgb(133, 88, 236)', '#fff', 'rgb(97, 64, 172)'],
  ['dark', 'primary', '#818CF8', DARK_INK, 'rgb(116, 123, 186)'],
  ['dark', 'secondary', '#A78BFA', DARK_INK, 'rgb(132, 115, 184)'],
] as const)('the default %s %s', (mode, color, fill, ink, hover) => {
  const ui = createUiTheme({ mode });

  it('is the pair the palette carries', () => {
    expect(ui.palette[color]).toMatchObject({ main: fill, contrastText: ink });
  });

  it('is what the solid Button paints, at rest and hovered', () => {
    const theme = createTheme(muiThemeOptionsFrom(ui));
    expect(buttonVariantStyles(theme, 'solid', getColorFromTheme(theme, color), color)).toMatchObject({
      backgroundColor: fill,
      color: ink,
      '&:hover': expect.objectContaining({ backgroundColor: hover }) as unknown,
    });
    expect(ui.palette[color].hover).toBe(hover);
  });
});

describe('the web Button reads the floors its theme declares', () => {
  const styles = (contrast: { text?: number; nonText?: number }, variant: string) => {
    const theme = createTheme({ palette: { primary: { main: '#6366F1' } }, contrast });
    return buttonVariantStyles(theme, variant, getColorFromTheme(theme, 'primary'), 'primary') as Record<string, unknown>;
  };

  it.each([3, 4.5, 7])('a solid and an outline label at %s', (text) => {
    const solid = styles({ text }, 'solid');
    expect(seen(String(solid.color), String(solid.backgroundColor))).toBeGreaterThanOrEqual(text);
    expect(seen(String(styles({ text }, 'outline').color), '#fff')).toBeGreaterThanOrEqual(text);
  });

  it('keeps the seed at 3, where white already reads', () => {
    expect(styles({ text: 3 }, 'solid')).toMatchObject({ backgroundColor: '#6366F1', color: '#fff' });
  });

  it('a hovered outline border at nonText', () => {
    const border = (nonText: number): string =>
      String((styles({ nonText }, 'outline')['&:hover'] as { borderColor: string }).borderColor);
    expect(seen(border(3), '#fff')).toBeLessThan(10);
    expect(seen(border(10), '#fff')).toBeGreaterThanOrEqual(10);
  });
});
