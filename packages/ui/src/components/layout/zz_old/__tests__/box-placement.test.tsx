import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box, layoutToSx } from '../Box';
import { resolveBoxLayout } from '../box-layout';
import { createUiTheme } from '../../../../tokens/theme';

/**
 * FUT-6991: THE PLACEMENT, SIZE-LIMIT AND BORDER PROPS ON THE WEB.
 *
 * What a screen did through `sx` (an absolute bar over a camera pane, a
 * clipped card, a capped column, one divider edge) as neutral props, read off
 * what emotion painted.
 */
describe('Box placement, size limits and borders (web)', () => {
  it('places an absolute child on its offsets, a side over `inset`, through rem', () => {
    render(
      <Box position="relative" dataTestId="frame">
        <Box position="absolute" inset={0} bottom={16} zIndex={2} dataTestId="bar" />
      </Box>,
    );
    expect(screen.getByTestId('frame')).toHaveStyle({ position: 'relative' });
    expect(screen.getByTestId('bar')).toHaveStyle({
      position: 'absolute',
      top: '0rem',
      left: '0rem',
      right: '0rem',
      bottom: '1rem',
      zIndex: '2',
    });
  });

  it('writes a percentage offset as given', () => {
    render(<Box position="absolute" top="50%" left="50%" dataTestId="center" />);
    expect(screen.getByTestId('center')).toHaveStyle({ top: '50%', left: '50%' });
  });

  it("names a layer from the theme's zIndex scale, and stackedOverlay clears a sheet stack", () => {
    render(
      <>
        <Box zIndex="modal" dataTestId="modal" />
        <Box zIndex="stackedOverlay" dataTestId="over" />
      </>,
    );
    expect(screen.getByTestId('modal')).toHaveStyle({ zIndex: '1300' });
    expect(screen.getByTestId('over')).toHaveStyle({ zIndex: '1400' });
  });

  it('clips and caps the width', () => {
    render(<Box overflow="hidden" maxWidth={320} aspectRatio={2.5} dataTestId="cap" />);
    // jsdom's CSSOM drops `aspect-ratio`; the sx case below pins that value.
    expect(screen.getByTestId('cap')).toHaveStyle({ overflow: 'hidden', maxWidth: '20rem' });
  });

  it('keeps zIndex and aspectRatio bare numbers in sx', () => {
    expect(layoutToSx({ zIndex: 2, aspectRatio: 1, maxWidth: 320, top: 8 }, createTheme())).toEqual({
      zIndex: 2,
      aspectRatio: 1,
      maxWidth: '20rem',
      top: '0.5rem',
    });
  });

  it('draws one edge only, the other three zeroed, in px', () => {
    render(<Box bordered="bottom" dataTestId="edge" />);
    expect(screen.getByTestId('edge')).toHaveStyle({
      borderTopWidth: '0px',
      borderLeftWidth: '0px',
      borderRightWidth: '0px',
      borderBottomWidth: '1px',
      borderStyle: 'solid',
    });
  });

  it('paints the border in a palette role, the divider by default', () => {
    const ui = createUiTheme();
    expect(resolveBoxLayout({ bordered: true }, ui).borderColor).toBe(ui.palette.divider);
    expect(resolveBoxLayout({ bordered: 'left', borderColor: 'primary' }, ui).borderColor).toBe(ui.palette.primary.main);
    expect(resolveBoxLayout({ borderColor: 'primary' }, ui)).toEqual({});
  });

  it("keeps bordered='top' the line it always was", () => {
    expect(resolveBoxLayout({ bordered: 'top' }, createUiTheme())).toEqual({
      borderWidth: 0,
      borderTopWidth: 1,
      borderStyle: 'solid',
      borderColor: 'rgba(0, 0, 0, 0.12)',
    });
  });
});
