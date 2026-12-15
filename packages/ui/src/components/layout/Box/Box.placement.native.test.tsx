import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { resolveBoxLayout, splitScrollLayout } from './box-layout';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

/** FUT-6991: the same props through react-native-web, as dp in a `style`. */
describe('Box placement, size limits and borders (native)', () => {
  it('resolves offsets with a side over `inset`, and no key for what is unset', () => {
    expect(resolveBoxLayout({ position: 'absolute', inset: 0, bottom: 16 }, theme)).toEqual({
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 16,
      left: 0,
    });
    expect(resolveBoxLayout({ top: '50%' }, theme)).toEqual({ top: '50%' });
  });

  it("resolves a layer name from the theme's zIndex scale, a number as given", () => {
    expect(resolveBoxLayout({ zIndex: 'appBar' }, theme).zIndex).toBe(1100);
    expect(resolveBoxLayout({ zIndex: 'stackedOverlay' }, theme).zIndex).toBe(1400);
    expect(resolveBoxLayout({ zIndex: 2 }, theme).zIndex).toBe(2);
  });

  it('paints placement, clip, cap and ratio on the view', () => {
    render(
      <Box position="relative" overflow="hidden" maxWidth={320} aspectRatio={1} dataTestId="pane">
        <Box position="absolute" top={0} left={0} right={0} zIndex={2} dataTestId="bar" />
      </Box>,
    );
    // react-native-web writes `overflow` as its two axes.
    expect(screen.getByTestId('pane')).toHaveStyle({ position: 'relative', overflowX: 'hidden', overflowY: 'hidden', maxWidth: '320px' });
    expect(screen.getByTestId('pane').style.aspectRatio).toBe('1');
    expect(screen.getByTestId('bar')).toHaveStyle({ position: 'absolute', top: '0px', left: '0px', right: '0px', zIndex: '2' });
  });

  it('draws one edge in the role it is given', () => {
    render(
      <UiProvider theme={theme}>
        <Box bordered="left" borderColor="success" dataTestId="edge" />
      </UiProvider>,
    );
    expect(screen.getByTestId('edge')).toHaveStyle({
      borderLeftWidth: '1px',
      borderTopWidth: '0px',
      borderRightWidth: '0px',
      borderBottomWidth: '0px',
    });
    expect(resolveBoxLayout({ bordered: 'left', borderColor: 'success' }, theme).borderColor).toBe(theme.palette.success.main);
  });

  it('keeps placement on the scrolling box, not on its content', () => {
    const { box, content } = splitScrollLayout(resolveBoxLayout({ position: 'absolute', inset: 0, overflow: 'hidden', p: 1 }, theme));
    expect(box).toMatchObject({ position: 'absolute', top: 0, overflow: 'hidden' });
    expect(content).toEqual({ paddingTop: 8, paddingRight: 8, paddingBottom: 8, paddingLeft: 8 });
  });
});
