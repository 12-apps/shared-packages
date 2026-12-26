import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** A colour as react-native-web writes it into the page, so `#fff` and `rgb(255, 255, 255)` compare equal. */
function asComputed(color: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = String(ReactNative.StyleSheet.flatten({ backgroundColor: color }).backgroundColor);
  return getComputedStyle(probe).backgroundColor;
}

/** The `on-sunken` and `text-disabled` edges (FUT-9157), in both schemes. */
describe.each(['light', 'dark'] as const)('Box edge roles (native, %s)', (mode) => {
  const theme = createUiTheme({ mode });
  /** The edge one bordered box computes; it is unmounted before the next is drawn. */
  const edgeOf = (props: BoxProps): string => {
    const { unmount } = render(
      <UiProvider theme={theme}>
        <Box bordered {...props} testID="box" />
      </UiProvider>,
    );
    const { borderTopColor } = getComputedStyle(screen.getByTestId('box'));
    unmount();
    return borderTopColor;
  };

  it('on-sunken draws divider', () => {
    expect(edgeOf({ borderColor: 'on-sunken' })).toBe(asComputed(theme.palette.divider));
    expect(edgeOf({ borderColor: 'on-sunken', borderAlpha: 0.25 })).toBe(asComputed(theme.palette.divider));
  });

  it('text-disabled draws text.disabled, at the alpha asked', () => {
    expect(edgeOf({ borderColor: 'text-disabled' })).toBe(asComputed(theme.palette.text.disabled));
    expect(edgeOf({ borderColor: 'text-disabled', borderAlpha: 0.5 })).toBe(asComputed(alpha(theme.palette.text.disabled, 0.5)));
  });

  it('unset keeps today\'s style', () => {
    expect(edgeOf({})).toBe(asComputed(theme.palette.divider));
    expect(edgeOf({ borderColor: 'text-secondary' })).toBe(asComputed(theme.palette.text.secondary));
  });
});
