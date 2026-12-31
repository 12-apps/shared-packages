/**
 * Inside a filled `Box` every word and every edge of a Textarea reads on what the box paints over the fill, at rest, under
 * the pointer and focused (FUT-8240): never both under the theme's number and under the colour the theme typed for it.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { boxPaints, engagedLine, errorHoverLine, errorWord, getColorFromTheme, placeholderWord, typedWord } from './Textarea.styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { alpha } from '../../../tokens/color';
import { paintedOver } from '../../../tokens/hold-contrast';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';

const cases = (['light', 'dark'] as const).flatMap((mode) =>
  ['#6366F1', '#2F8F83', '#1B263B'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).flatMap((fill) => [true, false].map((glass) => [mode, primary, fill, glass] as const))),
);

const keeps = (ink: string, typed: string, grounds: readonly string[], number: number): void => {
  for (const ground of grounds) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(Math.min(number, exactSeen(typed, ground)) - 0.005);
};

describe('a Textarea in a filled Box', () => {
  it.each(cases)('reads every part on the ground it paints: %s, %s, %s, glass %s', (mode, primary, fillName, glass) => {
    const page = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary } })));
    const { palette } = page;
    const { paper } = palette.background;
    const fill = { primary: palette.primary.main, success: palette.success.main, inverse: palette.text.primary }[fillName];
    const around = paintedOver([fill], [paper]);
    const theme = wordsAsTyped(page, fill);
    const inside = (glass ? [0.1, 0.15, 0.2] : [1, 0.8]).flatMap((share) => paintedOver([alpha(paper, share)], around));
    const paints = boxPaints(theme, glass);

    keeps(typedWord(theme, paints, glass), palette.text.primary, inside, 4.5);
    keeps(String(placeholderWord(theme, paints).color), palette.text.secondary, inside, 4.5);
    keeps(errorWord(theme), palette.error.main, around, 4.5);
    keeps(errorWord(theme, [alpha(paper, 0.1)]), palette.error.main, paintedOver([alpha(paper, 0.1)], around), 4.5);
    const both = [...around, ...inside];
    const accent = getColorFromTheme(theme, 'primary');
    keeps(engagedLine(theme, accent, false, paints), palette.primary.main, both, 3);
    keeps(engagedLine(theme, accent, true, paints), palette.error.main, both, 3);
    keeps(errorHoverLine(theme, paints), palette.error.dark, both, 3);
  });
});
