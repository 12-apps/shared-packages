import { describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { blend, decomposeColor } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { wordsAsTyped } from '../../../layout/Box/box-colors';
import { closeButtonStyle, headStyle } from '../PickerSheet.look.native';
import { quietWash } from '../PickerSheet.tint';

/** `wash` flat on `paper`. */
const over = (wash: string, paper: string): string => blend(paper, wash, decomposeColor(wash).values[3] ?? 1);

describe('the lines a native PickerSheet draws on its own paper (FUT-8240)', () => {
  const cases = (['light', 'dark'] as const).flatMap((mode) =>
    [undefined, '#1B263B', '#F8D7A8'].flatMap((primary) => [3, 4.5].flatMap((nonText) => [false, true].map((filled) => [mode, primary, nonText, filled] as const))),
  );

  it.each(cases)('read as an edge, at rest and pressed: %s, %s, edges at %s, in a filled Box: %s', (mode, primary, nonText, filled) => {
    const page = createUiTheme({ mode, contrast: { nonText }, ...(primary ? { brandPalette: solveBrandPalette({ primary, mode, contrast: { nonText } }) } : {}) });
    const theme = filled ? wordsAsTyped(page, page.palette.primary.main) : page;
    const { paper } = page.palette.background;

    for (const [line, ground] of [
      [String(headStyle(theme).borderBottomColor), paper],
      [String(closeButtonStyle(theme, { pressed: false, focused: false }).borderColor), paper],
      [String(closeButtonStyle(theme, { pressed: true, focused: false }).borderColor), over(quietWash(theme), paper)],
    ] as const) {
      expect(exactSeen(line, ground)).toBeGreaterThanOrEqual(nonText);
      // The hairline made stronger, and no more than asked: a rule is not a frame.
      expect(exactSeen(line, ground)).toBeLessThan(nonText * 1.4);
    }
  });
});
