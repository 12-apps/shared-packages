import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { applyBelow, NO_CONTAINER, withContainer } from './box-below';
import { nativeBoxLayout, resolveBoxLayout } from './box-layout';
import { createUiTheme } from '../../../tokens/theme';
import { Stack } from '../Stack/Stack.native';
import type { BoxBaseProps } from './Box.base';

/** React Native has no custom property: a `pr` expression draws nothing there, and the side keeps what is under it. */

const ROOM = 'var(--edge-room, 0px)';
const theme = createUiTheme();
const drawnAt = (props: BoxBaseProps, width: number) =>
  nativeBoxLayout(resolveBoxLayout(applyBelow(props, withContainer(NO_CONTAINER, 'room', width)).props, theme));

describe('Box pr as an expression (native)', () => {
  it('draws the side from px, or p, on Stack too', () => {
    render(<><Box px={2} pr={ROOM} dataTestId="set" /><Box px={2} dataTestId="unset" /><Stack p={1} pr={ROOM} dataTestId="stack" /></>);
    expect(getComputedStyle(screen.getByTestId('set')).paddingRight).toBe('16px');
    expect(screen.getByTestId('set').outerHTML.replace('"set"', '"unset"')).toBe(screen.getByTestId('unset').outerHTML);
    expect(getComputedStyle(screen.getByTestId('stack')).paddingRight).toBe('8px');
  });

  it('takes units from a below entry that holds, and keeps its own pr under an expression', () => {
    const units = { px: 2, pr: 3, below: { container: 'room', width: 'px(360)', pr: 1 } } as const;
    expect([359, 360].map((width) => drawnAt(units, width).paddingRight)).toEqual([8, 24]);
    const expression = { px: 2, pr: 3, below: { container: 'room', width: 'px(360)', pr: ROOM } } as const;
    expect([359, 360].map((width) => drawnAt(expression, width).paddingRight)).toEqual([24, 24]);
  });
});
