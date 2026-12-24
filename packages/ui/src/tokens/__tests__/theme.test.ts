import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import {
  augmentColor,
  contrastText,
  createUiTheme,
  DEFAULT_BRAND,
  inkOver,
  px,
  type UiThemeMode,
} from '../theme';
import { getContrastRatio, inFormOf } from '../color';
import { DEFAULT_FIELD_HEIGHT, fieldHeightPx, fieldHeightRem, resolveFieldHeight } from '../field-height.core';
import { DEFAULT_FIELD_RADIUS } from '../field-radius.core';
import { shades } from './measure';

/**
 * The theme's whole purpose is to hand the native renderer the palette MUI
 * hands the web, so it is asserted against MUI's `createTheme` and not against
 * a table of hex values this file would then be the only owner of. MUI writes a
 * derived shade as `rgb()`; ours stays in the form of its seed (`inFormOf`).
 */
const MODES: UiThemeMode[] = ['light', 'dark'];

describe('createUiTheme derives the palette MUI derives', () => {
  describe.each(MODES)('%s mode', (mode) => {
    // MUI's `contrastThreshold` is 3: at that floor the two palettes are one. The
    // default, 4.5, moves the light brand pair (FUT-8028, `contrast.test.ts`).
    const ui = createUiTheme({ mode, contrast: { text: 3 } });
    const mui = createTheme({
      palette: {
        mode,
        primary: { main: DEFAULT_BRAND[mode].primary },
        secondary: { main: DEFAULT_BRAND[mode].secondary },
      },
    }).palette;

    it('brand slots, with MUI shades derived from the seed', () => {
      expect(shades(ui.palette.primary)).toEqual({
        main: mui.primary.main,
        light: inFormOf(mui.primary.main, mui.primary.light),
        dark: inFormOf(mui.primary.main, mui.primary.dark),
        contrastText: mui.primary.contrastText,
      });
      expect(shades(ui.palette.secondary)).toEqual({
        main: mui.secondary.main,
        light: inFormOf(mui.secondary.main, mui.secondary.light),
        dark: inFormOf(mui.secondary.main, mui.secondary.dark),
        contrastText: mui.secondary.contrastText,
      });
    });

    it('semantic slots, including danger as MUI error', () => {
      const pick = (slot: { main: string; light: string; dark: string; contrastText: string }) => ({
        main: slot.main,
        light: slot.light,
        dark: slot.dark,
        contrastText: slot.contrastText,
      });
      expect(shades(ui.palette.success)).toEqual(pick(mui.success));
      expect(shades(ui.palette.warning)).toEqual(pick(mui.warning));
      expect(shades(ui.palette.info)).toEqual(pick(mui.info));
      expect(shades(ui.palette.danger)).toEqual(pick(mui.error));
    });

    it('text, surfaces, divider and action tints', () => {
      expect(ui.palette.text).toEqual({
        primary: mui.text.primary,
        secondary: mui.text.secondary,
        disabled: mui.text.disabled,
      });
      expect(ui.palette.background).toEqual({
        default: mui.background.default,
        paper: mui.background.paper,
      });
      expect(ui.palette.divider).toBe(mui.divider);
      expect(ui.palette.action).toEqual({
        active: mui.action.active,
        hover: mui.action.hover,
        selected: mui.action.selected,
        disabled: mui.action.disabled,
        disabledBackground: mui.action.disabledBackground,
        focus: mui.action.focus,
      });
    });

    it('the grey ramp', () => {
      for (const step of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const) {
        expect(ui.palette.grey[step]).toBe(mui.grey[step]);
      }
    });
  });

  it.each(['#6366F1', '#26a69a', '#ffeb3b', '#1a1a1a', 'rgb(10, 120, 200)'])(
    'augmentColor(%s) is MUI augmentColor',
    (main) => {
      const expected = createTheme().palette.augmentColor({ color: { main } });
      expect(augmentColor(main)).toEqual({
        main: expected.main,
        light: inFormOf(expected.main, expected.light),
        dark: inFormOf(expected.main, expected.dark),
        contrastText: expected.contrastText,
      });
    },
  );

  it('keeps the shades a seed spells out', () => {
    expect(augmentColor({ main: '#111111', light: '#222222', dark: '#000000', contrastText: '#fff' })).toEqual({
      main: '#111111',
      light: '#222222',
      dark: '#000000',
      contrastText: '#fff',
    });
  });

  it('flips contrast text at MUI threshold', () => {
    expect(contrastText('#fff', 3)).toBe('rgba(0, 0, 0, 0.87)');
    expect(contrastText('#000', 3)).toBe('#fff');
    expect(contrastText('#6366F1', 3)).toBe(createTheme().palette.getContrastText('#6366F1'));
  });

  it('spacing and radius are MUI defaults', () => {
    const built = createUiTheme();
    expect(built.spacing(1)).toBe(8);
    expect(built.spacing(2.5)).toBe(20);
    expect(built.radius.md).toBe(createTheme().shape.borderRadius);
    expect(built.radius.lg).toBe(8);
  });

  it('unset density is normal, factor 1 — today\'s spacingUnit/fieldHeight literals, byte-for-byte (FUT-2765)', () => {
    expect(createUiTheme().density).toEqual({ level: 'normal', factor: 1 });
    // `spacingUnit`/`fieldHeight` above already pin the NUMBERS; this pins the
    // reported density that now derives them.
  });

  it('draws every field with one radius, 8 unless the host picks another', () => {
    expect(createUiTheme().radius.field).toBe(DEFAULT_FIELD_RADIUS);
    expect(DEFAULT_FIELD_RADIUS).toBe(8);
    expect(createUiTheme({ fieldRadius: 12 }).radius.field).toBe(12);
  });

  it('stands every field at one height, a multiple of the default font size', () => {
    expect(DEFAULT_FIELD_HEIGHT).toBe(2.5);
    expect(createUiTheme().fieldHeight).toBe(2.5);
    expect(createUiTheme({ fieldHeight: 3 }).fieldHeight).toBe(3);
    // `sm` and `md` are the standard; `xs` compact, `lg` and `xl` roomy.
    expect(fieldHeightPx(2.5, 'md')).toBe(40);
    expect(fieldHeightPx(2.5, 'sm')).toBe(40);
    expect(fieldHeightRem(2.5, 'xs')).toBe(2);
    expect(fieldHeightRem(2.5, 'lg')).toBe(3);
    expect(fieldHeightRem(2.5, 'xl')).toBe(3.5);
    // A value no one could lay out falls back to the default.
    for (const bad of [0, -1, Number.NaN, undefined]) expect(resolveFieldHeight(bad)).toBe(2.5);
  });

  it('px() writes the rem string the web components write', () => {
    expect(px(16)).toBe('1rem');
    expect(px(12)).toBe('0.75rem');
    expect(px(18)).toBe('1.125rem');
  });

  it('honours a host seed and an overridden surface', () => {
    const ui = createUiTheme({
      mode: 'dark',
      palette: { primary: '#26a69a', background: { default: '#0b0b0b' } },
    });
    expect(ui.palette.primary.main).toBe('#26a69a');
    expect(ui.palette.background.default).toBe('#0b0b0b');
    expect(ui.palette.background.paper).toBe('#121212');
  });
});

describe('inkOver — the ink for a fill that is not one colour (FUT-1924)', () => {
  const WHITE = '#fff';
  const DARK = 'rgba(0, 0, 0, 0.87)';

  it('stops labelling a pale tenant brand in white', () => {
    // A real seeded tenant's hex. White on it is 1.76:1, which is the defect
    // this exists for; MUI's own rule already refuses it, and agrees here.
    expect(inkOver(['#7ED957'], WHITE, 4.5)).toBe(DARK);
    expect(inkOver(['#7ED957'], WHITE, 4.5)).toBe(contrastText('#7ED957', 3));
  });

  it('takes whichever ink survives the WORSE of the fills', () => {
    // MUI's own success pair, which is as far apart as a gradient gets: white
    // is 2.78:1 on `light` and dark ink 2.66:1 on `dark`. Neither is good, and
    // white is the one that is less bad — which is not the answer either fill
    // gives on its own (`contrastText('#4caf50', 3)` is dark ink).
    expect(inkOver(['#4caf50', '#1b5e20'], WHITE, 4.5)).toBe(WHITE);
    expect(contrastText('#4caf50', 3)).toBe(DARK);
  });

  it('does NOT follow contrastText\'s preference for white', () => {
    // The deliberate divergence, and the reason this is not just
    // `contrastText(lightest)`: MUI takes white wherever white clears 3:1,
    // which is a brand-feel threshold. Here white clears it at 3.86:1 and dark
    // ink is still better, at 5.44:1.
    const fill = '#0288d1';

    expect(contrastText(fill, 3)).toBe(WHITE);
    expect(getContrastRatio(DARK, fill)).toBeGreaterThan(getContrastRatio(WHITE, fill));
    expect(inkOver([fill], WHITE, 4.5)).toBe(DARK);
  });

  it('returns the better of two bad inks rather than throwing', () => {
    /*
      White to black is the widest a gradient gets: both inks bottom out at
      1.00 against one end, so there is no better answer and the only thing
      worth asserting is that a caller still gets a colour. The version of this
      case that read `expect([WHITE, DARK]).toContain(…)` asserted nothing at
      all — `inkOver` can return nothing else, for any input.
    */
    expect(inkOver(['#ffffff', '#000000'], WHITE, 4.5)).toMatch(/^(#fff|rgba\(0, 0, 0, 0\.87\))$/u);

    // The case that DOES have a less bad ink, asserted as such: white is
    // 2.78:1 on the light end where dark ink is 2.66:1 on the dark one.
    expect(inkOver(['#4caf50', '#1b5e20'], DARK, 4.5)).toBe(WHITE);
  });

  it('falls back rather than throwing on a colour it cannot decompose', () => {
    // `getContrastRatio` throws on a format it does not know, and a throw
    // inside an emotion style function takes the render down with it.
    expect(inkOver(['rebeccapurple'], '#123456', 4.5)).toBe('#123456');
  });
});
