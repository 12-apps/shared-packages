import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { act, fireEvent, render, screen } from '@testing-library/react';
import React, { useState } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_AUTOCOMPLETE_COPY } from '../../../../pt-BR';
import { Autocomplete } from '../Autocomplete';

/**
 * A FIELD THAT LOSES THE PERSON, AND GETS THEM BACK (FUT-8871).
 *
 * Turning the field off closed the list by resetting the active row, which ran
 * the filter's effect again, and that opened it. And the timer a blur starts
 * outlived a focus that came back before it fired, so the field went on saying
 * it was not focused and typing opened nothing.
 */

const theme = createTheme();

interface FieldProps {
  disabled?: boolean;
  isLoading?: boolean;
}

function Field({ disabled, isLoading }: FieldProps): React.JSX.Element {
  const [value, setValue] = useState('');
  return (
    <ThemeProvider theme={theme}>
      <Autocomplete
        copy={PT_BR_AUTOCOMPLETE_COPY}
        value={value}
        onChange={setValue}
        // A new array at every render, as a caller that writes it inline gives.
        suggestions={['Apple', 'Apricot', 'Banana'].map((label) => ({ id: label, label }))}
        disabled={disabled}
        isLoading={isLoading}
        inputAriaLabel="cliente"
        debounceMs={100000}
      />
    </ThemeProvider>
  );
}

const hadScrollIntoView = 'scrollIntoView' in Element.prototype;
beforeAll(() => {
  if (!hadScrollIntoView) {
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: () => undefined });
  }
});
afterAll(() => {
  if (!hadScrollIntoView) Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const field = () => screen.getByRole('combobox', { name: 'cliente' });
const focusIt = () => act(() => HTMLElement.prototype.focus.call(field()));
const blurIt = () => act(() => HTMLElement.prototype.blur.call(field()));
const write = (text: string) => fireEvent.change(field(), { target: { value: text } });
const elapse = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const isOpen = () => field().getAttribute('aria-expanded') === 'true';

function drawOpen(props: FieldProps = {}): (next: FieldProps) => void {
  const { rerender } = render(<Field {...props} />);
  focusIt();
  write('ap');
  expect(isOpen()).toBe(true);
  return (next) => rerender(<Field {...next} />);
}

describe('Autocomplete: the field goes off with its list open', () => {
  it('closes the list, and does not open it when the field comes back', () => {
    const set = drawOpen();
    set({ disabled: true });
    expect(isOpen()).toBe(false);
    set({ disabled: false });
    expect(isOpen()).toBe(false);
    // Another render, with another array of the same suggestions.
    set({ disabled: false });
    expect(isOpen()).toBe(false);
  });

  it('does not open it for a search still on its way when the field comes back', () => {
    const set = drawOpen({ isLoading: true });
    set({ disabled: true, isLoading: true });
    set({ disabled: false, isLoading: true });
    expect(isOpen()).toBe(false);
  });

  it('opens it again at the next key, and at the next focus', () => {
    const set = drawOpen();
    set({ disabled: true });
    set({ disabled: false });
    write('app');
    expect(isOpen()).toBe(true);
    set({ disabled: true });
    set({ disabled: false });
    blurIt();
    focusIt();
    expect(isOpen()).toBe(true);
  });

  it('leaves closed a list the person had closed', () => {
    const set = drawOpen();
    fireEvent.keyDown(field(), { key: 'Escape' });
    set({ disabled: true });
    set({ disabled: false });
    expect(isOpen()).toBe(false);
  });
});

describe('Autocomplete: a focus that comes back at once', () => {
  it('opens the list as the person types, after the blur would have been told', () => {
    render(<Field />);
    focusIt();
    blurIt();
    elapse(100);
    focusIt();
    elapse(200);
    write('ap');
    expect(isOpen()).toBe(true);
  });

  it('counts from the last of two blurs', () => {
    render(<Field />);
    focusIt();
    const before = vi.getTimerCount();
    fireEvent.blur(field());
    fireEvent.blur(field());
    expect(vi.getTimerCount()).toBe(before + 1);
  });

  it('leaves no timer of the blur behind when it goes away', () => {
    const leftAfter = (blurs: boolean): number => {
      vi.clearAllTimers();
      const { unmount } = render(<Field />);
      focusIt();
      if (blurs) fireEvent.blur(field());
      unmount();
      return vi.getTimerCount();
    };
    expect(leftAfter(true)).toBe(leftAfter(false));
  });
});
