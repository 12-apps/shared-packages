import { describe, expect, it } from 'vitest';

import { checkThemeDefinition, solveBrandPalette } from '../brand-palette';
import { belowDeclaredIn } from '../brand-palette.check';
import { createUiTheme } from '../theme';
import { GENERATED, MODES } from './brand-palette.pairs';
import { exactSeen } from './measure';

/** An invented host's theme. */
const HOST = { primary: '#1B263B', secondary: '#F8D7A8', mode: 'light' } as const;

describe('the check of a theme definition (FUT-9367)', () => {
  it('finds nothing in the package\'s own colours, by day and by night', () => {
    for (const mode of MODES) expect(checkThemeDefinition({ mode })).toEqual([]);
  });

  it.each(MODES)('tells what the solver tells of two brand colours in %s mode', (mode) => {
    const contrast = { text: 7, nonText: 4.5 };
    const told = GENERATED.slice(0, 200).map(([primary, secondary]) => {
      const input = { primary, secondary, mode, contrast };
      const { belowDeclared } = solveBrandPalette(input);
      expect(checkThemeDefinition(input)).toEqual(belowDeclared);
      return belowDeclared.length;
    });
    // At these numbers a mid tone carries no ink: the list is not empty for every pair.
    expect(told.some((count) => count > 0)).toBe(true);
  });

  it('reads the quiet ink on every wash it can stand on, the focused row included', () => {
    const { text, background, action } = solveBrandPalette(HOST);
    const lost = { background, text, action: { ...action, focus: text.secondary } };
    const contrast = { text: 4.5, nonText: 3, brand: 4.5 };
    expect(belowDeclaredIn({ background, text, action }, contrast)).toEqual([]);
    expect(belowDeclaredIn(lost, contrast)).toEqual([expect.objectContaining({ role: 'text.secondary', ground: 'action.focus', ratio: 1 })]);
  });

  it('names a pair a host forced under its number, and what was solved for the colour it replaced', () => {
    const ink = '#AAAAAA';
    const below = checkThemeDefinition({ ...HOST, palette: { primary: { main: '#CCCCCC', contrastText: ink } } });
    const rest = below.find(({ ground }) => ground === 'primary.main');
    expect(rest).toMatchObject({ role: 'primary.contrastText', declared: 4.5 });
    expect(rest?.ratio).toBeCloseTo(exactSeen(ink, '#CCCCCC'), 9);
    expect(new Set(below.map(({ role }) => role))).toEqual(new Set(['primary.contrastText', 'selectedPillBorder']));
  });

  it('reads the shades somebody typed, in any form a colour is written', () => {
    const shades = { main: 'rgb(27, 38, 59)', contrastText: '#fff', light: 'rgba(255, 255, 255, 0.9)', dark: 'hsl(218, 37%, 10%)' };
    const grounds = (palette: object) => checkThemeDefinition({ ...HOST, palette }).map(({ ground }) => ground);
    expect(grounds({ primary: shades })).toEqual(['primary.light']);
    expect(grounds({ primary: { ...shades, light: undefined, dark: '#EEEEEE' } })).toEqual(['primary.dark']);
    // What has no ratio to read is not judged.
    expect(grounds({ primary: { ...shades, light: 'var(--tint)' } })).toEqual([]);
  });

  it('does not judge a shade the theme calculated for a role nobody typed one in', () => {
    const grey = { main: '#767676', contrastText: '#FFFFFF' };
    const { light } = createUiTheme({ mode: 'light', palette: { primary: grey } }).palette.primary;
    expect(exactSeen(grey.contrastText, light)).toBeLessThan(4.5);
    const grounds = (stated: object) => checkThemeDefinition({ ...HOST, palette: { primary: stated } }).map(({ ground }) => ground);
    expect(grounds({ ...grey, light })).toContain('primary.light');
    expect(grounds(grey)).not.toContain('primary.light');
  });

  it('calls the theme\'s `danger` by the palette\'s name, and corrects nothing', () => {
    const palette = { danger: { main: '#B00020', contrastText: '#FFFFFF', light: '#FFFFFF' } };
    expect(checkThemeDefinition({ ...HOST, palette }).map(({ role, ground }) => `${role} ${ground}`)).toEqual(['error.contrastText error.light']);
    expect(palette.danger.light).toBe('#FFFFFF');
  });
});
