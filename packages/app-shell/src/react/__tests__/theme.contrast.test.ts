import { createTheme } from '@12-apps/ui/mui/styles';
import { createUiTheme, densityThemeOptions, inkFor, themeContrast, themeHoverFill } from '@12-apps/ui/tokens';
import { describe, expect, it } from 'vitest';

import { contrastRatio, MIN_TEXT_CONTRAST } from '../../core/brand-palette';
import { createAppTheme, DEFAULT_THEME_TOKENS } from '../theme';

/**
 * ONE SET OF SEEDS, ONE CONTRAST, ONE PAIR OF COLOURS (FUT-8028): the web
 * theme this factory builds and the `UiTheme` the native renderer reads
 * compute the same `main` and `contrastText`.
 */
const MODES = ['light', 'dark'] as const;
const SEEDS = ['#6366F1', '#8B5CF6', '#7ED957', '#112233', '#808080', '#000000', '#ffffff'];
const pair = (role: { main: string; contrastText: string }) => ({ main: role.main, contrastText: role.contrastText });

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

  it('at contrast.text 3 is the palette MUI derives from the tokens', () => {
    const web = createAppTheme(mode, { contrast: { text: 3 } }).palette;
    const { primary, secondary } = DEFAULT_THEME_TOKENS[mode];
    const mui = createTheme({ palette: { mode, primary: { main: primary }, secondary: { main: secondary } } }).palette;
    // `hover` is this package's own shade beside MUI's four.
    expect(web.primary).toMatchObject(mui.primary);
    expect(web.secondary).toMatchObject(mui.secondary);
  });
});

describe('createAppTheme({ contrast })', () => {
  it('declares it on the theme it builds, resolved, with and without density', () => {
    expect(createAppTheme('light').contrast).toEqual({ text: 4.5, large: 3, nonText: 3 });
    expect(themeContrast(createAppTheme('dark', { contrast: { text: 7 } })).text).toBe(7);
    expect(createAppTheme('light', { contrast: { text: Number.NaN } }).contrast?.text).toBe(4.5);
  });

  it('holds a tenant seed on the page at the stricter of AA and the theme', () => {
    const lime = (text: number) =>
      createAppTheme('light', { override: { primary: '#7ED957' }, contrast: { text } }).palette.primary;
    expect(contrastRatio(lime(3).main, '#FFFFFF')).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(lime(3).main).toBe(lime(4.5).main);
    expect(contrastRatio(lime(7).main, '#FFFFFF')).toBeGreaterThanOrEqual(7);
    expect(lime(7).light).toBe('#7ED957');
  });

  it('leaves the anchors it supplies itself as MUI declares them', () => {
    expect(createAppTheme('light').palette.warning.main).toBe('#ed6c02');
    expect(createAppTheme('light').palette.warning.contrastText).toBe('#fff');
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

/** THE ROLE AS A WORD (FUT-8225): what `createUiTheme` fills in for the native renderer, on a host with grounds of its own. */
describe.each([
  ['without density', {}],
  ['with density', { density: 'compact', densityTheme: densityThemeOptions }],
] as const)('the role inks, %s', (_name, density) => {
  const background = {
    light: { default: '#EFE6D8', paper: '#FFF9F0' },
    dark: { default: '#14211B', paper: '#24382E' },
  };
  const ROLES = [
    ['primary', 'primary'],
    ['secondary', 'secondary'],
    ['success', 'success'],
    ['warning', 'warning'],
    ['info', 'info'],
    ['error', 'danger'],
  ] as const;

  describe.each(MODES)('%s', (mode) => {
    it.each([3, 4.5, 7])('are what inkFor picks and read on the page and the paper at contrast.text %s', (text) => {
      const theme = createAppTheme(mode, { ...density, background, contrast: { text } });
      for (const [role, name] of ROLES) {
        const { ink = '' } = theme.palette[role];
        expect(ink, role).toBe(inkFor(theme, { ink: name }));
        for (const ground of Object.values(background[mode])) expect(seen(ink, ground), `${role} on ${ground}`).toBeGreaterThanOrEqual(text);
      }
    });
  });
});
