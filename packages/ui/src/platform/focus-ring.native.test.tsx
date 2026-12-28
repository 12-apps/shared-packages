import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable, type FocusEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { showsFocusRing, useFocusRing } from './focus-ring.native';

const focusOn = (target: unknown) => ({ target }) as FocusEvent;

function Control() {
  const { focused, handlers } = useFocusRing();
  return <Pressable testID="control" aria-label={focused ? 'ring' : 'plain'} {...handlers} />;
}

describe('the keyboard focus ring', () => {
  it('follows the browser, which knows a mouse press from a key', () => {
    expect(showsFocusRing(focusOn({ matches: (selector: string) => selector === ':focus-visible' }))).toBe(true);
    expect(showsFocusRing(focusOn({ matches: () => false }))).toBe(false);
  });

  it('shows for any focus on a device, whose views have no `matches`', () => {
    expect(showsFocusRing(focusOn({}))).toBe(true);
  });

  it('comes with the focus and leaves with it', () => {
    render(<Control />);
    vi.spyOn(screen.getByTestId('control'), 'matches').mockReturnValue(true);
    fireEvent.focusIn(screen.getByTestId('control'));
    expect(screen.getByTestId('control')).toHaveAccessibleName('ring');
    fireEvent.focusOut(screen.getByTestId('control'));
    expect(screen.getByTestId('control')).toHaveAccessibleName('plain');
  });
});
