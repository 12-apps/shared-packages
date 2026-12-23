import { describe, expect, it } from 'vitest';

import { createTheme } from '@12-apps/ui/mui/styles';
import { createUiTheme } from '@12-apps/ui/tokens';

import { inkOnWhite } from '../react/attention-button';

/**
 * The "+N" ball is white in every theme, so its number must read on white in
 * the dark theme too: there the dark theme's light tones (~2.6:1) are mixed
 * toward black; the light theme's approved tones are kept as they are.
 */
describe('the "+N" ink on its white ball', () => {
  const light = createTheme({ palette: { mode: 'light' } });
  const dark = createTheme({ palette: { mode: 'dark' } });

  it('keeps the light theme’s own tones', () => {
    expect(inkOnWhite(light, 'calm')).toBe(light.palette.success.main);
    expect(inkOnWhite(light, 'late')).toBe(light.palette.warning.main);
  });

  it('darkens the dark theme’s tones toward black', () => {
    expect(inkOnWhite(dark, 'calm')).toBe(`color-mix(in srgb, ${dark.palette.success.main} 65%, black)`);
    expect(inkOnWhite(dark, 'late')).toBe(`color-mix(in srgb, ${dark.palette.warning.main} 65%, black)`);
    expect(inkOnWhite(dark, 'spent')).toMatch(/^color-mix\(in srgb, color-mix\(.+\) 65%, black\)$/);
  });

  it.each(['#D97706', '#ed6c02', '#8A6408'])('starts from the declared amber where a dark theme lightened it, %s', (amber) => {
    const { palette } = createUiTheme({ mode: 'dark', palette: { warning: amber }, contrast: { text: 7 } });
    const theme = createTheme({ palette: { mode: 'dark', warning: { ...palette.warning } } });
    expect(theme.palette.warning.main).not.toBe(amber);
    expect(inkOnWhite(theme, 'late')).toBe(`color-mix(in srgb, ${amber} 65%, black)`);
    const deeper = `color-mix(in srgb, ${amber} 78%, black)`;
    expect(inkOnWhite(theme, 'spent')).toBe(`color-mix(in srgb, ${deeper} 65%, black)`);
  });
});
