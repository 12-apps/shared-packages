/**
 * The web glyph's default ink: on the gradient or the metallic face, with no
 * `color` given, the glyph takes the ink that reads on that face (3:1 or more
 * against every stop), in light and dark; elsewhere it keeps the primary. And
 * the rule both builds share, for a wash painted behind the glyph (native's
 * holographic face), which the web does not paint.
 */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon';
import { defaultGlyphColor, metallicGreys } from './AnimatedIcon.base';
import type { AnimatedIconProps } from './AnimatedIcon.types';
import { blend, getContrastRatio } from '../../../tokens/color';

afterEach(cleanup);

function inkOf(theme: Theme, props: Partial<AnimatedIconProps>): string {
  cleanup();
  render(
    <ThemeProvider theme={theme}>
      <AnimatedIcon variant="none" dataTestId="glyph-ink" {...props}>
        <svg />
      </AnimatedIcon>
    </ThemeProvider>,
  );
  return getComputedStyle(screen.getByTestId('glyph-ink')).color;
}

describe('AnimatedIcon glyph ink (web)', () => {
  it.each(['light', 'dark'] as const)('reads at 3:1 or more on every stop of the gradient and the metallic face, %s', (mode) => {
    const theme = createTheme({ palette: { mode } });
    const { primary, secondary } = theme.palette;
    const faces = [
      [{ gradient: true }, [primary.main, secondary.main]],
      [{ metallic: true }, metallicGreys(theme)],
      [{ gradient: true, metallic: true }, [primary.main, secondary.main]],
    ] as const;
    for (const [flags, fills] of faces) {
      const ink = inkOf(theme, flags);
      for (const fill of fills) expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the primary on a plain face, and the colour it is given on any face', () => {
    const theme = createTheme({ palette: { primary: { main: 'rgb(10, 20, 30)' } } });
    expect(inkOf(theme, {})).toBe('rgb(10, 20, 30)');
    expect(inkOf(theme, { gradient: true, color: 'rgb(1, 2, 3)' })).toBe('rgb(1, 2, 3)');
  });

  it.each(['light', 'dark'] as const)('reads at 3:1 or more on every stop of a wash behind the glyph, over every face under it, %s', (mode) => {
    const theme = createTheme({ palette: { mode } });
    const { primary, secondary, error, warning, background } = theme.palette;
    const wash = { stops: [primary.main, secondary.main, error.main, warning.main, primary.main], opacity: 0.5 };
    const faces = [
      [{}, [background.default, background.paper]],
      [{ gradient: true }, [primary.main, secondary.main]],
      [{ metallic: true }, metallicGreys(theme)],
    ] as const;
    for (const [flags, under] of faces) {
      const ink = defaultGlyphColor(flags, theme, wash);
      for (const fill of under) {
        for (const stop of wash.stops) expect(getContrastRatio(ink, blend(fill, stop, wash.opacity))).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('keeps the primary on the web holographic face, whose gradient is clipped to the glyph rather than painted behind it', () => {
    const theme = createTheme({ palette: { primary: { main: 'rgb(10, 20, 30)' } } });
    expect(inkOf(theme, { holographic: true })).toBe('rgb(10, 20, 30)');
  });
});
