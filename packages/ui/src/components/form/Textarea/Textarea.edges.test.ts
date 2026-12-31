import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { focusRingStyles, textareaEmphasisStyles } from './Textarea.styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { roleHoverLine } from '../../../tokens/role-paint';
import { createUiTheme } from '../../../tokens/theme';

const themeOf = (mode: 'light' | 'dark', nonText: number, dark?: string) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { nonText } })));
  const { palette } = theme;
  return { ...theme, palette: { ...palette, error: { ...palette.error, dark: dark ?? palette.error.dark } } };
};

describe('the edges of a Textarea', () => {
  const cases = (['light', 'dark'] as const).flatMap((mode) => [3, 4.5].flatMap((nonText) => [undefined, '#7f7f7f', '#101010', '#f4f4f4'].map((dark) => [mode, nonText, dark] as const)));

  it.each(cases)('a hovered error reads as a mark: %s at %s, darker shade %s', (mode, nonText, dark) => {
    const theme = themeOf(mode, nonText, dark);
    expect(exactSeen(roleHoverLine(theme, theme.palette.error), theme.palette.background.paper)).toBeGreaterThanOrEqual(nonText);
  });

  it.each(['light', 'dark'] as const)('glass and gradient keep the focus line the box draws: %s', (mode) => {
    const theme = themeOf(mode, 3);
    const colorPalette = theme.palette.primary;
    const focusRing = focusRingStyles(theme, colorPalette);
    for (const look of [{ glass: true }, { gradient: true }]) {
      expect(textareaEmphasisStyles({ theme, colorPalette, focusRing, ...look })['&:focus']).toMatchObject({ boxShadow: focusRing.boxShadow });
    }
    expect(focusRingStyles(theme, colorPalette, true).borderColor).not.toBe(focusRing.borderColor);
  });
});
