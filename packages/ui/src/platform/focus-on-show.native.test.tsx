import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform, TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFocusOnShow, type FocusOnShow } from './focus-on-show.native';

let hook: FocusOnShow;

function Host({ open = true, wanted = true }: { open?: boolean; wanted?: boolean }): React.JSX.Element {
  hook = useFocusOnShow(open, wanted);
  return <TextInput ref={hook.fieldRef} testID="field" />;
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe('useFocusOnShow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('leaves the focus to autoFocus off Android', () => {
    render(<Host />);
    expect(hook.autoFocus).toBe(true);
    hook.onShow();
    wait(1000);
    expect(screen.getByTestId('field')).not.toHaveFocus();
  });

  it('asks for no focus when none is wanted', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(<Host wanted={false} />);
    expect(hook.autoFocus).toBe(false);
    hook.onShow();
    wait(1000);
    expect(screen.getByTestId('field')).not.toHaveFocus();
  });

  it('focuses the field a moment after the modal is shown on Android', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(<Host />);
    expect(hook.autoFocus).toBe(false);
    hook.onShow();
    wait(99);
    expect(screen.getByTestId('field')).not.toHaveFocus();
    wait(1);
    expect(screen.getByTestId('field')).toHaveFocus();
  });

  it('drops the waiting focus when the modal closes first', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    const { rerender } = render(<Host />);
    hook.onShow();
    rerender(<Host open={false} />);
    wait(1000);
    expect(screen.getByTestId('field')).not.toHaveFocus();
  });
});
