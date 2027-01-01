/** `Avatar` and the chip around it read one map, so neither one shows a wrong colour in it: each colour against its slot. */
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { avatarPaint } from '../Avatar.paint';

const SLOTS = { success: 'success', warning: 'warning', info: 'info', danger: 'error' } as const;

describe.each(['light', 'dark'] as const)("an Avatar's ground and ink, %s", (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));

  it.each(Object.entries(SLOTS))('%s is the %s of the palette, where its own pair reads', (color, slot) => {
    const { main: ground, contrastText: words } = theme.palette[slot];
    if (worstRatio(words, [ground], 4.5) >= 4.5) expect(avatarPaint(theme, color)).toEqual({ ground, words });
  });

  it('gives each status its own ground', () => {
    expect(new Set(Object.keys(SLOTS).map((color) => avatarPaint(theme, color).ground)).size).toBe(4);
  });
});
