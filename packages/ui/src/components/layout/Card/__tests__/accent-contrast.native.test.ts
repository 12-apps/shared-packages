/**
 * FUT-7027: the accent and the dashed outline read at 3:1 on their surface,
 * light and dark, on NATIVE: measured on what `accentCardLook`,
 * `dashedCardLook` and `chipPaint` paint against the package's own themes'
 * `background.paper` and `background.default`. The web half is
 * `accent-contrast.test.tsx`.
 */
import { describe, expect, it } from 'vitest';

import { chipPaint } from '../../../data-display/Chip/Chip.look.native';
import type { ChipColor } from '../../../data-display/Chip/Chip.base';
import { accentCardLook, dashedCardLook } from '../Card.native';
import type { CardAccent } from '../Card.accent';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';

const TONES: readonly CardAccent[] = ['primary', 'warning', 'info', 'success', 'error'];
const CHIP_COLOURS: readonly ChipColor[] = ['neutral', 'primary', 'secondary', 'warning', 'info', 'success', 'danger'];

function over(ground: string, colour: string): string {
  const { values, type } = decomposeColor(colour);
  return blend(ground, colour, type.endsWith('a') ? (values[3] ?? 1) : 1);
}

const ratio = (colour: unknown, ground: string): number => getContrastRatio(over(ground, String(colour)), ground);

describe.each(['light', 'dark'] as const)('%s mode', (mode) => {
  const theme = createUiTheme({ mode });
  const grounds = [theme.palette.background.paper, theme.palette.background.default];

  it.each(TONES)('the %s start edge and ring read at 3:1', (tone) => {
    const edge = accentCardLook(theme, tone).borderLeftColor;
    const ring = accentCardLook(theme, tone, 'paper', { side: 'all', dashed: true }).borderColor;
    for (const ground of grounds) {
      expect(ratio(edge, ground)).toBeGreaterThanOrEqual(3);
      expect(ratio(ring, ground)).toBeGreaterThanOrEqual(3);
    }
  });

  it('the dashed card border reads at 3:1, plain and beside an accent edge', () => {
    for (const ground of grounds) {
      expect(ratio(dashedCardLook(theme).borderColor, ground)).toBeGreaterThanOrEqual(3);
      expect(ratio(accentCardLook(theme, 'primary', 'paper', { dashed: true }).borderColor, ground)).toBeGreaterThanOrEqual(3);
    }
  });

  it('measures: the divider hairline is under 3:1, which is why a dashed border is text.secondary', () => {
    expect(ratio(theme.palette.divider, theme.palette.background.paper)).toBeLessThan(3);
  });

  it.each(CHIP_COLOURS)('the dashed outlined %s chip reads at 3:1', (color) => {
    const { container } = chipPaint(theme, 'outlined', color, false, true);
    expect(container.borderStyle).toBe('dashed');
    for (const ground of grounds) {
      expect(ratio(container.borderColor, ground)).toBeGreaterThanOrEqual(3);
    }
  });
});
