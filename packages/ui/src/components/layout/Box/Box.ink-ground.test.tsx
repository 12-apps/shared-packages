import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text';
import { Card } from '../Card/Card';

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

/** A filled surface hands down an ink of its own; `inverse` stays the page's body ink, the ground its content is judged on (FUT-8028). */
describe.each(['light', 'dark'] as const)('Box ink grounds in a clickable gradient Card (web, %s)', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));
  const colours = (around: (part: React.ReactElement) => React.ReactElement, box: React.ComponentProps<typeof Box>): string[] => {
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        {around(
          <Box {...box} dataTestId="ground">
            <Text ink="inverse">Now</Text>
          </Box>,
        )}
      </ThemeProvider>,
    );
    const drawn = [getComputedStyle(screen.getByTestId('ground')).backgroundColor, getComputedStyle(screen.getByText('Now')).color];
    unmount();
    return drawn;
  };

  it.each([{ bg: 'inverse' }, { bg: 'inverse-opaque' }, { tint: { color: 'text', alpha: 0.12 } }] as const)('%o is the ground and the ink of the page', (box) => {
    const inCard = colours((part) => <Card variant="gradient" interactive>{part}</Card>, box);
    expect(inCard[0]).toBe(colours((part) => part, box)[0]);
    if ('bg' in box) expect(inCard[1]).toBe(colours((part) => part, box)[1]);
  });
});
