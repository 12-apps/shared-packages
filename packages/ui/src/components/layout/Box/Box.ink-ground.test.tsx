import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { blend } from '../../../tokens/color';

/** `inverse-opaque` beside `inverse`, in both modes, and the web's silence on `androidElevation` (FUT-7072). */
describe.each(['light', 'dark'] as const)('Box ink grounds (web, %s)', (mode) => {
  const theme = createTheme({ palette: { mode } });
  const ground = (bg: 'inverse' | 'inverse-opaque') => {
    render(
      <ThemeProvider theme={theme}>
        <Box bg={bg} dataTestId="ground" />
      </ThemeProvider>,
    );
    return getComputedStyle(screen.getByTestId('ground')).backgroundColor;
  };

  it('paints inverse-opaque as the ink flattened onto the paper, with no alpha', () => {
    const painted = ground('inverse-opaque');
    expect(painted).toBe(blend(theme.palette.background.paper, theme.palette.text.primary, 0.9));
    expect(painted).toMatch(/^rgb\(/);
  });

  it('leaves inverse as the body ink itself', () => {
    const painted = ground('inverse');
    const probe = document.createElement('div');
    probe.style.backgroundColor = theme.palette.text.primary;
    expect(painted).toBe(probe.style.backgroundColor);
  });
});

describe('Box androidElevation (web)', () => {
  it('writes nothing to the page and keeps the layer', () => {
    render(<Box position="absolute" zIndex={40} androidElevation={40} dataTestId="layer" />);
    const layer = screen.getByTestId('layer');
    expect(layer).toHaveStyle({ zIndex: '40' });
    expect(layer).not.toHaveAttribute('androidElevation');
    expect(layer).not.toHaveAttribute('androidelevation');
  });
});
