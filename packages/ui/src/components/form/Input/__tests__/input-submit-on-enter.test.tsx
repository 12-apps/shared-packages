/**
 * `onSubmit` ON THE WEB (FUT-8746): the person's Enter in the field.
 *
 * A search that picks its first hit on Enter used to need the web-only
 * `onKeyDown`; `onSubmit` is the same act on both platforms. The caller's own
 * `onKeyDown` still runs first, a prevented Enter or one an input method is
 * composing is not a submit, and the Enter is prevented so a form around the
 * field does not submit it again.
 */
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Input } from '../Input';

describe('Input: onSubmit on the web', () => {
  it('calls onSubmit on Enter, after the caller onKeyDown, and prevents the Enter', () => {
    const order: string[] = [];
    const onSubmit = vi.fn(() => order.push('submit'));
    render(<Input data-testid="busca" onSubmit={onSubmit} onKeyDown={() => order.push('keydown')} />);
    const input = screen.getByTestId('busca');
    const enter = createEvent.keyDown(input, { key: 'Enter' });
    fireEvent(input, enter);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['keydown', 'submit']);
    expect(enter.defaultPrevented).toBe(true);
  });

  it('does not submit on another key, an Enter the caller prevented, or one being composed', () => {
    const onSubmit = vi.fn();
    render(
      <Input
        data-testid="busca"
        onSubmit={onSubmit}
        onKeyDown={(event) => {
          if (event.shiftKey) event.preventDefault();
        }}
      />,
    );
    const input = screen.getByTestId('busca');
    fireEvent.keyDown(input, { key: 'a' });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('leaves the Enter alone without onSubmit', () => {
    const onKeyDown = vi.fn();
    render(<Input data-testid="busca" onKeyDown={onKeyDown} />);
    const input = screen.getByTestId('busca');
    const enter = createEvent.keyDown(input, { key: 'Enter' });
    fireEvent(input, enter);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(enter.defaultPrevented).toBe(false);
  });
});
