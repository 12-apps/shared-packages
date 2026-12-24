import { createTheme } from '@12-apps/ui/mui/styles';
import { createUiTheme, densityThemeOptions, themeContrast, themeHoverFill } from '@12-apps/ui/tokens';
import { describe, expect, it } from 'vitest';

import { createAppTheme, DEFAULT_THEME_TOKENS } from '../theme';

/**
 * ONE SET OF SEEDS, ONE CONTRAST, ONE PAIR OF COLOURS (FUT-8028): the web
 * theme this factory builds and the `UiTheme` the native renderer reads
 * compute the same `main` and `contrastText`.
 */
const MODES = ['light', 'dark'] as const;
const SEEDS = ['#6366F1', '#8B5CF6', '#7ED957', '#112233', '#808080', '#000000', '#ffffff'];
const pair = (role: { main: string; contrastText: string }) => ({ main: role.main, contrastText: role.contrastText });
const asHex = (rgb: string) =>
  `#${(rgb.match(/\d+/gu) ?? []).map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`;
/** MUI writes a derived step as `rgb()`; a role typed in hex leaves this theme in hex. */
const inHex = <R extends { light: string; dark: string }>(role: R) => ({
  ...role,
  light: asHex(role.light),
  dark: asHex(role.dark),
});

describe.each(MODES)('the web and the native theme, %s', (mode) => {
  it.each([undefined, 3, 4.5, 7])('agree on the default tokens at contrast.text %s', (text) => {
    const web = createAppTheme(mode, { contrast: { text } }).palette;
    const native = createUiTheme({ mode, contrast: { text } }).palette;
    expect(web.primary).toMatchObject(native.primary);
    expect(web.secondary).toMatchObject(native.secondary);
  });

  it.each(SEEDS)('agree on %s as a token and as a stated semantic', (seed) => {
    for (const text of [3, 4.5, 7]) {
      const web = createAppTheme(mode, {
        contrast: { text },
        tokens: { [mode]: { primary: seed, secondary: seed } },
        semantics: { [mode]: { success: seed, error: seed } },
      }).palette;
      const native = createUiTheme({
        mode,
        contrast: { text },
        palette: { primary: seed, secondary: seed, success: seed, danger: seed },
      }).palette;
      expect(pair(web.primary)).toEqual(pair(native.primary));
      expect(pair(web.secondary)).toEqual(pair(native.secondary));
      expect(pair(web.success)).toEqual(pair(native.success));
      expect(pair(web.error)).toEqual(pair(native.danger));
    }
  });

  it('agree on a translucent seed, whose ink and hover are chosen on the paper the host states', () => {
    const seed = 'rgba(21, 101, 192, 0.6)';
    const ground = mode === 'light' ? { default: '#FAFAFA', paper: '#121212' } : { default: '#121212', paper: '#FAFAFA' };
    const web = createAppTheme(mode, { background: { [mode]: ground }, tokens: { [mode]: { primary: seed, secondary: seed } } }).palette;
    const native = createUiTheme({ mode, palette: { primary: seed, background: ground } }).palette;
    expect(pair(web.primary)).toEqual(pair(native.primary));
    expect(web.primary.main).toBe(seed);
    expect(web.primary.hover).toBe(native.primary.hover);
  });

  it('at contrast 3 and 1 is the palette MUI derives from the tokens', () => {
    const web = createAppTheme(mode, { contrast: { text: 3, nonText: 1 } }).palette;
    const { primary, secondary } = DEFAULT_THEME_TOKENS[mode];
    const mui = createTheme({ palette: { mode, primary: { main: primary }, secondary: { main: secondary } } }).palette;
    // `hover` is this package's own shade beside MUI's four.
    expect(web.primary).toMatchObject(inHex(mui.primary));
    expect(web.secondary).toMatchObject(inHex(mui.secondary));
  });
});

describe('createAppTheme({ contrast })', () => {
  it('declares it on the theme it builds, resolved, with and without density', () => {
    expect(createAppTheme('light').contrast).toEqual({ text: 4.5, large: 3, nonText: 3 });
    expect(themeContrast(createAppTheme('dark', { contrast: { text: 7 } })).text).toBe(7);
    expect(createAppTheme('light', { contrast: { text: Number.NaN } }).contrast?.text).toBe(4.5);
  });

  it('holds a tenant seed on the page at the number the theme states', () => {
    const lime = (text: number) =>
      createAppTheme('light', { override: { primary: '#7ED957' }, contrast: { text } }).palette.primary;
    for (const text of [3, 4.5, 7]) expect(seen(lime(text).main, '#FFFFFF')).toBeGreaterThanOrEqual(text);
    expect(lime(7).light).toBe('#7ED957');
  });

  it('calculates the anchors it supplies itself as it does any role', () => {
    expect(createAppTheme('light').palette.success).toMatchObject({ main: '#2e7d32', contrastText: '#fff' });
    const { main, contrastText } = createAppTheme('light').palette.warning;
    expect(main).toBe('#ed6c02');
    expect(seen(contrastText, main)).toBeGreaterThanOrEqual(4.5);
  });
});

/** A role is text on the page too, so the page decides whether the fill or the ink moves. */
describe('the page the host paints decides the pair', () => {
  const inkOf = (options: Parameters<typeof createAppTheme>[1]): string => createAppTheme('light', options).palette.secondary.contrastText;
  const DARK_INK = 'rgba(0, 0, 0, 0.87)';

  it('keeps white on the default page and turns the ink on a dark one, stated as background or as surface', () => {
    expect(inkOf({})).toBe('#fff');
    expect(inkOf({ background: { light: { default: '#121212', paper: '#1e1e1e' } } })).toBe(DARK_INK);
    expect(inkOf({ surface: { light: '#121212' } })).toBe(DARK_INK);
  });

  it('reads a stated semantic on the same page', () => {
    const errorInk = (surface: string): string =>
      createAppTheme('light', { surface: { light: surface }, semantics: { light: { error: '#8B5CF6' } } }).palette.error.contrastText;
    expect(errorInk('#FFFFFF')).toBe('#fff');
    expect(errorInk('#121212')).toBe(DARK_INK);
  });
});

/** The unrounded WCAG ratio of `ink` laid over `fill`; `contrastRatio` reads opaque hex only, and MUI's dark ink is neither. */
const seen = (ink: string, fill: string): number => {
  const rgba = (color: string): number[] =>
    color.startsWith('#')
      ? (color.length === 4 ? [...color.slice(1)].map((c) => c + c) : (color.slice(1).match(/../g) ?? [])).map((c) => parseInt(c, 16))
      : (color.match(/[\d.]+/g) ?? []).map(Number);
  const [top, under] = [rgba(ink), rgba(fill)];
  const alpha = top[3] ?? 1;
  const luminance = (rgb: number[]): number =>
    rgb.reduce((sum, v, i) => sum + (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4) * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
  const [a, b] = [[0, 1, 2].map((i) => (top[i] ?? 0) * alpha + (under[i] ?? 0) * (1 - alpha)), under.slice(0, 3)].map(luminance) as [number, number];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/**
 * THE HOVERED FILL HOLDS TOO (FUT-8028). A dark tenant brand carries MUI's dark
 * ink on `main` and a `dark` shade 30% deeper, where that ink read 2.7:1.
 */
describe.each([
  ['without density', {}],
  ['with density', { density: 'compact', densityTheme: densityThemeOptions }],
] as const)('the hover fill, %s', (_name, density) => {
  const TENANTS = ['#1565C0', '#D42B1F', '#0E9F6E', '#7ED957', '#6366F1', '#808080'];

  it.each(MODES)('holds the declared ratio under the ink of a %s tenant', (mode) => {
    for (const primary of TENANTS) {
      for (const text of [4.5, 7]) {
        const { palette } = createAppTheme(mode, { ...density, override: { primary }, contrast: { text } });
        expect(seen(palette.primary.contrastText, palette.primary.hover ?? ''), `${primary} at ${text}`).toBeGreaterThanOrEqual(text);
        expect(palette.primary.hover).not.toBe(palette.primary.main);
      }
    }
  });

  it('declares contrast.text 7 on the theme and holds the default roles at it', () => {
    const theme = createAppTheme('light', { ...density, contrast: { text: 7 } });
    expect(themeContrast(theme).text).toBe(7);
    for (const role of [theme.palette.primary, theme.palette.secondary]) {
      expect(seen(role.contrastText, role.main)).toBeGreaterThanOrEqual(7);
      expect(seen(role.contrastText, themeHoverFill(theme, role))).toBeGreaterThanOrEqual(7);
    }
  });

  it('puts MUI\'s own solids on it, under what the host states for them', () => {
    const own = { props: { variant: 'text' as const }, style: { opacity: 0.9 } };
    const { components } = createAppTheme('light', { ...density, components: { MuiButton: { variants: [own], defaultProps: { disableRipple: true } } } });
    for (const name of ['MuiButton', 'MuiFab', 'MuiChip', 'MuiPaginationItem'] as const) {
      expect(components?.[name]?.variants?.length, name).toBeGreaterThan(0);
    }
    expect(components?.MuiButton?.variants?.at(-1)).toEqual(own);
    expect(components?.MuiButton?.defaultProps).toEqual({ disableRipple: true });
  });
});
