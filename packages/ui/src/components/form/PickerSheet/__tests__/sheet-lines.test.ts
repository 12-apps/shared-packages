import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { blend, decomposeColor } from '../../../../tokens/color';
import { surfaces } from '../../../../tokens/surfaces';
import { createUiTheme } from '../../../../tokens/theme';
import { wordsAsTyped } from '../../../layout/Box/box-colors';
import { closeButtonSx, headSx } from '../PickerSheet.styles';
import { quietWash } from '../PickerSheet.tint';

/** The colour at the end of a `1px solid …`. */
const colourOf = (border: unknown): string => String(border).replace('1px solid ', '');

/** `wash` flat on `paper`. */
const over = (wash: string, paper: string): string => blend(paper, wash, decomposeColor(wash).values[3] ?? 1);

describe('the lines a PickerSheet draws on its own paper (FUT-8240)', () => {
  const cases = (['light', 'dark'] as const).flatMap((mode) =>
    [undefined, '#1B263B', '#F8D7A8'].flatMap((primary) => [3, 4.5].flatMap((nonText) => [false, true].map((filled) => [mode, primary, nonText, filled] as const))),
  );

  it.each(cases)('read as an edge, at rest and pressed: %s, %s, edges at %s, in a filled Box: %s', (mode, primary, nonText, filled) => {
    const page = createUiTheme({ mode, contrast: { nonText }, ...(primary ? { brandPalette: solveBrandPalette({ primary, mode, contrast: { nonText } }) } : {}) });
    const web = createTheme(muiThemeOptionsFrom(page));
    const theme = filled ? wordsAsTyped(web, page.palette.primary.main) : web;
    const { raised } = surfaces(theme);

    for (const [line, ground] of [
      [colourOf(headSx(theme)['borderBottom']), raised],
      [colourOf(closeButtonSx(theme)['border']), raised],
      [colourOf(closeButtonSx(theme)['border']), over(quietWash(theme), raised)],
    ] as const) {
      expect(exactSeen(line, ground)).toBeGreaterThanOrEqual(nonText);
      // The hairline made stronger, and no more than asked: a rule is not a frame.
      expect(exactSeen(line, ground)).toBeLessThan(nonText * 1.4);
    }
  });
});
