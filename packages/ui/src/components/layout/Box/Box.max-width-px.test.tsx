import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';

const maxWidthOf = (maxWidth: React.ComponentProps<typeof Box>['maxWidth']): string => {
  render(
    <ThemeProvider theme={createTheme({ typography: { fontSize: 21 } })}>
      <Box maxWidth={maxWidth} dataTestId="box" />
    </ThemeProvider>,
  );
  return window.getComputedStyle(screen.getByTestId('box')).maxWidth;
};

describe('Box maxWidth in px(N) (web)', () => {
  it('writes that very px, whatever the type scale', () => {
    expect(maxWidthOf('px(420)')).toBe('420px');
  });

  it('keeps a plain number on the type scale', () => {
    expect(maxWidthOf(420)).toMatch(/rem$/u);
  });
});
