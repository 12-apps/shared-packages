/** Inside a filled `Box` the quiet words of an `UploadButton` read on the fill, and on the page they are the theme's own (FUT-8240). */
import { type Theme, ThemeProvider, createTheme, rgbToHex } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { drawnColor } from './drawn-color';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { PT_BR_UPLOAD_BUTTON_COPY as COPY } from '../../../pt-BR';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { UploadButton } from '../UploadButton';

/** Each case starts on an empty page: a rule left by an earlier one is read again by every later one. */
afterEach(clearStyles);

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#1B263B', '#6366F1', '#F8D7A8'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);
const area = <UploadButton copy={COPY} variant="dropzone" label="Send" helperText="Help" onSelect={() => undefined} />;
const themeOf = (mode: 'light' | 'dark', primary: string): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) })));
const QUIET = [COPY.dropzoneHint, 'Help'];
const inkOf = (word: string): string => drawnColor(screen.getByText(word));

describe.each(CASES)('the words of a dropzone on $bg, $mode, $primary', ({ mode, primary, bg }) => {
  it('read on the fill at rest', () => {
    const theme = themeOf(mode, primary);
    render(<ThemeProvider theme={theme}><Box bg={bg} dataTestId="fill">{area}</Box></ThemeProvider>, { wrapper: FreshStyles });
    const [fill = ''] = paintedOver([getComputedStyle(screen.getByTestId('fill')).backgroundColor], [theme.palette.background.paper]);
    for (const word of ['Send', ...QUIET]) expect(exactSeen(inkOf(word), fill), word).toBeGreaterThanOrEqual(4.5);
  });
});

it('are the inks of the theme on the page', () => {
  const theme = themeOf('dark', '#1B263B');
  render(<ThemeProvider theme={theme}>{area}</ThemeProvider>, { wrapper: FreshStyles });
  for (const word of QUIET) expect(inkOf(word), word).toBe(rgbToHex(theme.palette.text.secondary).toLowerCase());
  // The name of the area takes the ink of what is around it.
  expect(() => inkOf('Send')).toThrow('no rule writes the color');
});
