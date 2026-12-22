import { createTheme } from '@12-apps/ui/mui/styles';
import { createUiTheme, themeContrast } from '@12-apps/ui/tokens';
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

  it('at contrast.text 3 is the palette MUI derives from the tokens', () => {
    const web = createAppTheme(mode, { contrast: { text: 3 } }).palette;
    const { primary, secondary } = DEFAULT_THEME_TOKENS[mode];
    const mui = createTheme({ palette: { mode, primary: { main: primary }, secondary: { main: secondary } } }).palette;
    expect(web.primary).toEqual(mui.primary);
    expect(web.secondary).toEqual(mui.secondary);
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
