/** Inside a filled `Box` the quiet headings of the meter read on its own paper, which lets the fill through (FUT-8240). */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { PT_BR_PASSWORD_STRENGTH_COPY as copy } from '../../../../pt-BR.form';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { glassOf } from '../../../../tokens/glass';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { Box } from '../../../layout/Box/Box';
import { PasswordStrength } from '../PasswordStrength';
import { containerPaint } from '../PasswordStrength.look';

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#111111', '#1B263B', '#F8D7A8'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);

describe.each(CASES)('the headings of a PasswordStrength on $bg, $mode, $primary', ({ mode, primary, bg }) => {
  it('read on the paper of the meter', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) })));
    render(
      <ThemeProvider theme={theme}>
        <Box bg={bg}>
          <PasswordStrength copy={copy} value="abc" showSuggestions animated={false} />
        </Box>
      </ThemeProvider>,
    );
    const fill = bg === 'inverse' ? theme.palette.text.primary : theme.palette[bg].main;
    const paper = paintedOver(containerPaint(theme).stops.map(glassOf), [fill]);
    for (const heading of [copy.strengthHeading, copy.requirementsHeading, copy.suggestionsHeading]) {
      const ink = getComputedStyle(screen.getByText(heading)).color;
      for (const ground of paper) expect(exactSeen(ink, ground), heading).toBeGreaterThanOrEqual(4.5 - 0.005);
    }
  });
});

it('the pill draws its line over its tint, and its own border shows nothing', () => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'light' })));
  render(<ThemeProvider theme={theme}><PasswordStrength copy={copy} value="abc" animated={false} /></ThemeProvider>);
  const pill = document.querySelector('.MuiChip-root');
  if (!pill) throw new Error('no pill is drawn');
  const { borderTopWidth, borderTopColor } = getComputedStyle(pill);
  expect([borderTopWidth, borderTopColor]).toEqual(['1px', 'rgba(0, 0, 0, 0)']);
});
