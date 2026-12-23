import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { nativeBoxLayout, resolveBoxLayout } from './box-layout';
import { createUiTheme } from '../../../tokens/theme';
import { RowButton } from '../RowButton/RowButton.native';

/** `px(N)` on native: the same number as dp, never the string (FUT-7303). */

const theme = createUiTheme();

describe('Box px(N) (native)', () => {
  it('resolves to the numbers a View takes', () => {
    const layout = resolveBoxLayout({ position: 'absolute', inset: 'px(-16)', left: '25%', minHeight: 'px(56.5)' }, theme);
    expect(nativeBoxLayout(layout)).toEqual({ position: 'absolute', top: -16, right: -16, bottom: -16, left: '25%', minHeight: 56.5 });
  });

  it('resolves each side given on its own', () => {
    const layout = resolveBoxLayout({ position: 'absolute', top: 'px(1)', right: 'px(2)', bottom: 'px(3)', left: 'px(4)' }, theme);
    expect(nativeBoxLayout(layout)).toEqual({ position: 'absolute', top: 1, right: 2, bottom: 3, left: 4 });
  });

  it('draws them, on a row button too', () => {
    render(<><Box position="absolute" top="px(-16)" minHeight="px(56.5)" dataTestId="box" /><RowButton aria-label="x" onClick={() => {}} minHeight="px(44)" dataTestId="row" /></>);
    const { top, minHeight } = getComputedStyle(screen.getByTestId('box'));
    expect([top, minHeight]).toEqual(['-16px', '56.5px']);
    expect(getComputedStyle(screen.getByTestId('row')).minHeight).toBe('44px');
  });

  it('raises a lower maxHeight to it, as CSS does', () => {
    render(<Box maxHeight={40} minHeight="px(56.5)" dataTestId="box" />);
    expect(getComputedStyle(screen.getByTestId('box')).maxHeight).toBe('56.5px');
  });
});
