import { describe, expect, it } from 'vitest';

import { blend, decomposeColor, getContrastRatio } from '../color';
import { dimmedInk } from '../dimmed-ink';
import { createUiTheme } from '../theme';

describe('dimmedInk', () => {
  it.each([
    ['light', 4.5],
    ['dark', 4.5],
    ['light', 7],
    ['dark', 7],
  ] as const)('reads on the paper and on a hovered row, %s at %s', (mode, text) => {
    const theme = Object.assign(createUiTheme({ mode }), { contrast: { text } });
    const { action, background } = theme.palette;
    const over = (ground: string, layer: string): string => blend(ground, layer, decomposeColor(layer).values[3] ?? 1);
    expect(getContrastRatio(over(background.paper, dimmedInk(theme)), background.paper)).toBeGreaterThanOrEqual(text);
    const hovered = over(background.paper, action.hover);
    for (const ground of [background.paper, hovered]) {
      expect(getContrastRatio(over(ground, dimmedInk(theme, { hovers: true })), ground)).toBeGreaterThanOrEqual(text);
    }
  });

  it('is the theme’s own disabled ink where that already reads', () => {
    const theme = createUiTheme();
    theme.palette.text = { ...theme.palette.text, disabled: '#595959' };
    expect(dimmedInk(theme)).toBe('#595959');
  });
});
