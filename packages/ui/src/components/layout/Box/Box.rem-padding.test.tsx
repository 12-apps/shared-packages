import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxBaseProps } from './Box.base';

/** A padding spelled `rem(N)`, beside spacing units (FUT-9455). */
describe('Box rem(N) padding (web)', () => {
  const theme = createTheme({ typography: { fontSize: 21 } });
  const paddingOf = (props: BoxBaseProps): string[] => {
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <Box {...props} dataTestId="box" />
      </ThemeProvider>,
    );
    const style = getComputedStyle(screen.getByTestId('box'));
    const sides = [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
    unmount();
    return sides;
  };

  it('writes the design px through the type scale, not as px', () => {
    const scaled = theme.typography.pxToRem(68);
    expect(scaled).toBe('6.375rem');
    expect(paddingOf({ pt: 'rem(68)', pb: 1 })).toEqual([scaled, '', '8px', '']);
  });

  it('lets the side win over the axis and the axis over p, whichever spells it', () => {
    const [x, y] = [theme.typography.pxToRem(14), theme.typography.pxToRem(7)];
    expect(paddingOf({ p: 2, px: 'rem(14)', py: 'rem(7)', pl: 0 })).toEqual([y, x, y, '0px']);
  });

  it('writes a below entry’s pr through the type scale too', () => {
    const { unmount } = render(
      <ThemeProvider theme={theme}>
        <Box below={{ from: 0, pr: 'rem(14)' }} dataTestId="box" />
      </ThemeProvider>,
    );
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText).join('');
    expect(rules).toContain(`padding-right: ${theme.typography.pxToRem(14)}`);
    expect(rules).not.toContain('rem(14)');
    unmount();
  });

  it('draws a number as before and nothing for a value that is no length', () => {
    expect(paddingOf({ p: 1.5 })).toEqual(['12px', '12px', '12px', '12px']);
    expect(paddingOf({ p: 'rem(x)' as BoxBaseProps['p'] })).toEqual(['', '', '', '']);
  });
});
