import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** Native has no type scale in a style: a `rem(N)` padding is N dp (FUT-9455). */
describe('Box rem(N) padding (native)', () => {
  const theme = createUiTheme({ mode: 'light' });
  const paddingOf = (props: BoxProps): string[] => {
    const { unmount } = render(
      <UiProvider theme={theme}>
        <Box {...props} testID="box" />
      </UiProvider>,
    );
    const style = getComputedStyle(screen.getByTestId('box'));
    const sides = [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
    unmount();
    return sides;
  };

  it('draws the design px as dp, the side over the axis over p', () => {
    expect(paddingOf({ p: 'rem(68)', px: 'rem(14)', pl: 0 })).toEqual(['68px', '14px', '68px', '0px']);
  });

  it('draws a below entry’s pr the same, where the entry holds', () => {
    expect(paddingOf({ p: 1, below: { phoneOrTouch: true, pr: 'rem(14)' } })[1]).toBe('14px');
  });

  it('counts it in a scrolling box, whose padding is its content’s', () => {
    render(
      <UiProvider theme={theme}>
        <Box scroll p="rem(20)" testID="scroller">
          <span />
        </Box>
      </UiProvider>,
    );
    const content = screen.getByTestId('scroller-viewport').firstElementChild as HTMLElement;
    expect(getComputedStyle(content).paddingTop).toBe('20px');
  });
});
