/**
 * `focusOnMount` ON A DEVICE: THE SAME ASKING AS THE WEB'S (FUT-8746).
 *
 * The native field asks its `TextInput` for the focus as it mounts, and again
 * each frame until `isFocused()` says it has it once, then stops: a sheet that
 * slides in, or an Android window not yet focusable, refuses the first ask.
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

/** A handle that puts its own `focus` and `isFocused` on the field, before the field asks. */
const faked =
  (focus: () => void, isFocused: () => boolean) =>
  (input: TextInput | null): void => {
    if (!input) return;
    Object.assign(input, { focus, isFocused });
  };

/** `isFocused` that says no `times` times, then yes. */
const focusedAfter = (times: number) => {
  const isFocused = vi.fn(() => true);
  for (let refusal = 0; refusal < times; refusal += 1) isFocused.mockReturnValueOnce(false);
  return isFocused;
};

describe('Input (native): focusOnMount', () => {
  it('puts the caret in the field as it mounts', async () => {
    render(field({ focusOnMount: true }));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveFocus());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks again each frame until the TextInput says it has the focus, then stops', () => {
    const focus = vi.fn();
    render(field({ focusOnMount: true, inputRef: faked(focus, focusedAfter(2)) }));
    nextFrame();
    nextFrame();
    expect(focus).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it(`gives up after ${FOCUS_ON_MOUNT_TRIES} tries`, () => {
    const focus = vi.fn();
    render(field({ focusOnMount: true, inputRef: faked(focus, () => false) }));
    for (let frame = 0; frame < FOCUS_ON_MOUNT_TRIES + 5; frame += 1) nextFrame();
    expect(focus).toHaveBeenCalledTimes(FOCUS_ON_MOUNT_TRIES);
  });

  it('never takes the focus back once it had it', () => {
    const focus = vi.fn();
    render(field({ focusOnMount: true, inputRef: faked(focus, () => true) }));
    for (let frame = 0; frame < 5; frame += 1) nextFrame();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('takes no focus without it, and hands nothing new to the TextInput', async () => {
    render(field({}));
    await waitFor(() => expect(screen.getByTestId('search')).not.toHaveFocus());
    expect(screen.getByTestId('search').hasAttribute('focusonmount')).toBe(false);
  });
});
