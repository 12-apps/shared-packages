import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as utils from './index.native';

/** Native half: `testID` reaches the page under react-native-web; a device has no page to look in. */
describe('holdFocusByTestId and focusedControl (native)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('holds the focus on a pressable by its testID under react-native-web', () => {
    render(<><View testID="card" /><Pressable testID="go" role="button" /></>);
    utils.holdFocusByTestId(['gone', 'go']);
    vi.advanceTimersByTime(60);
    expect(screen.getByTestId('go')).toHaveFocus();
    screen.getByTestId('go').blur();
    vi.advanceTimersByTime(100);
    expect(screen.getByTestId('go')).toHaveFocus();
    expect(utils.focusedControl()?.testId).toBe('go');
  });

  it('does nothing on a device, and reads no control there', () => {
    vi.stubGlobal('document', undefined);
    utils.holdFocusByTestId(['go']);
    expect(vi.getTimerCount()).toBe(0);
    expect(utils.focusedControl()).toBeNull();
  });
});
