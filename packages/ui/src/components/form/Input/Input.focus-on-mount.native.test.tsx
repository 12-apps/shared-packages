/**
 * `focusOnMount` ON A DEVICE: THE SAME ASKING AS THE WEB'S (FUT-8746).
 *
 * The native field asks its `TextInput` for the focus as it mounts, and again
 * each frame until its own `onFocus` comes once, then stops: a sheet that
 * slides in, or an Android window not yet focusable, refuses the first ask.
 * `isFocused()` proves nothing here: React Native sets it inside `focus()`.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input } from './Input.native';
import { FOCUS_ON_MOUNT_TRIES } from '../../../platform/focus-on-mount';
import { UiProvider } from '../../../provider/UiProvider.native';

/** Draws one frame: the frames are faked, so the test decides when each one comes. */
const nextFrame = (): void => {
  act(() => {
    vi.advanceTimersByTime(16);
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const field = (props: React.ComponentProps<typeof Input>): React.JSX.Element => (
  <UiProvider>
    <Input label="Buscar" testID="search" {...props} />
  </UiProvider>
);

/**
 * A `TextInput` that behaves as React Native's does: `focus()` marks the field
 * focused at once (so `isFocused()` says yes before the device answers), a
 * second `focus()` on a field marked focused does nothing, and only a device
 * that takes the focus sends `onFocus`. This device refuses the first
 * `refusals` asks that reach it, then takes the next one.
 */
const deviceRefusing = (refusals: number) => {
  const asked = vi.fn();
  const state = { marked: false, refused: 0 };
  const handle = (input: TextInput | null): void => {
    if (!input) return;
    const take = input.focus.bind(input);
    Object.assign(input, {
      isFocused: () => state.marked,
      blur: () => {
        state.marked = false;
      },
      focus: () => {
        if (state.marked) return;
        state.marked = true;
        asked();
        if (state.refused < refusals) state.refused += 1;
        else take();
      },
    });
  };
  return { asked, handle };
};

describe('Input (native): focusOnMount', () => {
  it('puts the caret in the field as it mounts', async () => {
    render(field({ focusOnMount: true }));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveFocus());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks again each frame until the field\'s own onFocus comes, then stops', async () => {
    const device = deviceRefusing(2);
    const onFocus = vi.fn();
    render(field({ focusOnMount: true, onFocus, inputRef: device.handle }));
    nextFrame();
    nextFrame();
    await waitFor(() => expect(screen.getByTestId('search')).toHaveFocus());
    expect(device.asked).toHaveBeenCalledTimes(3);
    expect(onFocus).toHaveBeenCalledTimes(1);
    for (let frame = 0; frame < 5; frame += 1) nextFrame();
    expect(device.asked).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it(`gives up after ${FOCUS_ON_MOUNT_TRIES} tries`, async () => {
    const device = deviceRefusing(Number.POSITIVE_INFINITY);
    render(field({ focusOnMount: true, inputRef: device.handle }));
    for (let frame = 0; frame < FOCUS_ON_MOUNT_TRIES + 5; frame += 1) nextFrame();
    expect(device.asked).toHaveBeenCalledTimes(FOCUS_ON_MOUNT_TRIES);
    await waitFor(() => expect(screen.getByTestId('search')).not.toHaveFocus());
  });

  it('never takes the focus back once it had it', async () => {
    const device = deviceRefusing(0);
    render(field({ focusOnMount: true, inputRef: device.handle }));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveFocus());
    for (let frame = 0; frame < 5; frame += 1) nextFrame();
    expect(device.asked).toHaveBeenCalledTimes(1);
  });

  it('takes no focus without it, and hands nothing new to the TextInput', async () => {
    render(field({}));
    await waitFor(() => expect(screen.getByTestId('search')).not.toHaveFocus());
    expect(screen.getByTestId('search').hasAttribute('focusonmount')).toBe(false);
  });
});
