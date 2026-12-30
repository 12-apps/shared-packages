/** Inside a filled `Box` the edge of a native Textarea has the fill on one side and the paper on the other, and no edge loses either (FUT-8240). */
import { describe, expect, it } from 'vitest';

import { boxStyle } from './Textarea.look.native';
import { paintedOver } from '../../../tokens/hold-contrast';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';

const cases = (['light', 'dark'] as const).flatMap((mode) =>
  ['#6366F1', '#2F8F83', '#1B263B'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((fill) => [mode, primary, fill] as const)),
);

describe('the edge of a native Textarea in a filled Box', () => {
  it.each(cases)('focused and in error: %s, %s, %s', (mode, primary, fillName) => {
    const page = createUiTheme({ mode, palette: { primary } });
    const { palette } = page;
    const fill = { primary: palette.primary.main, success: palette.success.main, inverse: palette.text.primary }[fillName];
    const theme = wordsAsTyped(page, fill);
    for (const error of [false, true]) {
      const edge = String(boxStyle(theme, 'primary', 'md', { focused: true, error, disabled: false }).borderColor);
      const typed = error ? palette.danger.main : palette.primary.main;
      for (const ground of [...paintedOver([fill], [palette.background.paper]), palette.background.paper]) {
        expect(exactSeen(edge, ground)).toBeGreaterThanOrEqual(Math.min(3, exactSeen(typed, ground)) - 0.005);
      }
    }
  });
});
