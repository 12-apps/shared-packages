import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';

const pressable = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());
/** react-native-web drops an unknown prop before the DOM: only what the button hands `Pressable` shows a leak. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>(function Pressable(props, ref) {
    pressable(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

/** `paddingY` (FUT-7355), native half: dp, exactly. */

const draw = (props: Partial<ButtonProps>) =>
  render(<Button size="sm" dataTestId="act" {...{ children: 'Relatar', ...props }} />);
const button = () => screen.getByTestId('act');
const ICON = { icon: <i />, children: undefined, 'aria-label': 'Remover' } as const;

describe('Button paddingY (native)', () => {
  it('draws dp in both spellings, the sides left alone', () => {
    const { unmount } = draw({ paddingY: 'px(6)' });
    expect(button()).toHaveStyle({ paddingTop: '6px', paddingBottom: '6px', paddingLeft: '12px' });
    unmount();
    draw({ paddingY: 5 });
    expect(button()).toHaveStyle({ paddingTop: '5px', paddingBottom: '5px' });
  });

  it('stands beside paddingX, beside dense and on an icon-only button', () => {
    const { unmount } = draw({ paddingY: 'px(6)', paddingX: 'px(9)' });
    expect(button()).toHaveStyle({ paddingTop: '6px', paddingLeft: '9px' });
    unmount();
    const dense = draw({ paddingY: 'px(6)', dense: true });
    expect(button()).toHaveStyle({ paddingTop: '6px', paddingLeft: '8px' });
    dense.unmount();
    draw({ ...ICON, paddingY: 'px(5)' });
    expect(button()).toHaveStyle({ paddingTop: '5px', paddingBottom: '5px', paddingLeft: '0px' });
  });

  it('is nothing on a tapSize square or an inline button', () => {
    const { unmount } = draw({ paddingY: 'px(6)', tapSize: 44 });
    expect(button()).toHaveStyle({ paddingTop: '0px', paddingBottom: '0px' });
    unmount();
    draw({ paddingY: 'px(6)', inline: true });
    expect(button()).toHaveStyle({ paddingTop: '0px', paddingBottom: '0px' });
  });

  it('never reaches the element', () => {
    draw({ paddingY: 'px(6)' });
    expect(Object.keys(pressable.mock.lastCall?.[0] ?? {})).toContain('testID');
    expect(Object.keys(pressable.mock.lastCall?.[0] ?? {})).not.toContain('paddingY');
  });
});
