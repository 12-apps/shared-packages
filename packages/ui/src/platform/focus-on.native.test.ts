import { AccessibilityInfo } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { focusOn, type FocusTarget } from './focus-on.native';

// react-native-web has none, so a device's is put there and taken away again.
const setSend = (send?: () => void): void => {
  Object.assign(AccessibilityInfo, { sendAccessibilityEvent: send });
};

const target = (): { focus: ReturnType<typeof vi.fn> } => ({ focus: vi.fn() });

describe('focusOn', () => {
  afterEach(() => {
    setSend();
  });

  it('moves the keyboard and the screen reader where the host has both', () => {
    const send = vi.fn();
    setSend(send);
    const view = target();
    focusOn(view as unknown as FocusTarget);
    expect(view.focus).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledExactlyOnceWith(view, 'focus');
  });

  it('moves the keyboard alone in a browser, and nothing without a target', () => {
    const view = target();
    focusOn(view as unknown as FocusTarget);
    expect(view.focus).toHaveBeenCalledOnce();
    expect(() => focusOn(null)).not.toThrow();
  });
});
