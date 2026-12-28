import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend } from '../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

/** A colour as react-native-web writes it into the page, so `#fff` and `rgb(255, 255, 255)` compare equal. */
function asComputed(color: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = String(ReactNative.StyleSheet.flatten({ backgroundColor: color }).backgroundColor);
  return getComputedStyle(probe).backgroundColor;
}

/** The ground one box computes under a theme; it is unmounted before the next is drawn. */
function groundOf(theme: UiTheme, props: BoxProps): string {
  const { unmount } = render(
    <UiProvider theme={theme}>
      <Box {...props} testID="box" />
    </UiProvider>,
  );
  const { backgroundColor } = getComputedStyle(screen.getByTestId('box'));
  unmount();
  return backgroundColor;
}

const SOFT = [
  ['soft-success', 'success'],
  ['soft-warning', 'warning'],
  ['soft-danger', 'danger'],
  ['soft-info', 'info'],
] as const;

/** The soft grounds (FUT-9157), in both schemes: native has no `uiSoftSignal`, so always the blend. */
describe.each(['light', 'dark'] as const)('Box soft grounds (native, %s)', (mode) => {
  const theme = createUiTheme({ mode });
  const { paper } = theme.palette.background;

  it.each(SOFT)('each soft value is paper blended 8%% toward the signal: %s', (bg, role) => {
    expect(groundOf(theme, { bg })).toBe(asComputed(blend(paper, theme.palette[role].main, 0.08)));
  });

  it('blends on the paper of its own scheme, into an opaque colour', () => {
    const other = createUiTheme({ mode: mode === 'dark' ? 'light' : 'dark' });
    const painted = groundOf(theme, { bg: 'soft-success' });
    expect(painted).not.toBe(groundOf(other, { bg: 'soft-success' }));
    expect(painted.startsWith('rgb(')).toBe(true);
  });

  it('a tint still wins, and bgStep is ignored', () => {
    const tint = { color: 'info', alpha: 0.2 } as const;
    expect(groundOf(theme, { bg: 'soft-success', tint })).toBe(asComputed(alpha(theme.palette.info.main, 0.2)));
    expect(groundOf(theme, { bg: 'soft-success', bgStep: 'solid' })).toBe(groundOf(theme, { bg: 'soft-success' }));
  });

  it('unset keeps today\'s style', () => {
    expect(groundOf(theme, {})).toBe('rgba(0, 0, 0, 0)');
    expect(groundOf(theme, { bg: 'paper' })).toBe(asComputed(paper));
    expect(groundOf(theme, { bg: 'success' })).toBe(asComputed(theme.palette.success.main));
  });
});

it('dark theme blends on the dark paper', () => {
  const dark = createUiTheme({ mode: 'dark' });
  const light = createUiTheme({ mode: 'light' });
  const painted = groundOf(dark, { bg: 'soft-warning' });
  expect(painted).toBe(asComputed(blend(dark.palette.background.paper, dark.palette.warning.main, 0.08)));
  expect(painted).not.toBe(asComputed(blend(light.palette.background.paper, dark.palette.warning.main, 0.08)));
});
