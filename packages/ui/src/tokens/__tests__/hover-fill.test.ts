/**
 * THE FILL UNDER THE INK OF A HOVERED OR PRESSED SOLID (FUT-8028).
 *
 * `dark` is text and border on the page and stays; `hover` is the fill, and it
 * holds the ratio the theme declares for every role, seed and mode.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom, uiThemeFromMui } from '../../provider/mui-bridge';
import { themeHoverFill } from '../contrast';
import { pageGrounds, paintedOver } from '../hold-contrast';
import { filledPair, hoverFill, hoverUnderInk, solidHover } from '../hover-fill';
import { opaqueRole } from '../palette-role';
import { augmentColor, createUiTheme, paletteRole, type UiThemeMode } from '../theme';
import { channelShift, exactSeen } from './measure';

const MODES: UiThemeMode[] = ['light', 'dark'];
const RATIOS = [3, 4.5, 7];
const DARK_INK = 'rgba(0, 0, 0, 0.87)';

/** A 6 x 6 x 6 cube, and seeds MUI's rounded luminance passed under the ratio. */
const STEPS = [0, 51, 102, 153, 204, 255];
const CUBE = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => `rgb(${r}, ${g}, ${b})`)));
const ROUNDED = ['#008769', '#1e875a', '#3c78c3', '#966987', '#e13c2d', '#87871e', '#f05af0', '#87e196', '#ff782d'];
const LIGHT = ['#FAFAFA', '#fff'] as const;
const SEEDS = [...CUBE, ...ROUNDED];

describe.each(RATIOS)('a seeded role at contrast.text %s', (text) => {
  const seeded = () => SEEDS.map((seed) => ({ seed, role: paletteRole(seed, text, ...LIGHT) }));

  it('is never under it, unrounded, at rest or hovered', () => {
    const under = seeded().filter(
      ({ role }) =>
        exactSeen(role.contrastText, role.main) < text || exactSeen(role.contrastText, String(role.hover)) < text,
    );
    expect(under).toEqual([]);
  });

  it('shows a hover other than its rest', () => {
    // A seed next to black has nowhere darker to go and white already holds: MUI's own `dark`, as before.
    const still = seeded().filter(({ seed, role }) => seed !== 'rgb(0, 0, 0)' && channelShift(role.main, String(role.hover)) < 8);
    expect(still).toEqual([]);
  });

  it('keeps `dark` as the text and border shade, whatever the fill does', () => {
    for (const { seed, role } of seeded()) expect(role.dark).toBe(augmentColor(seed).dark);
  });

  it('hovers on `dark` where that already holds under an ink that did not move', () => {
    const kept = seeded().filter(({ role, seed }) => {
      const raw = augmentColor(seed);
      return role.main === raw.main && role.contrastText === raw.contrastText && exactSeen(raw.contrastText, raw.dark) >= text + 0.05;
    });
    expect(kept.length).toBeGreaterThan(20);
    for (const { role } of kept) expect(role.hover).toBe(role.dark);
  });
});

describe.each(MODES)('the default %s theme', (mode) => {
  it.each(RATIOS)('its two brand roles hold a hover that shows at %s', (text) => {
    const { palette } = createUiTheme({ mode, contrast: { text } });
    for (const role of [palette.primary, palette.secondary]) {
      expect(exactSeen(role.contrastText, String(role.hover))).toBeGreaterThanOrEqual(text);
      expect(channelShift(role.main, String(role.hover))).toBeGreaterThanOrEqual(8);
    }
  });

  it.each(RATIOS)('its stock semantic roles too, their `main` and `dark` as declared, at %s', (text) => {
    const { palette } = createUiTheme({ mode, contrast: { text } });
    for (const key of ['success', 'warning', 'info', 'danger', 'neutral'] as const) {
      expect(exactSeen(palette[key].contrastText, String(palette[key].hover))).toBeGreaterThanOrEqual(text);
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
    const primary = opaqueRole(theme, theme.palette.primary);
    for (const behind of [background.default, background.paper, '#fff', '#000', '#8B5CF6']) {
      for (const fill of paintedOver([primary.main, primary.hover!], [behind])) {
        expect(exactSeen(primary.contrastText, fill)).toBeGreaterThanOrEqual(text);
      }
    }
    expect(primary.hover).not.toBe(primary.main);
  });

  it('is a colour its label and the page both read, its other shades as they show on the paper; as text, a border or a tint it stays as typed', () => {
    const seed = 'rgba(21, 101, 192, 0.6)';
    const theme = createUiTheme({ palette: { primary: seed } });
    const { primary, background } = theme.palette;
    const { main, light, dark } = augmentColor(seed);
    expect(primary).toMatchObject({ main, light, dark });
    const painted = opaqueRole(theme, primary);
    expect(painted.main).toBe('rgb(82, 117, 156)');
    expect([painted.light, painted.dark]).toEqual(paintedOver([light, dark], [background.paper]));
    expect(primary.declared).toEqual({ main: seed, contrastText: '#fff' });
  });

  it('is kept as given in the palette where the ink is stated', () => {
    const stated = { main: 'rgba(21, 101, 192, 0.6)', contrastText: '#fff' };
    expect(paletteRole(stated, 7, '#FAFAFA', '#fff')).toMatchObject(stated);
  });
});

it('a translucent seed under a declared 7 takes full black where the softer ink misses it', () => {
  const role = (text: number) => createUiTheme({ contrast: { text }, palette: { primary: 'rgba(21, 101, 192, 0.6)' } }).palette.primary.contrastText;
  expect(role(7)).toBe('#000');
  expect(role(4.5)).toBe('rgba(0, 0, 0, 0.87)');
});

describe('a role with no `hover`', () => {
  it('a bare MUI theme: each role paints a defined fill that holds under its ink', () => {
    for (const mode of MODES) {
      const { palette } = createTheme({ palette: { mode, primary: { main: '#0E9F6E', contrastText: DARK_INK } } });
      for (const role of [palette.primary, palette.secondary, palette.success, palette.warning, palette.info, palette.error]) {
        expect(role.hover).toBeUndefined();
        const fill = themeHoverFill(createTheme({ palette: { mode } }), role);
        expect(fill).toMatch(/^(#|rgb)/);
        expect(exactSeen(role.contrastText, fill)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('a palette stated by hand: `dark` where it holds, computed where it does not', () => {
    const holds = { main: '#1565C0', dark: '#0D47A1', contrastText: '#fff' };
    expect(hoverFill(holds, 4.5, LIGHT)).toBe('#0D47A1');
    const fails = { main: '#0E9F6E', dark: '#0A6F4D', contrastText: DARK_INK };
    expect(hoverFill(fails, 4.5, LIGHT)).not.toBe('#0A6F4D');
    expect(exactSeen(DARK_INK, hoverFill(fails, 4.5, LIGHT))).toBeGreaterThanOrEqual(4.5);
  });

  it('reads the ratio its theme declares', () => {
    const role = { main: '#5B57E0', dark: '#3F3D9C', contrastText: '#fff' };
    const strict = { ...role, dark: '#5552d0' };
    expect(themeHoverFill(createTheme(), strict)).toBe('#5552d0');
    expect(exactSeen('#fff', themeHoverFill(createTheme({ contrast: { text: 7 } }), strict))).toBeGreaterThanOrEqual(7);
  });
});

describe('a `hover` the host states', () => {
  const seed = { main: '#6366F1', hover: '#123456' };

  it('is kept, as a stated `contrastText` is', () => {
    expect(paletteRole(seed, 4.5, ...LIGHT).hover).toBe('#123456');
    expect(paletteRole({ ...seed, contrastText: '#fff' }, 7, ...LIGHT).hover).toBe('#123456');
    const ui = createUiTheme({ palette: { primary: seed, success: seed } });
    expect([ui.palette.primary.hover, ui.palette.success.hover]).toEqual(['#123456', '#123456']);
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

describe('solidHover', () => {
  it('is the role\'s own `hover` for the pair the role paints', () => {
    const role = createUiTheme().palette.secondary;
    expect(solidHover(role, { ink: role.contrastText, fill: role.main }, 4.5, LIGHT)).toBe(role.hover);
  });

  it('is computed for a pair the button had to hold itself, and shows', () => {
    const role = { main: '#0E9F6E', dark: '#0A6F4D', contrastText: '#fff' };
    const rest = { ink: DARK_INK, fill: '#0E9F6E' };
    for (const text of [4.5, 6]) {
      expect(exactSeen(DARK_INK, solidHover(role, rest, text, LIGHT))).toBeGreaterThanOrEqual(text);
      expect(channelShift(rest.fill, solidHover(role, rest, text, LIGHT))).toBeGreaterThanOrEqual(8);
    }
  });
});

describe('filledPair at a declared 7', () => {
  it.each([
    ['light', 'warning'],
    ['light', 'info'],
  ] as const)('%s %s writes in full black where the softer dark ink misses it', (mode, name) => {
    const theme = createUiTheme({ mode });
    // The shades as MUI declares them: at 7 `createUiTheme` moves this fill itself (`readableStock`).
    const role = { ...theme.palette[name], hover: undefined };
    const { ink, hover } = filledPair(role, 7, pageGrounds(theme));
    expect(ink).toBe('#000');
    expect(exactSeen(ink, role.main)).toBeGreaterThan(exactSeen(DARK_INK, role.main));
    expect(exactSeen(ink, hover)).toBeGreaterThanOrEqual(7);
    expect(filledPair(role, 4.5, pageGrounds(theme)).ink).toBe(DARK_INK);
  });

  it('dark danger keeps the pair its role was given, whose rest and hover both hold and stand on the page', () => {
    const theme = createUiTheme({ mode: 'dark', contrast: { text: 7 } });
    const { danger } = theme.palette;
    const { ink, hover } = filledPair(danger, 7, pageGrounds(theme));
    expect(ink).toBe(DARK_INK);
    for (const fill of [danger.main, hover]) {
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(7);
      for (const ground of pageGrounds(theme)) expect(exactSeen(fill, ground)).toBeGreaterThanOrEqual(3);
    }
  });
});

it('hoverUnderInk steps off the rest fill where the held shade lands on it', () => {
  // White at 7 on a fill just over it: `dark`, held, would be the same colour again.
  const fill = hoverUnderInk('rgb(71, 73, 173)', 'rgb(72, 74, 174)', '#fff', 7, LIGHT);
  expect(exactSeen('#fff', fill)).toBeGreaterThanOrEqual(7);
  expect(channelShift('rgb(71, 73, 173)', fill)).toBeGreaterThanOrEqual(8);
});

it('hoverUnderInk takes the nearest step that shows where no fill stands on the page, not a held shade that sinks deeper', () => {
  // The neutral control of a dark theme that declares 7: its `dark` stood 1.86 on the page, and 2.14 on main.
  const [rest, ink, grounds] = ['#616161', '#fff', ['#121212', '#1e1e1e']] as const;
  const fill = hoverUnderInk(rest, '#424242', ink, 7, grounds);
  expect(channelShift(rest, fill)).toBeGreaterThan(0);
  expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(7);
  expect(exactSeen(fill, '#121212')).toBeGreaterThan(2.14);
  expect(exactSeen(fill, '#1e1e1e')).toBeGreaterThan(1.87);
});
