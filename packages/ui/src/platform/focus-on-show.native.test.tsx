import { act, renderHook } from '@testing-library/react';
import { Platform, type TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFocusOnShow } from './focus-on-show.native';

const elapse = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** The hook over a field that only counts how often it is focused. */
function mount(wanted = true) {
  const focus = vi.fn();
  const { result, rerender, unmount } = renderHook(({ open }) => useFocusOnShow(open, wanted), {
    initialProps: { open: true },
  });
  result.current.fieldRef.current = { focus } as unknown as TextInput;
  return { focus, result, rerender, unmount };
}

describe('useFocusOnShow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('leaves the focus to autoFocus on iOS', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const { focus, result } = mount();
    expect(result.current.autoFocus).toBe(true);
    result.current.onShow();
    elapse(1000);
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses the field as the modal is shown in a browser, never by autoFocus', () => {
    const { focus, result } = mount();
    expect(result.current.autoFocus).toBe(false);
    result.current.onShow();
    expect(focus).toHaveBeenCalledOnce();
  });

  it.each(['android', 'web'] as const)('asks for no focus when none is wanted on %s', (os) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    const { focus, result } = mount(false);
    expect(result.current.autoFocus).toBe(false);
    result.current.onShow();
    elapse(1000);
    expect(focus).not.toHaveBeenCalled();
  });

  it('focuses the field a moment after the modal is shown on Android', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const { focus, result } = mount();
    expect(result.current.autoFocus).toBe(false);
    result.current.onShow();
    elapse(99);
    expect(focus).not.toHaveBeenCalled();
    elapse(1);
    expect(focus).toHaveBeenCalledOnce();
  });

  it('drops the waiting focus when the modal closes or goes away first', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const closed = mount();
    closed.result.current.onShow();
    closed.rerender({ open: false });
    const gone = mount();
    gone.result.current.onShow();
    gone.unmount();
    elapse(1000);
    expect(closed.focus).not.toHaveBeenCalled();
    expect(gone.focus).not.toHaveBeenCalled();
  });
});
