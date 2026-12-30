import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Menubar } from './Menubar';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend, getContrastRatio } from '../../../tokens/color';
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
        <Menubar transparent color="primary" logo="On the page" items={[]} ariaLabel="Menu" />
        <Box bg="primary" bgStep="solid" dataTestId="fill">
          <Menubar transparent color="primary" logo="Its own brand" items={[]} ariaLabel="Menu" />
          <Menubar transparent color="secondary" logo="The other brand" items={[]} ariaLabel="Menu" />
        </Box>
      </ThemeProvider>,
    );
    const { backgroundColor } = getComputedStyle(screen.getByTestId('fill'));
    for (const word of ['Its own brand', 'The other brand']) expect(getContrastRatio(inkOf(word), backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(inkOf('On the page'), theme.palette.background.default)).toBeGreaterThanOrEqual(4.5);
  });

  it('counts the glass it paints: once where it is vertical, and more where a header lies under the toolbar', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' })));
    render(
      <ThemeProvider theme={theme}>
        <Box bg="primary" bgStep="solid">
          <Menubar variant="glass" glass orientation="vertical" logo="Vertical" items={[]} ariaLabel="Menu" />
          <Menubar variant="glass" glass logo="Horizontal" items={[]} ariaLabel="Menu" />
        </Box>
      </ThemeProvider>,
    );
    const { paper } = theme.palette.background;
    const ground = (times: number): string => blend(theme.palette.primary.main, paper, 1 - 0.9 ** times);
    expect(getContrastRatio(inkOf('Vertical'), ground(1))).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(inkOf('Horizontal'), ground(3))).toBeGreaterThanOrEqual(4.5);
  });
});
