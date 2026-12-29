import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Menubar } from './Menubar';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';

/** The native half is in `Menubar.native.test.tsx`. */
describe('Menubar (web), with no fill of its own', () => {
  const themeOf = (mode: 'light' | 'dark', primary?: string) => createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: primary ? { primary } : {} })));
  const inkOf = (word: string): string => getComputedStyle(screen.getByText(word)).color;

  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#1e293b'],
    ['dark', '#d8337b'],
  ] as const)('reads on the filled Box it stands in, and on the page, in %s with %s', (mode, primary) => {
    const theme = themeOf(mode, primary);
    render(
      <ThemeProvider theme={theme}>
        <Menubar transparent color="primary" logo="On the page" items={[]} />
        <Box bg="primary" bgStep="solid" dataTestId="fill">
          <Menubar transparent color="primary" logo="On the fill" items={[]} />
        </Box>
      </ThemeProvider>,
    );
    expect(getContrastRatio(inkOf('On the fill'), getComputedStyle(screen.getByTestId('fill')).backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(inkOf('On the page'), theme.palette.background.default)).toBeGreaterThanOrEqual(4.5);
  });
});
