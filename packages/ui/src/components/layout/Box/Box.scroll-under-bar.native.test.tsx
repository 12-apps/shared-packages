import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { nativeBoxLayout, resolveBoxLayout } from './box-layout';
import { createUiTheme } from '../../../tokens/theme';
import { Stack } from '../Stack/Stack.native';

/** Native has no sticky position and scrolls no control into view: both props are taken and draw nothing (FUT-8509). */

const theme = createUiTheme();

describe('an expression on top, on native', () => {
  it('writes nothing, sticky or not', () => {
    const top = 'var(--bar-height, 0px)';
    expect(nativeBoxLayout(resolveBoxLayout({ position: 'sticky', top, zIndex: 2 }, theme))).toEqual({ zIndex: 2 });
    expect(nativeBoxLayout(resolveBoxLayout({ position: 'absolute', top, left: 4 }, theme))).toEqual({ position: 'absolute', left: 4 });
  });

  it('leaves a number as it was', () => {
    expect(nativeBoxLayout(resolveBoxLayout({ position: 'absolute', top: 4 }, theme))).toEqual({ position: 'absolute', top: 4 });
  });
});

describe('controlsScrollMargin on native', () => {
  it('draws the box as without it, on Stack too, and hands the View no such prop', () => {
    const margin = { top: 'var(--bar-height, 0px)', bottom: 2 } as const;
    render(<><Box p={1} controlsScrollMargin={margin} dataTestId="set" /><Box p={1} dataTestId="unset" /><Stack controlsScrollMargin={margin} dataTestId="stack" /><Stack dataTestId="plain" /></>);
    expect(screen.getByTestId('set').outerHTML.replace('"set"', '"unset"')).toBe(screen.getByTestId('unset').outerHTML);
    expect(screen.getByTestId('stack').outerHTML.replace('"stack"', '"plain"')).toBe(screen.getByTestId('plain').outerHTML);
  });
});
