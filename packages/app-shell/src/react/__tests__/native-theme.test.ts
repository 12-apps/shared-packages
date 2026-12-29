/**
 * One tenant's brand is one colour in the browser and in the app: the native
 * `createAppTheme` against the web's, read through `@12-apps/ui`'s own bridge.
 */
import { describe, expect, it } from 'vitest';

import { uiThemeFromMui } from '@12-apps/ui/provider';
import { densityThemeOptions } from '@12-apps/ui/tokens';

import { createAppTheme as createWebTheme } from '../theme';
import { createAppTheme as createNativeTheme } from '../theme.native';
import type { SharedThemeOptions } from '../theme-tokens';

const CASES: [string, SharedThemeOptions][] = [
  ['no options', {}],
  ['a dark brand seed', { override: { primary: '#0a5c36' } }],
  ['a pale brand seed the contrast rule corrects', { override: { primary: '#ffe066', secondary: '#f3c7d9' } }],
  ['a stated divider', { divider: { light: '#c0c0c0', dark: '#404040' } }],
];

describe.each(['light', 'dark'] as const)('the native theme, %s', (mode) => {
  it.each(CASES)("has the web theme's colours with %s", (_name, options) => {
    const web = uiThemeFromMui(createWebTheme(mode, options));
    const native = createNativeTheme(mode, options);
    expect(native.mode).toBe(mode);
    expect(native.palette).toEqual(web.palette);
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
