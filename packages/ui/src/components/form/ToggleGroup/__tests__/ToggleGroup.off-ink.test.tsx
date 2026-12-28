/** The web's half of `off-pairs.ts`: what the native part is held to is what the web draws (FUT-7809). */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { css, drawnContrast, OFF_LOOKS, OFF_WAYS, READABLE } from './off-pairs';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme } from '../../../../tokens/theme';
import { ToggleGroup } from '../ToggleGroup';

describe.each(['light', 'dark'] as const)('a chosen part that is off, %s theme', (mode) => {
  const { palette } = createUiTheme({ mode });
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));

  describe.each(OFF_WAYS)('%s', (_way, off) => {
    it.each(OFF_LOOKS)('%s: its ink on its ground, readable', (_look, props, pairOf) => {
      render(
        <ThemeProvider theme={theme}>
          <ToggleGroup variant="exclusive" value="kg" {...props} {...off} options={[...off.options]} />
        </ThemeProvider>,
      );
      const { color: ink, backgroundColor: ground } = getComputedStyle(screen.getByTestId('toggle-group-item-kg'));
      const pair = pairOf(palette);
      expect(css(ink)).toBe(css(pair.ink));
      if (pair.ground) expect(css(ground)).toBe(css(pair.ground));
      expect(drawnContrast(ink, ground, palette.background.paper)).toBeGreaterThanOrEqual(READABLE);
    });
  });
});
