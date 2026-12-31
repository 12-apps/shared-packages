/** The required mark of a drawn `Label` (FUT-8240): the error's ink where the label paints no tint, the words' ink on a tint of its own. */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Label } from './Label';
import { type LabelStyleFlags, markColor } from './Label.styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { mix } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const FLAGS: LabelStyleFlags = {
  variant: 'default', size: 'md', color: 'primary', weight: 'regular', transform: 'none', align: 'left', error: false, disabled: false,
  glow: false, pulse: false, ripple: false, srOnly: false, nowrap: false, truncate: false, clickable: false,
};
/** The ink an element is drawn in: jsdom leaves `inherit` as it is written, so the parent answers for it. */
const inkOf = (element: Element): string => {
  const { color } = globalThis.getComputedStyle(element);
  return color === 'inherit' && element.parentElement ? inkOf(element.parentElement) : color;
};
/** One spelling for a colour the theme writes as a hex and the page writes as `rgb()`. */
const plain = (color: string): string => mix(color, color, 0);

afterEach(cleanup);

describe.each(['light', 'dark'] as const)('the required mark, %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode })));

  /** The inks of the mark and of the words beside it. */
  const drawn = (variant: LabelStyleFlags['variant'], asteriskPlacement: 'start' | 'end') => {
    render(
      <ThemeProvider theme={theme}>
        <Label variant={variant} color="primary" required asteriskPlacement={asteriskPlacement} dataTestId="label">Name</Label>
      </ThemeProvider>,
    );
    return { mark: inkOf(screen.getByText('*')), words: inkOf(screen.getByTestId('label')) };
  };

  it.each([['default', 'start'], ['default', 'end'], ['outlined', 'end'], ['minimal', 'end']] as const)('is the error ink on a %s label, at its %s', (variant, placement) => {
    const { mark, words } = drawn(variant, placement);
    expect(plain(mark)).toBe(plain(markColor(theme, { ...FLAGS, variant })));
    expect(plain(mark)).not.toBe(plain(words));
  });

  it('is the ink of the words on a filled label', () => {
    const { mark, words } = drawn('filled', 'end');
    expect(mark).toBe(words);
  });
});
