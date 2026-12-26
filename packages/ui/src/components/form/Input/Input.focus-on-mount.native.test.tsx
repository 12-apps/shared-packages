/**
 * `focusOnMount` ON A DEVICE: THE SAME ASKING AS THE WEB'S (FUT-8746).
 *
 * The native field asks its `TextInput` for the focus as it mounts, and again
 * each frame until `isFocused()` says it has it once, then stops: a sheet that
 * slides in, or an Android window not yet focusable, refuses the first ask.
 */
import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input } from './Input.native';
import { FOCUS_ON_MOUNT_TRIES } from '../../../platform/focus-on-mount';
import { UiProvider } from '../../../provider/UiProvider.native';

let frames: FrameRequestCallback[] = [];
const runFrame = (): void => {
  const due = frames;
  frames = [];
  act(() => due.forEach((frame) => frame(0)));
};

beforeEach(() => {
  frames = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    frames = [];
  });
});
afterEach(() => {
  cleanup();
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

describe('Input (native): focusOnMount', () => {
  it('puts the caret in the field as it mounts', () => {
    render(field({ focusOnMount: true }));
    expect(document.activeElement).toBe(screen.getByTestId('search'));
    expect(frames).toHaveLength(0);
  });

  it('asks again each frame until the TextInput says it has the focus, then stops', () => {
    let refused = 2;
    const focus = vi.fn();
    render(field({ focusOnMount: true, inputRef: faked(focus, () => refused-- <= 0) }));
    runFrame();
    runFrame();
    expect(focus).toHaveBeenCalledTimes(3);
    expect(frames).toHaveLength(0);
  });

  it(`gives up after ${FOCUS_ON_MOUNT_TRIES} tries`, () => {
    const focus = vi.fn();
    render(field({ focusOnMount: true, inputRef: faked(focus, () => false) }));
    for (let frame = 0; frame < FOCUS_ON_MOUNT_TRIES + 5; frame += 1) runFrame();
    expect(focus).toHaveBeenCalledTimes(FOCUS_ON_MOUNT_TRIES);
  });

  it('never takes the focus back once it had it', () => {
    const focus = vi.fn();
    render(field({ focusOnMount: true, inputRef: faked(focus, () => true) }));
    for (let frame = 0; frame < 5; frame += 1) runFrame();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('takes no focus without it, and hands nothing new to the TextInput', () => {
    render(field({}));
    expect(document.activeElement).toBe(document.body);
    expect(screen.getByTestId('search').hasAttribute('focusonmount')).toBe(false);
  });
});
