/**
 * THE INITIALS READ ON THE AVATAR'S OWN FILL (FUT-8225). A see-through brand let the fill
 * of a filled Chip into them: at a declared 7, white on the danger Chip's mix read 4.36.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { hexToRgb } from '../../../../tokens/color';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Chip } from '../../Chip';
import { Avatar } from '../Avatar';

const BRAND = 'rgba(21, 101, 192, 0.6)';
const CASES = [3, 4.5, 7].flatMap((text) => (['light', 'dark'] as const).map((mode) => ({ text, mode })));
const css = (color: string): string => (color.startsWith('#') ? hexToRgb(color) : color);

const paintOf = (mode: 'light' | 'dark', text: number, avatar: React.JSX.Element) => {
  const own = createUiTheme({ mode, contrast: { text }, palette: { primary: BRAND } });
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(own))}>
      <Chip label="Etiqueta" color="danger" avatar={avatar} />
    </ThemeProvider>,
  );
  const { color, backgroundColor } = getComputedStyle(screen.getByTestId('a'));
  return { own, color, backgroundColor };
};

describe('a see-through brand as an Avatar', () => {
  it.each(CASES)('paints what it shows on the paper, and its initials read $text on it, $mode', ({ mode, text }) => {
    const { own, color, backgroundColor } = paintOf(mode, text, <Avatar fallback="AB" size="xs" dataTestId="a" />);
    expect(backgroundColor).toBe(css(inkOn(BRAND, own.palette.background.paper)));
    expect(exactSeen(color, backgroundColor)).toBeGreaterThanOrEqual(text);
  });

  it('keeps a solid colour as the theme states it', () => {
    const { own, backgroundColor } = paintOf('light', 4.5, <Avatar fallback="AB" color="success" dataTestId="a" />);
    expect(backgroundColor).toBe(css(own.palette.success.main));
  });
});
