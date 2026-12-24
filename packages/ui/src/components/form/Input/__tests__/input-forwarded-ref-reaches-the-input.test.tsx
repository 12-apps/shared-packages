/**
 * THE FORWARDED `ref` IS THE `<input>` (FUT-1440).
 *
 * `Input` declares `RefAttributes<HTMLInputElement>`, yet `ref` reached the
 * text field's root `<div>`: `focus()` on it did nothing and a write to
 * `.value` changed no field (the admin branding colour row did exactly that).
 * `ref`, `inputRef` and `inputProps.ref` now all hold the same element.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';
import type { InputProps } from '../Input.types';
import { Input as OutlinedInput } from '../outlined';

/**
 * `multiline` is not one of `InputProps`: it is MUI's TextField prop, and it
 * reaches the text field through the props `Input` spreads on. This type says
 * so, so a caller that passes it is checked rather than cast.
 */
type MultilineField = React.ForwardRefExoticComponent<
  Omit<InputProps, 'variant'> & { multiline: true } & React.RefAttributes<HTMLInputElement>
>;

describe.each([
  ['Input', Input],
  ['outlined Input', OutlinedInput],
])('%s: the forwarded ref reaches the input element', (_name, Field) => {
  it('hands the input element to an object ref, and its focus() puts the caret in', async () => {
    const field = React.createRef<HTMLInputElement>();
    render(<Field data-testid="hex" ref={field} />);
    const input = screen.getByTestId('hex');

    expect(field.current).toBe(input);
    expect(field.current).toBeInstanceOf(HTMLInputElement);
    // The element's own focus(), called through the ref the caller holds.
    await act(async () => {
      HTMLElement.prototype.focus.call(field.current);
    });
    await waitFor(() => expect(input).toHaveFocus());
  });

  it('hands it to a callback ref, and clears it on unmount', () => {
    const calls: Array<HTMLInputElement | null> = [];
    const { unmount } = render(<Field data-testid="hex" ref={(node) => { calls.push(node); }} />);

    expect(calls.at(-1)).toBe(screen.getByTestId('hex'));
    unmount();
    expect(calls.at(-1)).toBeNull();
  });

  it('sets ref, inputRef and inputProps.ref together, to the same element', () => {
    const viaRef = React.createRef<HTMLInputElement>();
    const viaInputRef = React.createRef<HTMLInputElement>();
    const viaInputProps = React.createRef<HTMLInputElement>();
    render(
      <Field data-testid="hex" ref={viaRef} inputRef={viaInputRef} inputProps={{ ref: viaInputProps }} />,
    );
    const input = screen.getByTestId('hex');

    expect(viaRef.current).toBe(input);
    expect(viaInputRef.current).toBe(input);
    expect(viaInputProps.current).toBe(input);
  });

  it('lets a write to the ref value reach the field the user sees', () => {
    const field = React.createRef<HTMLInputElement>();
    render(<Field data-testid="hex" ref={field} defaultValue="#000000" />);

    if (field.current) field.current.value = '#ffffff';
    expect(screen.getByTestId('hex')).toHaveValue('#ffffff');
  });

  it('hands a multiline field its textarea, the element the user types in', () => {
    const field = React.createRef<HTMLInputElement>();
    const Multiline: MultilineField = Field;
    render(<Multiline data-testid="message" ref={field} multiline />);
    const textarea = screen.getByTestId('message');

    expect(textarea.tagName).toBe('TEXTAREA');
    expect(field.current).toBe(textarea);
  });
});
