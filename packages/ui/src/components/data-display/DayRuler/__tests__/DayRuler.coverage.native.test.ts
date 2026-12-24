/** The native coverage line's wash (FUT-8028): the web case is in `./DayRuler.coverage.test.ts`. */
import { describe, expect, it } from 'vitest';

import { alpha } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { coverageCellStyle, type RulerLook } from '../DayRuler.styles.native';

describe('the wash under a count', () => {
  it('is the success colour as typed, not the one moved to carry a label', () => {
    const success = { main: '#4caf50', contrastText: '#ffffff' };
    const theme = createUiTheme({ palette: { success } });
    expect(theme.palette.success.main).not.toBe(success.main);
    const look = { theme, scale: (px: number) => px } as RulerLook;
    expect(alpha(String(coverageCellStyle(look, 1).backgroundColor), 1)).toBe(alpha(success.main, 1));
  });
});
