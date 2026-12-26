/**
 * `onSubmit` ON THE WEB (FUT-8746): the person's Enter in the field.
 *
 * A search that picks its first hit on Enter used to need the web-only
 * `onKeyDown`; `onSubmit` is the same act on both platforms. The caller's own
 * `onKeyDown` still runs first, a prevented Enter or one an input method is
 * composing is not a submit, and the Enter is prevented so a form around the
 * field does not submit it again.
 *
 * Round 1 of the review (sp#1667): only a bare Enter from the field's own
 * one-line `<input>`, taking typing, is a submit; each case below names its
 * finding.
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

  it('C1-1: an Enter on an adornment button is that button\'s, neither submitted nor prevented', () => {
    const onSubmit = vi.fn();
    render(<Input data-testid="busca" onSubmit={onSubmit} endAdornment={<button type="button">Limpar</button>} />);
    const button = screen.getByRole('button', { name: 'Limpar' });
    const enter = createEvent.keyDown(button, { key: 'Enter' });
    fireEvent(button, enter);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(enter.defaultPrevented).toBe(false);
  });

  it('C1-2: a multiline field keeps its newline: its Enter is neither submitted nor prevented', () => {
    const onSubmit = vi.fn();
    render(<Input data-testid="nota" onSubmit={onSubmit} {...{ multiline: true, rows: 3 }} />);
    const textarea = screen.getByTestId('nota');
    expect(textarea.tagName).toBe('TEXTAREA');
    const enter = createEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent(textarea, enter);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(enter.defaultPrevented).toBe(false);
  });

  it('C1-3: a read-only or a disabled field never submits', () => {
    const onSubmit = vi.fn();
    const { rerender } = render(<Input data-testid="busca" onSubmit={onSubmit} readOnly />);
    fireEvent.keyDown(screen.getByTestId('busca'), { key: 'Enter' });
    rerender(<Input data-testid="busca" onSubmit={onSubmit} disabled />);
    fireEvent.keyDown(screen.getByTestId('busca'), { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('C1-4: an Enter with keyCode 229 is an input method composing, not a submit', () => {
    const onSubmit = vi.fn();
    render(<Input data-testid="busca" onSubmit={onSubmit} />);
    const input = screen.getByTestId('busca');
    const enter = createEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    fireEvent(input, enter);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(enter.defaultPrevented).toBe(false);
  });

  it.each(['shiftKey', 'ctrlKey', 'altKey', 'metaKey'] as const)(
    'C1-5: only a bare Enter submits, not one with %s',
    (modifier) => {
      const onSubmit = vi.fn();
      render(<Input data-testid="busca" onSubmit={onSubmit} />);
      const input = screen.getByTestId('busca');
      const enter = createEvent.keyDown(input, { key: 'Enter', [modifier]: true });
      fireEvent(input, enter);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(enter.defaultPrevented).toBe(false);
    },
  );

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
