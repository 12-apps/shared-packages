import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxBaseProps } from './Box.base';
import { alpha } from '../../../tokens/color';
import { softSignal } from '../../../tokens/surfaces';

/** A colour as the browser writes it back, so `#fff` and `rgb(255, 255, 255)` compare equal. */
function asComputed(color: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = color;
  return probe.style.backgroundColor;
}

/** The ground one box computes under a theme; it is unmounted before the next is drawn. */
function groundOf(theme: Theme, props: BoxBaseProps): string {
  const { unmount } = render(
    <ThemeProvider theme={theme}>
      <Box {...props} dataTestId="box" />
    </ThemeProvider>,
  );
  const { backgroundColor } = getComputedStyle(screen.getByTestId('box'));
  unmount();
  return backgroundColor;
}

const SOFT = [
  ['soft-success', 'success'],
  ['soft-warning', 'warning'],
  ['soft-danger', 'error'],
  ['soft-info', 'info'],
] as const;

/** The soft grounds (FUT-9157), in both schemes. */
describe.each(['light', 'dark'] as const)('Box soft grounds (web, %s)', (mode) => {
  const theme = createTheme({ palette: { mode } });

  it.each(SOFT)('each soft value paints softSignal of the theme: %s', (bg, signal) => {
    expect(groundOf(theme, { bg })).toBe(asComputed(softSignal(theme, signal)));
  });

  it('a host uiSoftSignal wins', () => {
    const host = createTheme({ palette: { mode }, uiSoftSignal: { success: 'rgb(1, 2, 3)' } });
    expect(groundOf(host, { bg: 'soft-success' })).toBe('rgb(1, 2, 3)');
    // A signal the host does not state keeps the theme's default.
    expect(groundOf(host, { bg: 'soft-info' })).toBe(asComputed(softSignal(theme, 'info')));
  });

  it('soft-danger reads the error signal', () => {
    const host = createTheme({ palette: { mode }, uiSoftSignal: { error: 'rgb(9, 8, 7)' } });
    expect(groundOf(host, { bg: 'soft-danger' })).toBe('rgb(9, 8, 7)');
    expect(groundOf(theme, { bg: 'soft-danger' })).not.toBe(groundOf(theme, { bg: 'soft-warning' }));
  });

  it('a tint still wins', () => {
    const host = createTheme({ palette: { mode }, uiSoftSignal: { success: 'rgb(1, 2, 3)' } });
    const tint = { color: 'info', alpha: 0.2 } as const;
    expect(groundOf(host, { bg: 'soft-success', tint })).toBe(asComputed(alpha(theme.palette.info.main, 0.2)));
  });

  it('bgStep is ignored', () => {
    expect(groundOf(theme, { bg: 'soft-success', bgStep: 'solid' })).toBe(groundOf(theme, { bg: 'soft-success' }));
  });

  it('unset keeps today\'s style', () => {
    const host = createTheme({ palette: { mode }, uiSoftSignal: { success: 'rgb(1, 2, 3)' } });
    render(
      <ThemeProvider theme={host}>
        <Box dataTestId="bare" />
        <Box bg="paper" dataTestId="paper" />
        <Box bg="success" dataTestId="role" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('bare')).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(screen.getByTestId('paper')).backgroundColor).toBe(asComputed(host.palette.background.paper));
    expect(getComputedStyle(screen.getByTestId('role')).backgroundColor).toBe(asComputed(host.palette.success.main));
  });
});
