/**
 * A ROLE OF THE THEME, SOLID, AT REST AND HOVERED (FUT-8028): its fill, the ink
 * on both and what stays as typed. The calculation itself is read in `pair.test.ts`.
 *
 * `dark` is text and border on the page and stays; `hover` is the fill.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { blend } from '../color';
import { pageGrounds, paintedOver } from '../hold-contrast';
import { solidRole, themeHoverFill } from '../palette-role';
import { augmentColor, createUiTheme, paletteRole, type UiThemeMode } from '../theme';
import { channelShift, exactSeen } from './measure';

const MODES: UiThemeMode[] = ['light', 'dark'];
const RATIOS = [3, 4.5, 7];
const DARK_INK = 'rgba(0, 0, 0, 0.87)';
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

/** A 6 x 6 x 6 cube, and seeds MUI's rounded luminance passed under the ratio. */
const STEPS = [0, 51, 102, 153, 204, 255];
const CUBE = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `rgb(${r}, ${g}, ${b})`)));
const ROUNDED = ['#008769', '#1e875a', '#3c78c3', '#966987', '#e13c2d', '#87871e', '#f05af0', '#87e196', '#ff782d'];
const SEEDS = [...CUBE, ...ROUNDED];
const PAGES = { light: ['#FAFAFA', '#fff'], dark: ['#121212', '#1E1E1E'] } as const;

describe.each(MODES)('a seeded role on the %s page', (mode) => {
  const [page, paper] = PAGES[mode];

  describe.each(RATIOS)('at contrast.text %s', (text) => {
    const seeded = () => SEEDS.map((seed) => ({ seed, role: paletteRole(seed, { text }, page, paper) }));

    it('is never under it, and stands on the page and the paper, at rest or hovered', () => {
      const under = seeded().filter(({ role }) =>
        [role.main, String(role.hover)].some(
          (fill) => exactSeen(role.contrastText, fill) < text || [page, paper].some((ground) => exactSeen(fill, ground) < 3),
        ),
      );
      expect(under).toEqual([]);
    });

    it('keeps `dark` as the text and border shade, and the pair as typed, whatever the fill does', () => {
      for (const { seed, role } of seeded()) {
        const raw = augmentColor(seed);
        expect(role.dark).toBe(raw.dark);
        const moved = role.main !== raw.main || role.contrastText !== raw.contrastText;
        expect(role.declared).toEqual(moved ? expect.objectContaining({ main: raw.main, contrastText: raw.contrastText }) : undefined);
      }
    });
  });
});

describe.each(MODES)('the default %s theme', (mode) => {
  it.each(RATIOS)('every role holds, and its hover shows, at %s', (text) => {
    const theme = createUiTheme({ mode, contrast: { text } });
    for (const key of ROLES) {
      const { main, hover, contrastText } = solidRole(theme, theme.palette[key]);
      for (const fill of [main, hover]) {
        expect(exactSeen(contrastText, fill), key).toBeGreaterThanOrEqual(text);
        for (const ground of pageGrounds(theme)) expect(exactSeen(fill, ground), key).toBeGreaterThanOrEqual(3);
      }
      expect(channelShift(main, hover), key).toBeGreaterThanOrEqual(8);
    }
  });
});

/** A see-through fill reads lower on a ground the theme does not know: 8.09 on main, 5.00 on a card of the brand. */
describe('a see-through seed is painted opaque under an ink', () => {
  const SEE_THROUGH = ['rgba(21, 101, 192, 0.6)', 'rgba(99, 102, 241, 0.5)', '#6366F180', 'rgba(200, 60, 60, 0.8)', 'hsla(158, 84%, 34%, 0.6)'];
  const cases = MODES.flatMap((mode) => RATIOS.flatMap((text) => SEE_THROUGH.map((seed) => ({ mode, text, seed }))));

  it.each(cases)('$mode, $seed at $text: holds at rest and hovered on whatever is behind it', ({ mode, text, seed }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: { primary: seed } });
    const { background } = theme.palette;
    const primary = solidRole(theme, theme.palette.primary);
    for (const behind of [background.default, background.paper, '#fff', '#000', '#8B5CF6']) {
      for (const fill of paintedOver([primary.main, primary.hover], [behind])) {
        expect(exactSeen(primary.contrastText, fill)).toBeGreaterThanOrEqual(text);
      }
    }
    expect(primary.hover).not.toBe(primary.main);
  });

  it.each(cases)('$mode, $seed at $text: the hover the role carries reads under the ink it carries', ({ mode, text, seed }) => {
    const { contrastText, hover } = createUiTheme({ mode, contrast: { text }, palette: { primary: seed } }).palette.primary;
    expect(exactSeen(contrastText, String(hover))).toBeGreaterThanOrEqual(text);
  });

  it('as text, a border or a tint it stays as typed, its other shades as they show on the paper', () => {
    const seed = 'rgba(21, 101, 192, 0.6)';
    const theme = createUiTheme({ palette: { primary: seed } });
    const { primary, background } = theme.palette;
    const { main, light, dark } = augmentColor(seed);
    expect(primary).toMatchObject({ main, light, dark });
    const painted = solidRole(theme, primary);
    expect([painted.light, painted.dark]).toEqual(paintedOver([light, dark], [background.paper]));
    expect(primary.declared).toMatchObject({ main: seed, contrastText: '#fff' });
  });

  it.each([
    ['light', DARK_INK],
    ['dark', '#fff'],
  ] as const)('%s: the ink of the role as typed reads over the page and the paper', (mode, ink) => {
    const [page, paper] = PAGES[mode];
    const role = paletteRole('rgba(21, 101, 192, 0.6)', undefined, page, paper);
    expect(role.contrastText).toBe(ink);
    for (const under of [page, paper]) expect(exactSeen(ink, blend(under, 'rgb(21, 101, 192)', 0.6))).toBeGreaterThanOrEqual(4.5);
  });

  it('under a declared 7 it takes full black where the softer ink misses it', () => {
    const inkAt = (text: number) => createUiTheme({ contrast: { text }, palette: { primary: 'rgba(21, 101, 192, 0.6)' } }).palette.primary.contrastText;
    expect(inkAt(7)).toBe('#000');
    expect(inkAt(4.5)).toBe(DARK_INK);
  });
});

describe('a role with no `hover`', () => {
  it('a bare MUI theme: each role paints a pair that holds', () => {
    for (const mode of MODES) {
      const theme = createTheme({ palette: { mode, primary: { main: '#0E9F6E', contrastText: DARK_INK } } });
      const { palette } = theme;
      for (const role of [palette.primary, palette.secondary, palette.success, palette.warning, palette.info, palette.error]) {
        expect(role.hover).toBeUndefined();
        const { contrastText, hover } = solidRole(theme, role);
        expect(hover).toMatch(/^(#|rgb)/);
        expect(exactSeen(contrastText, hover)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('reads the ratio its theme declares', () => {
    const role = { main: '#5B57E0', dark: '#5552d0', contrastText: '#fff' };
    expect(themeHoverFill(createTheme(), role)).not.toBe(themeHoverFill(createTheme({ contrast: { text: 7 } }), role));
    expect(exactSeen('#fff', themeHoverFill(createTheme({ contrast: { text: 7 } }), role))).toBeGreaterThanOrEqual(7);
  });
});

describe('a `hover` the host states', () => {
  const seed = { main: '#4F46E5', hover: '#123456' };

  it('is kept where it holds, as a stated `contrastText` is', () => {
    expect(paletteRole(seed, undefined, ...PAGES.light).hover).toBe('#123456');
    const ui = createUiTheme({ palette: { primary: seed, success: seed } });
    expect([ui.palette.primary.hover, ui.palette.success.hover]).toEqual(['#123456', '#123456']);
  });

  it('is calculated where it does not hold under the ink', () => {
    const { contrastText, hover } = paletteRole({ ...seed, hover: '#A5B4FC' }, undefined, ...PAGES.light);
    expect(hover).not.toBe('#A5B4FC');
    expect(exactSeen(contrastText, String(hover))).toBeGreaterThanOrEqual(4.5);
  });

  it('crosses the MUI bridge both ways, on the one `hover` MUI palettes and `UiPaletteColor` share', () => {
    const mui = createTheme(muiThemeOptionsFrom(createUiTheme({ palette: { primary: seed } })));
    // No cast on either side: the augmentation in `tokens/contrast` types it.
    const web: string | undefined = mui.palette.primary.hover;
    const native: string | undefined = uiThemeFromMui(mui).palette.primary.hover;
    expect([web, native]).toEqual(['#123456', '#123456']);
    expect(createTheme({ palette: { primary: seed } }).palette.primary.hover).toBe('#123456');
  });
});

describe('the page is the theme\'s own background', () => {
  it.each(['primary', 'success', 'warning', 'info', 'danger'] as const)('a %s stands on the ground its host states, under a light mode too', (key) => {
    const theme = createUiTheme({ palette: { [key]: '#1E3A8A', background: { default: '#121212', paper: '#1E1E1E' } } });
    const { main, contrastText } = theme.palette[key];
    expect(main).not.toBe('#1E3A8A');
    expect(exactSeen(contrastText, main)).toBeGreaterThanOrEqual(4.5);
    for (const ground of pageGrounds(theme)) expect(exactSeen(main, ground)).toBeGreaterThanOrEqual(3);
  });
});

it('the default dark brand is the seed, untouched', () => {
  const { primary, secondary } = createUiTheme({ mode: 'dark' }).palette;
  expect([primary.main, primary.contrastText, secondary.main, secondary.contrastText]).toEqual(['#818CF8', DARK_INK, '#A78BFA', DARK_INK]);
});
