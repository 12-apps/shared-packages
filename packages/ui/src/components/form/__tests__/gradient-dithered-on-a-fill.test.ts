/**
 * THE WORDS OF A GRADIENT FIELD ON WHAT A SCREEN PAINTS INSIDE A FILLED `Box` (FUT-8240).
 *
 * A browser dithers a gradient, so a channel may be painted a whole level over what is calculated. A white word held at
 * exactly 4.5 on the calculated tint was read at 4.42.
 */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { rgbaValues } from '../../../tokens/hold-contrast';
import { labelOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { gradientStops } from '../Input/Input.metrics';
import { fieldPaints } from '../Input/Input.styles';

const AT = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ mode, text })));
const least = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
const best = (grounds: readonly string[]): number => Math.max(...Object.values(ABSOLUTE_INK).map((ink) => least(ink, grounds)));

/** `tint` over `fill` in whole levels: the one under what is calculated, and `up` over it. */
const cut = (tint: string, fill: string, up: number): string => {
  const [top, under] = [rgbaValues(tint), rgbaValues(fill)];
  const share = top[3] ?? 1;
  return `rgb(${[0, 1, 2].map((i) => Math.min(255, Math.floor((top[i] ?? 0) * share + (under[i] ?? 0) * (1 - share)) + up)).join(', ')})`;
};

describe.each(['#6366F1', '#C0392B', '#1B263B', '#2D897D'])('a gradient field in a filled Box, brand %s', (primary) => {
  const fields = ({ mode, text }: (typeof AT)[number]) => {
    const tokens = createUiTheme({ brandPalette: solveBrandPalette({ primary, secondary: '#0F766E', mode, contrast: { text } }) });
    const { palette } = createTheme(muiThemeOptionsFrom(tokens));
    return [palette.primary.main, palette.error.main, palette.success.main, palette.text.primary].map((fill) => {
      const theme: Theme = wordsAsTyped(createTheme(muiThemeOptionsFrom(tokens)), fill);
      const tints = (['rest', 'hover', 'focused'] as const).flatMap((state) => gradientStops(theme, state));
      return { fill, theme, painted: [0, 1].flatMap((up) => tints.map((tint) => cut(tint, fill, up))) };
    });
  };

  it.each(AT)('keeps the number of its value and of its label on the levels painted, by $mode at $text', (at) => {
    for (const { fill, theme, painted } of fields(at)) {
      const { text } = theme.palette;
      const paints = fieldPaints(theme, 'gradient');
      expect(least(wordOnPaint(theme, text.primary, paints), painted), `value on ${fill}`).toBeGreaterThanOrEqual(Math.min(at.text, best([fill, ...painted])) - 0.005);
      expect(least(labelOnPaint(theme, text.secondary, paints), [fill, ...painted]), `label on ${fill}`).toBeGreaterThanOrEqual(Math.min(at.text, best([fill, ...painted])) - 0.005);
    }
  });

  it.each(AT)('never costs the label what an ink reads on the fill alone, by $mode at $text', (at) => {
    for (const { fill, painted } of fields(at)) expect(best([fill, ...painted]), fill).toBeGreaterThanOrEqual(Math.min(at.text, best([fill, cut(fill, fill, 1)])) - 0.005);
  });
});
