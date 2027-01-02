/**
 * The web glyph's default ink is the one the native build draws by (FUT-9015):
 * the primary on a plain face, and on the gradient and the metallic the ink
 * that reads on every colour under it (main's primary measured 1.01:1 on the
 * gradient). And the rule the native build draws its glyph by, for a wash
 * painted behind the glyph (its holographic face), which the web does not paint.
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

/** The colour as the browser reports it back, `rgb(…)`. */
function toRgb(color: string): string {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
}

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
  it.each(['light', 'dark'] as const)('gives the gradient and the metallic face an ink that reads at 3:1 or more on every colour under it, %s', (mode) => {
    const theme = createTheme({ palette: { mode } });
    const { primary, secondary } = theme.palette;
    const faces = [
      [{ gradient: true }, [primary.main, secondary.main]],
      [{ metallic: true }, metallicGreys(theme)],
      [{ gradient: true, metallic: true }, [primary.main, secondary.main]],
    ] as const;
    for (const [flags, under] of faces) {
      const ink = inkOf(theme, flags);
      expect(ink).toBe(toRgb(defaultGlyphColor(flags, theme)));
      for (const fill of under) expect(getContrastRatio(ink, fill)).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the primary on a plain face, and the colour it is given where that one reads on the face', () => {
    const theme = createTheme({ palette: { primary: { main: 'rgb(10, 20, 30)' } } });
    expect(inkOf(theme, {})).toBe('rgb(10, 20, 30)');
    expect(inkOf(theme, { gradient: true, color: 'rgb(255, 250, 240)' })).toBe('rgb(255, 250, 240)');
    expect(inkOf(theme, { gradient: true, color: 'rgb(1, 2, 3)' })).not.toBe('rgb(1, 2, 3)');
  });

  it.each(['light', 'dark'] as const)('picks an ink that reads at 3:1 or more on every stop of a wash behind the glyph, over every face under it, %s', (mode) => {
    const theme = createTheme({ palette: { mode } });
    const { primary, secondary, error, warning, background } = theme.palette;
    const wash = { stops: [primary.main, secondary.main, error.main, warning.main, primary.main], opacity: 0.5 };
    const faces = [
      [{}, [background.paper]],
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

  it.each(['light', 'dark'] as const)('keeps an svg glyph readable on the page when the holographic face replaces a gradient or metallic one, %s', (mode) => {
    const theme = createTheme({ palette: { mode } });
    for (const flags of [{ gradient: true }, { metallic: true }, { gradient: true, metallic: true }]) {
      const ink = inkOf(theme, { holographic: true, ...flags });
      expect(ink).toBe(toRgb(theme.palette.primary.main));
      expect(getContrastRatio(ink, theme.palette.background.paper)).toBeGreaterThanOrEqual(3);
    }
  });
});
