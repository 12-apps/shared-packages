import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { wordsAsTyped } from '../../../layout/Box/box-colors';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { glassOf } from '../../../../tokens/glass';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { roleMark, roleWord } from '../../../../tokens/role-paint';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { barPaint, containerPaint, dialPaint, pillPaint, requirementGround, requirementMark, stepPaint } from '../PasswordStrength.look';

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
  const reads = (ink: string, layer?: string): number => Math.min(...(layer ? paintedOver([layer], box) : box).map((ground) => exactSeen(ink, ground)));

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

  it('draws the dial’s arc with a colour that stands out', () => {
    expect(reads(dialPaint(theme, 50).fill)).toBeGreaterThanOrEqual(nonText);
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

/** The tint, the line and the word of the pill, on the page and inside a filled `Box`, never lower than the bare `main` at the same share. */
describe.each(CASES)('the pill of the band on %s, in %s', (_, _mode, theme) => {
  const { text, nonText } = resolveContrast(theme.contrast);
  const { palette } = theme;
  const FILLS = { page: undefined, primary: palette.primary.main, secondary: palette.secondary.main, success: palette.success.main, inverse: palette.text.primary };

  it.each(Object.entries(FILLS))('draws its icon and the marks of the checklist so they stand out on %s', (_name, fill) => {
    const inside = fill ? wordsAsTyped(theme, fill) : theme;
    const around = fill ? paintedOver([fill], [palette.background.paper]) : [palette.background.default, palette.background.paper];
    const box = paintedOver(containerPaint(theme).stops.map(glassOf), around);
    const marks = [
      ...TONES.map((tone) => pillPaint(inside, palette[tone])).map(({ icon, wash }) => [icon, wash] as const),
      ...[true, false].map((met) => [requirementMark(inside, met), requirementGround(inside, met)] as const),
    ];
    for (const [ink, wash] of marks) {
      for (const ground of paintedOver([wash], box)) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(nonText - 0.005);
    }
  });

  it.each(Object.entries(FILLS))('keeps its line and its word on %s', (_name, fill) => {
    const inside = fill ? wordsAsTyped(theme, fill) : theme;
    const around = fill ? paintedOver([fill], [palette.background.paper]) : [palette.background.default, palette.background.paper];
    const box = paintedOver(containerPaint(theme).stops.map(glassOf), around);
    for (const tone of TONES) {
      const { wash, line, word } = pillPaint(inside, palette[tone]);
      const faint = glassOf({ color: palette[tone].main, share: 0.3 });
      for (const ground of [...box, ...paintedOver([wash], box)]) {
        expect(exactSeen(line, ground)).toBeGreaterThanOrEqual(Math.min(nonText, exactSeen(faint, ground)) - 0.005);
        expect(exactSeen(word, ground)).toBeGreaterThanOrEqual(Math.min(text, exactSeen(palette[tone].main, ground)) - 0.005);
      }
    }
  });
});
