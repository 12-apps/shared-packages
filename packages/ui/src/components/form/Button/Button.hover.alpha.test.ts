/**
 * A TRANSLUCENT INK IS JUDGED COMPOSITED ON ITS FILL (FUT-6356).
 *
 * The dark theme's solid danger label is `rgba(0,0,0,.87)`. `getContrastRatio`
 * reads only the rgb of a colour, so the hover helpers measured it as opaque
 * black (4.5:1 passed) while the eye sees the ink laid over the fill, which is
 * lighter and reads at 4.40:1 on rgb(163,107,99). 6.128.4 measured in a browser.
 */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { fillUnderInk, gradientHoverBrightness, inkOverWash, inkOn } from './Button.hover';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';

const ABS = { white: '#fff', black: '#000' };
const INK = 'rgba(0, 0, 0, 0.87)';
/** The dark danger paint measured in a browser on 6.128.4: fill rgb(222,137,124), hover rgb(163,107,99). */
const DANGER = { main: '#de897c', dark: '#a36b63', light: '#eba99f', contrastText: INK };

describe('translucent ink', () => {
  it('inkOn lays the ink over the fill as the eye sees it', () => {
    expect(inkOn(INK, '#ffffff')).toBe('rgb(33, 33, 33)');
    expect(inkOn('#123456', '#ffffff')).toBe('#123456');
  });

  it('inkOn reads an hsla ink as its rgb before laying it over the fill', () => {
    expect(inkOn('hsla(0, 100%, 50%, 0.5)', '#000000')).toBe('rgb(128, 0, 0)');
    expect(inkOn('hsl(0, 100%, 50%, 0.5)', '#000000')).toBe('rgb(128, 0, 0)');
    expect(inkOn('hsl(0, 100%, 50%)', '#000000')).toBe('hsl(0, 100%, 50%)');
    expect(inkOn('hsla(0, 100%, 50%, 0.5)', 'hsl(0, 0%, 0%)')).toBe('rgb(128, 0, 0)');
  });

  it('fillUnderInk steps until the COMPOSITED ink holds 4.5:1', () => {
    const fill = fillUnderInk('rgb(163, 107, 99)', INK, ABS);
    expect(getContrastRatio(inkOn(INK, fill), fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('inkOverWash composites a translucent ink over the washed surface', () => {
    const wash = blend('#ffffff', '#777777', 0.1);
    const ink = inkOverWash('rgba(150, 150, 150, 0.9)', '#777777', '#ffffff', 0.1, ABS);
    expect(getContrastRatio(inkOn(ink, wash), wash)).toBeGreaterThanOrEqual(4.5);
  });

  it('dark danger hover with ink rgba(0,0,0,.87) reaches 4.5:1 composited', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark', palette: { danger: DANGER } })));
    const palette = getColorFromTheme(theme, 'danger');
    const rest = buttonVariantStyles(theme, 'solid', palette, 'danger') as Record<string, Record<string, string>>;
    const ink = String(rest.color);
    const hover = String(rest['&:hover']?.backgroundColor);
    expect(ink).toBe(INK);
    expect(getContrastRatio(inkOn(ink, hover), hover)).toBeGreaterThanOrEqual(4.5);
  });

  it('an unparseable colour still counts as passing', () => {
    expect(fillUnderInk('var(--x)', INK, ABS)).toBe('var(--x)');
    expect(fillUnderInk('#a36b63', 'var(--ink)', ABS)).toBe('#a36b63');
  });

  it('gradientHoverBrightness brightens an hsl stop as the rgb it paints', () => {
    const fromRgb = gradientHoverBrightness('#ffffff', ['rgb(130, 130, 130)'], 4.5, ['#fff']);
    expect(fromRgb).not.toBe(1.1);
    expect(gradientHoverBrightness('#ffffff', ['hsl(0, 0%, 51%)'], 4.5, ['#fff'])).toBe(fromRgb);
  });
});
