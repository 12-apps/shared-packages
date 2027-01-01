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

/** `equalPart` (FUT-9321), native half. */

const draw = (props: Partial<ButtonProps>) => render(<Button size="sm" dataTestId="act" {...{ children: 'Seg', ...props }} />);
const button = () => screen.getByTestId('act');
const PART = { width: '100%', minWidth: '0px', paddingLeft: '0px', paddingRight: '0px' } as const;

describe('Button equalPart (native)', () => {
  it('fills its track, shrinks below its words and has no side room', () => {
    draw({ equalPart: true });
    expect(button()).toHaveStyle(PART);
  });

  it('changes nothing when absent or false', () => {
    const { unmount } = draw({});
    const plain = button().className;
    const style = button().getAttribute('style');
    expect(button()).toHaveStyle({ paddingLeft: '12px' });
    unmount();
    draw({ equalPart: false });
    expect(button().className).toBe(plain);
    expect(button().getAttribute('style')).toBe(style);
  });

  it('wins over paddingX and dense', () => {
    const { unmount } = draw({ equalPart: true, paddingX: 'px(9)' });
    expect(button()).toHaveStyle(PART);
    unmount();
    draw({ equalPart: true, dense: true });
    expect(button()).toHaveStyle(PART);
  });

  it('keeps the height a finger needs when asked for one', () => {
    draw({ equalPart: true, minTapHeight: 'px(48)' });
    expect(button()).toHaveStyle({ minHeight: '48px', width: '100%' });
  });

  it('never reaches the element', () => {
    draw({ equalPart: true });
    expect(Object.keys(pressable.mock.lastCall?.[0] ?? {})).toContain('testID');
    expect(Object.keys(pressable.mock.lastCall?.[0] ?? {})).not.toContain('equalPart');
  });
});
