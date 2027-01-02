import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '../Button';
import type { ButtonProps } from '../Button.types';

/** `borderColor="divider"` on the web button (FUT-9324). */
describe.each(['light', 'dark'] as const)('Button borderColor (web), %s', (mode) => {
  const theme = createTheme({ palette: { mode } });
  const edgeOf = (props: ButtonProps): string => {
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <Button variant="outline" color="neutral" dataTestId="edge" {...props}>Another</Button>
      </ThemeProvider>,
    );
    const { borderTopColor } = getComputedStyle(screen.getByTestId('edge'));
    expect(screen.getByTestId('edge').getAttributeNames()).not.toContain('bordercolor');
    unmount();
    return borderTopColor.replaceAll(' ', '');
  };

  it('rests in the theme divider, and in the variant border unasked', () => {
    const divider = theme.palette.divider.replaceAll(' ', '');
    expect(edgeOf({ borderColor: 'divider' })).toBe(divider);
    expect(edgeOf({})).not.toBe(divider);
  });

  it.each([['disabled', { disabled: true }], ['loading', { loading: true }]] as const)('keeps the variant border %s', (_name, state) => {
    expect(edgeOf({ ...state, borderColor: 'divider' })).toBe(edgeOf(state));
  });
});
