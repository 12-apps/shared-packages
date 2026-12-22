import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Backdrop } from './backdrop.native';
import { pressWithMouse, tap } from '../__tests__/press.native';

const backdrop = (): HTMLElement => screen.getByTestId('b');

describe('Backdrop (native)', () => {
  it('fills its parent, in the colour asked for, out of reach of a reader and of the keyboard', () => {
    render(<Backdrop testID="b" style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }} />);
    expect(getComputedStyle(backdrop())).toMatchObject({
      position: 'absolute', left: '0px', top: '0px', right: '0px', bottom: '0px', backgroundColor: 'rgba(0, 0, 0, 0.5)',
    });
    expect(backdrop()).toHaveAttribute('aria-hidden', 'true');
    // Even a -1 lets a focus trap put the focus here.
    expect(backdrop()).not.toHaveAttribute('tabindex');
  });

  it('answers a press of the mouse once, with no argument', () => {
    const onPress = vi.fn();
    render(<Backdrop testID="b" onPress={onPress} />);
    pressWithMouse(backdrop());
    expect(onPress.mock.calls).toEqual([[]]);
  });

  it.each([['with', vi.fn()], ['without', undefined]] as const)(
    'cancels the click a browser sends after a tap, %s something to do',
    (_, onPress) => {
      render(<Backdrop testID="b" onPress={onPress} />);
      expect(tap(backdrop())).toEqual({ clickFollows: false });
      if (onPress) expect(onPress.mock.calls).toEqual([[]]);
    },
  );

  it('keeps every press from a Pressable it is written in, with nothing to do itself', () => {
    const outer = vi.fn();
    render(<Pressable onPress={outer} testID="outer"><Backdrop testID="b" /></Pressable>);
    pressWithMouse(backdrop());
    tap(backdrop());
    expect(outer).not.toHaveBeenCalled();
    pressWithMouse(screen.getByTestId('outer'));
    expect(outer).toHaveBeenCalledTimes(1);
  });
});
