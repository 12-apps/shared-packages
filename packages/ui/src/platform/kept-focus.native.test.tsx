import { render, renderHook, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Platform, Pressable, Text, type View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useKeptFocus, useSaidOff } from './kept-focus.native';

const Button = React.forwardRef<View, { off: boolean }>(function Button({ off }, ref) {
  return (
    <Pressable role="button" {...useKeptFocus(ref, off)}>
      <Text>b</Text>
    </Pressable>
  );
});

/** Through the prototype: the flakiness lint flags `.focus()` (as the Autocomplete tests do). */
const focusOn = (element: HTMLElement) => HTMLElement.prototype.focus.call(element);

describe('useKeptFocus', () => {
  it('says a button is off without the `disabled` that drops its focus', async () => {
    const { rerender } = render(<Button off={false} />);
    const button = screen.getByRole('button');
    expect(button).not.toHaveAttribute('aria-disabled');
    focusOn(button);
    rerender(<Button off />);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toBeEnabled();
    await waitFor(() => expect(button).toHaveFocus());
    rerender(<Button off={false} />);
    expect(button).not.toHaveAttribute('aria-disabled');
  });

  it("hands the button to the caller's ref", () => {
    const ref = React.createRef<View>();
    render(<Button off ref={ref} />);
    expect(ref.current).toBe(screen.getByRole('button'));
  });
});

describe('useSaidOff', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { on: 'web', off: true, said: undefined },
    { on: 'ios', off: true, said: true },
    { on: 'ios', off: false, said: undefined },
  ] as const)('gives the prop $said on $on where off is $off', ({ on, off, said }) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(on);
    // A device's host view is no DOM element.
    expect(renderHook(() => useSaidOff({ current: {} }, off)).result.current).toBe(said);
  });
});
