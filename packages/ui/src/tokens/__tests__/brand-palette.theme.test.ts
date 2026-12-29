import { setImmediate as nextTurn } from 'node:timers/promises';

import { createTheme } from '@mui/material/styles/index.js';
import { afterEach, describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { solveBrandPalette } from '../brand-palette';
import { solidGround, solidOnFill, solidRole, roleInk } from '../palette-role';
import { createUiTheme, type UiPaletteColor } from '../theme';
import { GENERATED, MODES, PAIRS } from './brand-palette.pairs';
import { exactSeen } from './measure';

/** Each test here holds the thread for seconds: the runner's worker answers its host only between turns, and gives up after a minute without one. */
afterEach(() => nextTurn());

const [primary, secondary] = ['#1B263B', '#F8D7A8'];
const readBack = (ui: ReturnType<typeof createUiTheme>) => uiThemeFromMui(createTheme(muiThemeOptionsFrom(ui)));
const SOLVED = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
const pairOf = ({ main, contrastText }: { main: string; contrastText: string }): string => `${main} ${contrastText}`;

const SETTINGS = MODES.flatMap((mode) => [undefined, 3].map((brand) => ({ mode, brand })));

describe('a theme of a solved palette (FUT-9367)', () => {
  it.each(SETTINGS)('$mode with brand at $brand: no role is calculated again, in the theme, through the web provider or as a solid', ({ mode, brand }) => {
    const contrast = brand === undefined ? {} : { brand };
    const faults = GENERATED.flatMap(([one, other]) => {
      const brandPalette = solveBrandPalette({ primary: one, secondary: other, mode, contrast });
      const ui = createUiTheme({ brandPalette });
      const web = readBack(ui);
      const page = { palette: ui.palette, contrast: ui.contrast };
      return SOLVED.flatMap((key) => {
        const want = pairOf(brandPalette[key === 'danger' ? 'error' : key]);
        const under = ui.palette[key === 'secondary' ? 'primary' : 'secondary'].main;
        const filled = solidRole({ ...page, heldOn: [under] }, ui.palette[key]);
        const drawn = [ui.palette[key], web.palette[key], solidRole(page, ui.palette[key]), solidGround(page, ui.palette[key]), filled];
        const seen = exactSeen(filled.outline ?? filled.main, under) >= 3;
        return [...(drawn.every((role) => pairOf(role) === want) ? [] : [`${one} ${other} ${key}`]), ...(seen ? [] : [`${one} ${other} ${key}: outline ${String(filled.outline)} on ${under}`])];
      });
    });
    expect({ count: faults.length, first: faults.slice(0, 3) }).toEqual({ count: 0, first: [] });
  }, 60_000);

  it('gives no outline to a brand no solver stated one for, on any ground', () => {
    const { palette, contrast } = createUiTheme({ mode: 'light', palette: { primary }, contrast: { brand: 3 } });
    expect(palette.primary.declared?.exact).toBe(true);
    expect(solidRole({ palette, contrast, heldOn: [primary] }, palette.primary)).not.toHaveProperty('outline');
  });

  it.each(MODES)('carries every colour of the palette to native and, there and back, to the web in %s mode', (mode) => {
    for (const [one, other] of PAIRS.slice(0, 20)) {
      const brandPalette = solveBrandPalette({ primary: one, secondary: other, mode });
      const ui = createUiTheme({ brandPalette });
      expect(ui.palette).toEqual(brandPalette.uiPalette);
      expect(readBack(ui).palette).toEqual(ui.palette);
      const { uiPalette: _uiPalette, belowDeclared: _belowDeclared, contrast, error, ...rest } = brandPalette;
      expect(ui.palette).toMatchObject({ ...rest, danger: error });
      expect(ui.contrast).toEqual(contrast);
    }
  });

  it('is asked for its own mode and contrast, on its own grounds', () => {
    const brandPalette = solveBrandPalette({ primary, secondary, mode: 'dark', contrast: { text: 7 } });
    expect(createUiTheme({ brandPalette }).mode).toBe('dark');
    expect(createUiTheme({ brandPalette, mode: 'dark', contrast: { text: 7 } }).palette).toEqual(brandPalette.uiPalette);
    expect(() => createUiTheme({ brandPalette, mode: 'light' })).toThrow(RangeError);
    expect(() => createUiTheme({ brandPalette, contrast: { text: 4.5 } })).toThrow(RangeError);
    expect(() => createUiTheme({ brandPalette, palette: { background: { paper: primary } } })).toThrow(RangeError);
  });

  it('gives way to a role the host states, that one alone', () => {
    const brandPalette = solveBrandPalette({ primary, secondary, mode: 'light' });
    const { background } = brandPalette;
    const stated = { primary: '#7a1fa2', danger: { main: '#b00020', contrastText: '#ffffff' } };
    const { palette } = createUiTheme({ brandPalette, palette: stated });
    const own = createUiTheme({ mode: 'light', palette: { ...stated, background } }).palette;
    expect(palette).toEqual({ ...brandPalette.uiPalette, primary: own.primary, danger: own.danger });
  });

  it.each(['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const)('keeps every other colour through the web provider where the host states %s', (role) => {
    const brandPalette = solveBrandPalette({ primary, secondary, mode: 'light' });
    const ui = createUiTheme({ brandPalette, palette: { [role]: '#224466' } });
    const { [role]: _native, ...native } = ui.palette;
    const { [role]: _web, ...web } = readBack(ui).palette;
    expect(web).toEqual(native);
  });

  it('leaves a theme without one as it was: no new field, in the theme or through the web provider', () => {
    const ui = createUiTheme({ palette: { primary } });
    for (const palette of [ui.palette, readBack(ui).palette, uiThemeFromMui(createTheme()).palette]) {
      for (const key of ['common', 'border', 'band', 'focus', 'promo']) expect(palette).not.toHaveProperty(key);
      expect(palette.primary).not.toHaveProperty('outline');
      expect(palette.grey).not.toHaveProperty('A100');
    }
  });
});

describe('a solved role on a ground it was not solved for', () => {
  const brandPalette = solveBrandPalette({ primary, secondary, mode: 'light' });
  const { palette, contrast } = createUiTheme({ brandPalette });
  const theme = { palette, contrast };

  it('is painted as it is, and its outline answers for the ground', () => {
    const on = (ground: string) => solidRole({ ...theme, heldOn: [ground] }, palette.primary);
    expect(solidRole(theme, palette.primary)).toBe(palette.primary);
    expect(on(secondary)).toMatchObject({ main: primary, outline: null });
    const sunk = on('#20304A');
    expect(sunk).toMatchObject({ main: primary, contrastText: palette.primary.contrastText });
    expect(exactSeen(sunk.outline ?? '', '#20304A')).toBeGreaterThanOrEqual(3);
  });

  it('answers for the fill of another role it is drawn over', () => {
    const over = (fill: UiPaletteColor) => solidOnFill(theme, palette.primary, fill).outline;
    expect(over(palette.secondary)).toBeNull();
    expect(exactSeen(over(palette.primary) ?? '', primary)).toBeGreaterThanOrEqual(3);
  });

  it('is a word in its own word\'s colour on the page', () => {
    expect(roleInk({ palette }, palette.secondary)).toBe(brandPalette.secondary.text);
    expect(roleInk({ palette }, palette.primary)).toBe(brandPalette.primary.text);
  });

  it('is the host\'s once the host states another colour over it', () => {
    const { danger } = palette;
    const pale = { ...danger, main: '#FFE3E3' };
    const { main, contrastText } = solidRole(theme, pale);
    expect(main).not.toBe(pale.main);
    expect(exactSeen(main, palette.background.paper)).toBeGreaterThanOrEqual(3);
    expect(exactSeen(contrastText, main)).toBeGreaterThanOrEqual(4.5);
    const unread = solidRole(theme, { ...danger, contrastText: danger.main });
    expect(exactSeen(unread.contrastText, unread.main)).toBeGreaterThanOrEqual(4.5);
    const brand = solidRole(theme, { ...palette.primary, main: '#FFF3D0' });
    expect(brand.main).toBe('#FFF3D0');
    expect(exactSeen(brand.outline ?? '', palette.background.default)).toBeGreaterThanOrEqual(3);
    expect(roleInk({ palette }, { ...palette.primary, main: '#7A1FA2' })).toBe('#7A1FA2');
  });
});
