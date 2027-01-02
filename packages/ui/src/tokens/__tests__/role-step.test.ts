import { describe, expect, it } from 'vitest';

import { blend, getContrastRatio } from '../color';
import { inkOn } from '../hold-contrast';
import { roleSelectedWord, roleWashWord } from '../role-paint';
import { withStepInk } from '../role-step';
import { createUiTheme } from '../theme';

const MODES = ['light', 'dark'] as const;

describe("a role's step as a word, on a theme that solved none (FUT-8236)", () => {
  it.each(MODES)('is the dark step by day and the light one by night, not the ink of the main (%s)', (mode) => {
    const { palette, ...theme } = createUiTheme({ mode });
    const step = mode === 'dark' ? palette.danger.light : palette.danger.dark;
    expect(roleWashWord(withStepInk({ ...theme, palette }, palette.danger))).toBe(step);
  });

  it.each(MODES)('reads on the tint of its own role (%s)', (mode) => {
    const theme = createUiTheme({ mode });
    const { background, danger } = theme.palette;
    expect(getContrastRatio(roleWashWord(withStepInk(theme, danger)), blend(background.paper, danger.main, 0.08))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(MODES.flatMap((mode) => [4.5, 7].map((text) => [mode, text] as const)))('holds the declared number under the hover wash (%s, %s)', (mode, text) => {
    const theme = createUiTheme({ mode, contrast: { text } });
    const word = roleSelectedWord(withStepInk(theme, theme.palette.primary));
    const { background, action } = theme.palette;
    for (const ground of [background.default, background.paper]) {
      expect(getContrastRatio(word, ground)).toBeGreaterThanOrEqual(text);
      expect(getContrastRatio(word, inkOn(action.hover, ground))).toBeGreaterThanOrEqual(text);
    }
  });
});
