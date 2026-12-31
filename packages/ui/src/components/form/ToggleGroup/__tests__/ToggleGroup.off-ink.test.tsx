/** The web's half of `off-pairs.ts`: what the native part is held to is what the web draws (FUT-7809). */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { css, contrastRange, OFF_LOOKS, OFF_WAYS } from './off-pairs';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme } from '../../../../tokens/theme';
import { ToggleGroup } from '../ToggleGroup';

describe.each(['light', 'dark'] as const)('a chosen part that is off, %s theme', (mode) => {
  const { palette } = createUiTheme({ mode });
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));

  describe.each(OFF_WAYS)('%s', (_way, off) => {
    it.each(OFF_LOOKS)('%s: the disabled ink on its ground', (_look, props, groundOf) => {
      render(
        <ThemeProvider theme={theme}>
          <ToggleGroup variant="exclusive" value="kg" {...props} {...off} options={[...off.options]} />
        </ThemeProvider>,
      );
      const { color: ink, backgroundColor: ground } = getComputedStyle(screen.getByTestId('toggle-group-item-kg'));
      const expected = groundOf(palette);
      if (expected) expect(css(ground)).toBe(css(expected));
      contrastRange(ink, ground, palette.background.default);
    });
  });
});
