import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { glassOf } from '../../../../tokens/glass';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { roleMark, roleWord } from '../../../../tokens/role-paint';
import { createUiTheme } from '../../../../tokens/theme';
import { barPaint, containerPaint, dialPaint, pillPaint, requirementGround, stepPaint } from '../PasswordStrength.look';

const MODES = ['light', 'dark'] as const;
const TONES = ['error', 'warning', 'info', 'success'] as const;

const solved = (mode: 'light' | 'dark', text: number): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ brandPalette: solveBrandPalette({ primary: '#6366F1', secondary: '#0F766E', mode, contrast: { text } }) })));
const unsolved = (mode: 'light' | 'dark'): Theme => createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));

const CASES = MODES.flatMap((mode) => [
  ['a solved theme at 4.5', mode, solved(mode, 4.5)] as const,
  ['a solved theme at 7', mode, solved(mode, 7)] as const,
  ['a theme nobody solved', mode, unsolved(mode)] as const,
]);

describe.each(CASES)('the strength meter on %s, in %s', (_, _mode, theme) => {
  const { text, nonText } = resolveContrast(theme.contrast);
  const { palette } = theme;
  /** What the meter's own paper shows, over the page and over a card. */
  const box = paintedOver(containerPaint(theme).stops.map(glassOf), [palette.background.default, palette.background.paper]);
  /** The lowest `ink` reads on `layer` over that paper, or on the paper itself. */
  const reads = (ink: string, layer?: string): number => worstRatio(ink, layer ? paintedOver([layer], box) : box);

  it.each(TONES)('names the band in an ink that reads on its tint, breathing or not: %s', (tone) => {
    const { wash, word } = pillPaint(theme, palette[tone]);
    // At the middle of a breath the tint is part faded, so the word also stands on the paper under it.
    for (const ground of [wash, undefined]) {
      expect(reads(word, ground)).toBeGreaterThanOrEqual(text);
      expect(reads(palette.text.secondary, ground)).toBeGreaterThanOrEqual(nonText);
    }
  });

  it.each(TONES)('fills the bar and the steps with a colour that stands out: %s', (tone) => {
    expect(reads(barPaint(theme, palette[tone]).fill)).toBeGreaterThanOrEqual(nonText);
    expect(reads(stepPaint(theme, palette[tone]).fill)).toBeGreaterThanOrEqual(nonText);
  });

  it('draws the dial’s arc with a colour that stands out, as far as the score', () => {
    const { fill, ring } = dialPaint(theme, 50);
    expect(reads(fill)).toBeGreaterThanOrEqual(nonText);
    expect(ring).toContain(`${fill} 0deg 180deg`);
  });

  it.each([true, false])('writes a line of the checklist, and its icon, so both read: met %s', (met) => {
    const ground = requirementGround(theme, met);
    expect(reads(palette.text.primary, ground)).toBeGreaterThanOrEqual(text);
    expect(reads(met ? roleMark(theme, palette.success) : palette.text.secondary, ground)).toBeGreaterThanOrEqual(nonText);
  });

  it('writes a tip in a warning ink that reads', () => {
    expect(reads(roleWord(palette.warning))).toBeGreaterThanOrEqual(text);
  });
});
