/**
 * One tenant's brand is one colour in the browser and in the app: the native
 * `createAppTheme` against the web's, read through `@12-apps/ui`'s own bridge.
 */
import { describe, expect, it } from 'vitest';

import { uiThemeFromMui } from '@12-apps/ui/provider';
import { densityThemeOptions, resolveContrast } from '@12-apps/ui/tokens';

import { contrastRatio, DEFAULT_SURFACES } from '../../core/brand-palette';
import { createAppTheme as createWebTheme } from '../theme';
import { createAppTheme as createNativeTheme } from '../theme.native';
import type { SharedThemeOptions } from '../theme-tokens';

const CASES: [string, SharedThemeOptions][] = [
  ['no options', {}],
  ['a dark brand seed', { override: { primary: '#0a5c36' } }],
  ['a pale brand seed the contrast rule corrects', { override: { primary: '#ffe066', secondary: '#f3c7d9' } }],
  ['a stated contrast over two brand seeds', { contrast: { text: 7, brand: 3 }, override: { primary: '#ffe066', secondary: '#7a9bd1' } }],
  ['a stated divider', { divider: { light: '#c0c0c0', dark: '#404040' } }],
];

describe.each(['light', 'dark'] as const)('the native theme, %s', (mode) => {
  it.each(CASES)("has the web theme's colours with %s", (_name, options) => {
    const web = uiThemeFromMui(createWebTheme(mode, options));
    const native = createNativeTheme(mode, options);
    expect(native.mode).toBe(mode);
    expect(native.palette).toEqual(web.palette);
  });

  it("reads the web theme's contrast, brand as typed and caption fade", () => {
    const options: SharedThemeOptions = { contrast: { text: 7, brand: 3 }, captionFade: false, override: { primary: '#ffe066' } };
    const web = uiThemeFromMui(createWebTheme(mode, options));
    const native = createNativeTheme(mode, options);
    expect(resolveContrast(native.contrast)).toEqual(resolveContrast(web.contrast));
    expect(resolveContrast(native.contrast)).toMatchObject({ text: 7, brand: 3 });
    expect(native.captionFade).toBe(false);
    expect(web.captionFade).toBe(false);
    expect(native.palette.primary.declared?.main).toBe('#ffe066');
    expect(contrastRatio(native.palette.primary.main, DEFAULT_SURFACES[mode])).toBeGreaterThanOrEqual(7);
  });

  it('states no fade the host did not, and the default contrast', () => {
    const native = createNativeTheme(mode);
    expect(resolveContrast(native.contrast)).toEqual(resolveContrast(uiThemeFromMui(createWebTheme(mode)).contrast));
    expect(native.captionFade).toBeUndefined();
  });

  it.each<SharedThemeOptions>([
    { fieldRadius: 12, fieldHeight: 6 },
    { density: 'compact' },
    { density: 'comfortable', fieldHeight: 6 },
  ])('has the size the host asked for: %o', (options) => {
    // The web takes density's MUI half from the host; the app's theme needs none.
    const web = uiThemeFromMui(createWebTheme(mode, { ...options, densityTheme: densityThemeOptions }));
    const native = createNativeTheme(mode, options);
    expect(native.radius.field).toBe(web.radius.field);
    expect(native.fieldHeight).toEqual(web.fieldHeight);
    expect(native.density).toEqual(web.density);
    expect(native.spacing(2)).toBe(web.spacing(2));
  });
});
