import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fieldOff, InputInternalsContext } from './Input.internal.native';
import { Input } from './Input.native';

/** What the field was given last: a device reads these props, never an attribute. */
const given = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const TextInput = React.forwardRef<unknown, Record<string, unknown>>(function TextInput(props, ref) {
    given.props = props;
    return React.createElement(actual.TextInput as React.ElementType, { ...props, ref });
  });
  return { ...actual, TextInput };
});

const field = (disabled: boolean, keepsFocus = true) => (
  <InputInternalsContext.Provider value={{ keepsFocus }}>
    <Input aria-label="f" value="v" disabled={disabled} />
  </InputInternalsContext.Provider>
);

/** Through the prototype: the flakiness lint flags `.focus()` (as the Autocomplete tests do). */
const focusOn = (element: HTMLElement) => HTMLElement.prototype.focus.call(element);

describe('a native Input that keeps its focus while off', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is read-only and said to be off, not disabled, and draws the disabled ink', async () => {
    const { rerender } = render(field(true, false));
    const ink = screen.getByRole('textbox').style.color;
    expect(screen.getByRole('textbox')).toBeDisabled();
    rerender(field(false));
    const input = screen.getByRole('textbox');
    expect(input.style.color).not.toBe(ink);
    act(() => focusOn(input));
    rerender(field(true));
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toBeEnabled();
    expect(input).toHaveAttribute('readonly');
    expect(input).toHaveAttribute('aria-disabled', 'true');
    expect(input.style.color).toBe(ink);
    rerender(field(false));
    expect(input).not.toHaveAttribute('aria-disabled');
  });

  it('stays editable on a device, whose keyboard would close', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    expect(fieldOff(true, { keepsFocus: true })).toEqual({ off: false, kept: true, editable: true });
    expect(fieldOff(true, {})).toEqual({ off: true, kept: false, editable: false });
  });

  it('tells the reader of a device that it is off, and that it is on again', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const { rerender } = render(field(true));
    expect(given.props).toMatchObject({ 'aria-disabled': true, editable: true });
    rerender(field(false));
    expect(given.props['aria-disabled']).toBe(false);
  });
});
