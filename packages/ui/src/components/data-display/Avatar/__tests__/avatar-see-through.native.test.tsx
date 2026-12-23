/** The native half of `avatar-see-through.test.tsx`: the same fill, and the same initials on it (FUT-8225). */
import { describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { avatarSurfaceStyle, avatarTextStyle } from '../Avatar.look.native';

const BRAND = 'rgba(21, 101, 192, 0.6)';
const CASES = [3, 4.5, 7].flatMap((text) => (['light', 'dark'] as const).map((mode) => ({ text, mode })));
const LOOK = { variant: 'circle', size: 'xs', glow: false, bordered: false, interactive: false, hasError: false } as const;

describe('a see-through brand as an Avatar (native)', () => {
  it.each(CASES)('paints what it shows on the paper, and its initials read $text on it, $mode', ({ mode, text }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: { primary: BRAND } });
    const fill = String(avatarSurfaceStyle(theme, { ...LOOK, color: 'primary' }).backgroundColor);
    expect(fill).toBe(inkOn(BRAND, theme.palette.background.paper));
    expect(exactSeen(String(avatarTextStyle(theme, 'xs', 'primary', false).color), fill)).toBeGreaterThanOrEqual(text);
  });

  it('keeps a solid colour as the theme states it', () => {
    const theme = createUiTheme();
    expect(avatarSurfaceStyle(theme, { ...LOOK, color: 'success' }).backgroundColor).toBe(theme.palette.success.main);
  });
});
