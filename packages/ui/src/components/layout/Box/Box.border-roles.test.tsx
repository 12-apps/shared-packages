import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxBaseProps } from './Box.base';
import { alpha } from '../../../tokens/color';
import { surfaces } from '../../../tokens/surfaces';

/** A colour as the browser writes it back, so `#fff` and `rgb(255, 255, 255)` compare equal. */
function asComputed(color: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = color;
  return probe.style.backgroundColor;
}

/** The edge one bordered box computes under a theme; it is unmounted before the next is drawn. */
function edgeOf(theme: Theme, props: BoxBaseProps): string {
  const { unmount } = render(
    <ThemeProvider theme={theme}>
      <Box bordered {...props} dataTestId="box" />
    </ThemeProvider>,
  );
  const { borderTopColor } = getComputedStyle(screen.getByTestId('box'));
  unmount();
  return borderTopColor;
}

/** The `on-sunken` and `text-disabled` edges (FUT-9157), in both schemes. */
describe.each(['light', 'dark'] as const)('Box edge roles (web, %s)', (mode) => {
  const theme = createTheme({ palette: { mode } });
  const host = createTheme({ palette: { mode }, uiSurfaces: { borderOnSunken: 'rgb(4, 5, 6)' } });

  it('on-sunken draws the host\'s borderOnSunken', () => {
    expect(edgeOf(host, { borderColor: 'on-sunken' })).toBe('rgb(4, 5, 6)');
    expect(edgeOf(host, { borderColor: 'on-sunken' })).toBe(asComputed(surfaces(host).borderOnSunken));
  });

  it('falls back to divider with no host value', () => {
    expect(edgeOf(theme, { borderColor: 'on-sunken' })).toBe(asComputed(theme.palette.divider));
  });

  it('borderAlpha does nothing for on-sunken', () => {
    expect(edgeOf(host, { borderColor: 'on-sunken', borderAlpha: 0.25 })).toBe('rgb(4, 5, 6)');
    expect(edgeOf(theme, { borderColor: 'on-sunken', borderAlpha: 0.25 })).toBe(asComputed(theme.palette.divider));
  });

  it('on-sunken draws one edge alone, and nothing without bordered', () => {
    render(
      <ThemeProvider theme={host}>
        <Box bordered="bottom" borderColor="on-sunken" dataTestId="edge" />
        <Box borderColor="on-sunken" dataTestId="plain" />
        <Box dataTestId="bare" />
      </ThemeProvider>,
    );
    const edge = getComputedStyle(screen.getByTestId('edge'));
    expect(edge.borderBottomColor).toBe('rgb(4, 5, 6)');
    expect(edge.borderBottomWidth).toBe('1px');
    expect(edge.borderTopWidth).toBe('0px');
    expect(getComputedStyle(screen.getByTestId('plain')).borderTopColor).toBe(getComputedStyle(screen.getByTestId('bare')).borderTopColor);
  });

  it('text-disabled draws text.disabled', () => {
    expect(edgeOf(theme, { borderColor: 'text-disabled' })).toBe(asComputed(theme.palette.text.disabled));
    expect(edgeOf(theme, { borderColor: 'text-disabled', borderStyle: 'dashed' })).toBe(asComputed(theme.palette.text.disabled));
  });

  it('text-disabled with borderAlpha', () => {
    expect(edgeOf(theme, { borderColor: 'text-disabled', borderAlpha: 0.5 })).toBe(asComputed(alpha(theme.palette.text.disabled, 0.5)));
  });

  it('unset keeps today\'s style', () => {
    expect(edgeOf(host, {})).toBe(asComputed(host.palette.divider));
    expect(edgeOf(host, { borderColor: 'divider' })).toBe(asComputed(host.palette.divider));
    expect(edgeOf(host, { borderColor: 'text-secondary' })).toBe(asComputed(host.palette.text.secondary));
  });
});
