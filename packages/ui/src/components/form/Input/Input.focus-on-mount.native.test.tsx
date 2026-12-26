/**
 * `focusOnMount` ON A DEVICE (FUT-8746).
 *
 * The native field asks its `TextInput` for the focus once, as it mounts. It
 * never asks again, so it never
 * blurs the field: on React Native `onFocus` comes after `focus()` returns,
 * and a blur in between drops the keyboard and tells the caller's `onBlur`.
 */
import { act, cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Input } from './Input.native';
import { UiProvider } from '../../../provider/UiProvider.native';

/** Lets `ms` go by: the timers and the frames are faked, so the test decides when each one comes. */
const elapse = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/**
 * A `TextInput` as React Native's: `focus()` and `blur()` mark the field in JS
 * at once and send a command to the device (a second `focus()` on a marked
 * field sends none); the device runs the commands later, in order, and only
 * then the field's `onFocus` or `onBlur` comes, as Fabric's view commands do.
 */
const device = () => {
  const commands: Array<'focus' | 'blur'> = [];
  const asked = vi.fn();
  const state = { marked: false };
  const real = { focus: (): void => undefined, blur: (): void => undefined };
  const handle = (input: TextInput | null): void => {
    if (!input) return;
    real.focus = input.focus.bind(input);
    real.blur = input.blur.bind(input);
    Object.assign(input, {
      isFocused: () => state.marked,
      focus: () => {
        if (state.marked) return;
        state.marked = true;
        asked();
        commands.push('focus');
      },
      blur: () => {
        if (!state.marked) return;
        state.marked = false;
        commands.push('blur');
      },
    });
  };
  /** The device runs what it was sent. */
  const run = (): void => {
    act(() => {
      for (const command of commands.splice(0)) real[command]();
    });
  };
  return { asked, handle, run };
};

type FieldProps = React.ComponentProps<typeof Input>;

const field = (props: FieldProps): React.JSX.Element => <Input label="Buscar" testID="search" {...props} />;

const onPage = (props: FieldProps): React.JSX.Element => <UiProvider>{field(props)}</UiProvider>;

describe('Input (native): focusOnMount', () => {
  it('puts the caret in the field as it mounts on a page', () => {
    const onFocus = vi.fn();
    render(onPage({ focusOnMount: true, onFocus }));
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['before the next frame', 0],
    ['a frame later', 16],
  ])('asks once and never blurs the field when its onFocus comes %s', (_when, late) => {
    const at = device();
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(onPage({ focusOnMount: true, onFocus, onBlur, inputRef: at.handle }));
    elapse(late);
    at.run();
    for (let frame = 0; frame < 5; frame += 1) {
      elapse(16);
      at.run();
    }
    expect(at.asked).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).not.toHaveBeenCalled();
  });

  it('takes no focus without it, and hands nothing new to the TextInput', () => {
    const onFocus = vi.fn();
    const { getByTestId } = render(onPage({ onFocus }));
    elapse(1000);
    expect(onFocus).not.toHaveBeenCalled();
    expect(getByTestId('search').hasAttribute('focusonmount')).toBe(false);
  });
});
