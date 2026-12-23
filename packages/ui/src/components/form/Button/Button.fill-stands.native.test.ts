/** The native side of `Button.fill-stands.test.ts`: a solid, at rest and pressed, keeps its label and its fill's 3:1 (FUT-8028). */
import { describe, expect, it } from 'vitest';

import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';

describe('a solid button, at rest and pressed', () => {
  it.each([
    ['light', 7, 'warning', undefined],
    ['light', 7, 'info', undefined],
    ['light', 4.5, 'primary', 'rgba(21, 101, 192, 0.6)'],
    ['light', 7, 'primary', 'rgba(21, 101, 192, 0.6)'],
    ['dark', 4.5, 'primary', 'rgba(245, 166, 35, 0.6)'],
    ['dark', 7, 'primary', 'rgba(245, 166, 35, 0.6)'],
    ['dark', 3, 'primary', '#c65d00'],
  ] as const)('%s at %s, %s %s: the label holds and the fill reads 3:1', (mode, text, name, seed) => {
    const theme = createUiTheme({ mode, contrast: { text }, ...(seed ? { palette: { primary: seed } } : {}) });
    const { rest, pressed, label } = paintFor(theme, 'solid', name, buttonPalette(theme, name), false) as unknown as Record<string, Record<string, string>> & { label: string };
    for (const fill of [rest!.backgroundColor!, pressed!.backgroundColor!]) {
      expect(exactSeen(label, fill)).toBeGreaterThanOrEqual(text);
      for (const ground of [theme.palette.background.default, theme.palette.background.paper]) expect(exactSeen(fill, ground)).toBeGreaterThanOrEqual(3);
    }
  });
});
