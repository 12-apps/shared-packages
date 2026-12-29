import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { nativeBoxLayout, resolveBoxLayout } from './box-layout';
import { createUiTheme } from '../../../tokens/theme';
import { RowButton } from '../RowButton/RowButton.native';

/** `px(N)` on the box's own size, on native: the same number as dp, never the string (FUT-7258). */

const theme = createUiTheme();

describe('Box px(N) sizes (native)', () => {
  it('resolves to the numbers a View takes', () => {
    const layout = resolveBoxLayout({ width: 'px(24)', height: 'px(24.5)', minWidth: 'px(0)', maxWidth: 'px(320)' }, theme);
    expect(nativeBoxLayout(layout)).toEqual({ width: 24, height: 24.5, minWidth: 0, maxWidth: 320 });
  });

  it('keeps the plain numbers, words and percentages as they were', () => {
    const layout = resolveBoxLayout({ width: 24, height: 'auto', minWidth: '10%', maxWidth: '50%' }, theme);
    expect(nativeBoxLayout(layout)).toEqual({ width: 24, height: 'auto', minWidth: '10%', maxWidth: '50%' });
  });

  it('draws them, on a row button too', () => {
    render(<><Box width="px(24)" height="px(24)" dataTestId="box" /><RowButton aria-label="x" onClick={() => {}} width="px(44)" dataTestId="row" /></>);
    const { width, height } = getComputedStyle(screen.getByTestId('box'));
    expect([width, height]).toEqual(['24px', '24px']);
    expect(getComputedStyle(screen.getByTestId('row')).width).toBe('44px');
  });
});
